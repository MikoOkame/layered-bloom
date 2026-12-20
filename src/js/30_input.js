// ---- 指・マウス ----
// キューブの面をなぞる：その層が指について回り、離すと近い 90° に収まる（はじくと、はじいた向きへ）。
// キューブの外をなぞる：キューブそのものが回る。鳥に触れると、その鳥が歌う。
const ray = new T.Raycaster();
const ndc = new T.Vector2();
let drag = null;

function setRay(x, y){
  const r = canvas.getBoundingClientRect();
  ndc.set((x - r.left)/r.width*2 - 1, -(y - r.top)/r.height*2 + 1);
  ray.setFromCamera(ndc, camera);
}
function pick(x, y){
  setRay(x, y);
  const hits = ray.intersectObjects(cubies, true);
  if (!hits.length) return null;
  const h = hits[0];
  let c = h.object;
  while (c.parent !== cubeRoot && c.parent !== pivot) c = c.parent;
  // 当たった外側の面：キューブの中の座標で、一番大きい軸
  const lp = cubeRoot.worldToLocal(h.point.clone());
  return {lp, n:nearestAxis(lp), cubie:c};
}

canvas.addEventListener('pointerdown', e=>{
  SND.wake();
  if (drag) return;   // 二本目の指は見ない
  VIEW.spin = null;
  GUIDE.hold();
  let hit = pick(e.clientX, e.clientY);
  if (hit && busy()){ flush(); hit = pick(e.clientX, e.clientY); }
  drag = {id:e.pointerId, x0:e.clientX, y0:e.clientY, lx:e.clientX, ly:e.clientY, mode:hit ? 'pick' : 'spin', hit, hist:[], moved:0};
  try { canvas.setPointerCapture(e.pointerId); } catch (err){}
  e.preventDefault();
});

canvas.addEventListener('pointermove', e=>{
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
  drag.lx = e.clientX; drag.ly = e.clientY;
  const DX = e.clientX - drag.x0, DY = e.clientY - drag.y0;
  drag.moved = Math.max(drag.moved, Math.hypot(DX, DY));
  if (drag.mode === 'spin'){ spinCube(dx, dy); return; }
  if (drag.mode === 'pick'){
    if (Math.hypot(DX, DY) < 9) return;
    startLive(DX, DY);
  }
  if (drag.mode === 'turn'){
    const u = (DX*drag.sx + DY*drag.sy)/drag.s2;   // なぞる向き t に何単位動いたか
    const a = drag.sign*u/1.5;
    setAngle(live, a);
    const now = performance.now();
    drag.hist.push({t:now, a});
    while (drag.hist.length > 2 && now - drag.hist[0].t > 120) drag.hist.shift();
  }
});

// なぞり始めの向きから、回す層を決める（軸はキューブの中の向き。画面に写すときだけ世界へ戻す）
function startLive(DX, DY){
  const {lp, n, cubie} = drag.hit;
  const a0 = toScreen(cubeRoot.localToWorld(lp.clone())), dl = Math.hypot(DX, DY);
  let best = null;
  for (let tAx = 0; tAx < 3; tAx++){
    if (tAx === n.ax) continue;
    const t = new V3(); t.setComponent(tAx, 0.5);
    const b = toScreen(cubeRoot.localToWorld(lp.clone().add(t)));
    const sx = (b.x - a0.x)*2, sy = (b.y - a0.y)*2, len = Math.hypot(sx, sy);   // 軸 t の 1 単位が画面で何 px か
    if (len < 1e-3) continue;
    const score = Math.abs((DX*sx + DY*sy)/(len*dl));
    if (!best || score > best.score) best = {tAx, sx, sy, len, score};
  }
  if (!best){ drag.mode = 'none'; return; }
  // 面 n の上を t の向きになぞると、a = n × t のまわりに正の向きに回る
  const aV = new V3().crossVectors(axisVec(n), axisVec({ax:best.tAx, s:1}));
  const ax = nearestAxis(aV).ax, sign = aV.getComponent(ax) > 0 ? 1 : -1;
  const layer = Math.round(cubie.position.getComponent(ax));
  live = beginTurn(ax, 1 << (layer + 1));
  Object.assign(drag, {mode:'turn', sx:best.sx, sy:best.sy, s2:best.len*best.len, sign});
}

// 離したとき：近い 90° へ。速くはじいたら、はじいた向きへ
function targetQuarter(a, vel){
  const q = a/HALF_PI;
  let t;
  if (Math.abs(vel) > 4) t = vel > 0 ? Math.ceil(q - 0.08) : Math.floor(q + 0.08);
  else {
    const base = Math.trunc(q), f = q - base;
    t = Math.abs(f) > 0.3 ? base + Math.sign(f) : base;
  }
  return clamp(t, -2, 2);
}

function release(e){
  // 指で触る端末では pointerdown では音を鳴らし始められない（ブラウザが「操作」と認めるのは指を離したとき）。離したときにも起こす
  if (e.type === 'pointerup') SND.wake();
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.mode === 'turn' && live){
    const now = performance.now(), h = drag.hist;
    let vel = 0;
    if (h.length >= 2){
      const f = h[0], l = h[h.length - 1];
      if (l.t > f.t && now - l.t < 80) vel = (l.a - f.a)/((l.t - f.t)/1000);
    }
    const a = live.angle, q = targetQuarter(a, vel);
    const turn = live;
    live = null;
    anim = {turn, from:a, to:q*HALF_PI, q, t0:now, dur:60 + 170*Math.min(1, Math.abs(q*HALF_PI - a)/HALF_PI)};
    const nq = normQ(q);
    if (nq !== 0){ recordUserMove(mv(turn.ax, turn.mask, nq)); SND.click(1); }
  } else if (drag.mode === 'spin' && drag.moved < 8 && e.type === 'pointerup'){
    setRay(e.clientX, e.clientY);
    BIRDS.tap(ray.ray);
  }
  drag = null;
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e=>e.preventDefault());

// ---- キー（PC） ----
// 面の名前は画面の向きで決める：いま手前にある面が F、上が U、右が R
const KEYS = {
  KeyU:['U', 'face'], KeyD:['-U', 'face'], KeyR:['R', 'face'], KeyL:['-R', 'face'], KeyF:['F', 'face'], KeyB:['-F', 'face'],
  KeyM:['-R', 'mid'], KeyE:['-U', 'mid'], KeyS:['F', 'mid'],
  KeyX:['R', 'all'], KeyY:['U', 'all'], KeyZ:['F', 'all'],
};
function keyMove(code, prime){
  const [name, kind] = KEYS[code];
  const f = viewFrame();
  let n = f[name.replace('-', '')];
  if (name[0] === '-') n = {ax:n.ax, s:-n.s};
  const mask = kind === 'face' ? sideMask(n.s) : kind === 'mid' ? 2 : 7;
  return faceTurn(n, mask, prime ? -1 : 1);
}
addEventListener('keydown', e=>{
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && !e.altKey){ e.preventDefault(); SND.wake(); undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || !KEYS[e.code]) return;
  e.preventDefault();
  SND.wake();
  VIEW.spin = null;
  GUIDE.snap();
  const m = keyMove(e.code, e.shiftKey);
  recordUserMove(m);
  push(m, 140);
});
