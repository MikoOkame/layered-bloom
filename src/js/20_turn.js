// ---- 層を回す ----
const AXN = ['x', 'y', 'z'];
let live = null;      // 指で回している最中の層
let anim = null;      // 動いている手 {turn, from, to, q, t0, dur}
const queue = [];     // 待っている手 {m, dur, vol}

function layerCubies(ax, mask){
  return cubies.filter(c=>mask & (1 << (Math.round(c.position.getComponent(ax)) + 1)));
}
function beginTurn(ax, mask){
  pivot.rotation.set(0, 0, 0);
  pivot.updateMatrixWorld(true);
  const group = layerCubies(ax, mask);
  for (const c of group) pivot.attach(c);
  return {ax, mask, angle:0, group};
}
function setAngle(turn, a){
  turn.angle = a;
  pivot.rotation.set(0, 0, 0);
  pivot.rotation[AXN[turn.ax]] = a;
  dirty = true;
}
const M4 = new T.Matrix4();
const ROT_E = [0, 1, 2, 4, 5, 6, 8, 9, 10];
// 角度を 90° の倍数に置いて台から降ろし、位置と向きを整数に揃える（回すたびに誤差が溜まらないように）
function endTurn(turn, q){
  setAngle(turn, q*HALF_PI);
  pivot.updateMatrixWorld(true);
  for (const c of turn.group){
    cubeRoot.attach(c);
    c.position.set(Math.round(c.position.x), Math.round(c.position.y), Math.round(c.position.z));
    M4.makeRotationFromQuaternion(c.quaternion);
    const e = M4.elements;
    for (const i of ROT_E) e[i] = Math.round(e[i]);
    c.quaternion.setFromRotationMatrix(M4);
  }
  pivot.rotation.set(0, 0, 0);
  dirty = true;
}
const busy = ()=>!!(live || anim || queue.length);
function push(m, dur, vol = 1){ queue.push({m, dur, vol}); }

let lastEnd = -1e9;   // 前の手が終わった時刻。続けて回すときは、ここから次の手を始める
function stepAnim(now){
  if (live) return;   // 指で回している間、待っている手は止めておく
  // 1 フレームの間に終わる手（巻き戻す・崩すの短い手）は、そのフレームの中で続けて済ませる
  for (let guard = 0; guard < 200; guard++){
    if (!anim){
      if (!queue.length) return;
      const {m, dur, vol} = queue.shift();
      const t0 = now - lastEnd < 100 ? lastEnd : now;
      anim = {turn:beginTurn(m.ax, m.mask), from:0, to:m.q*HALF_PI, q:m.q, t0, dur:dur*(Math.abs(m.q) === 2 ? 1.45 : 1)};
      SND.click(vol);
    }
    const t = (now - anim.t0)/anim.dur;
    if (t < 1){ setAngle(anim.turn, anim.from + (anim.to - anim.from)*easeOut(t)); return; }
    endTurn(anim.turn, anim.q);
    lastEnd = anim.t0 + anim.dur;
    anim = null;
    if (!queue.length){ settle(); return; }
  }
}
// 動いている手・待っている手を、すぐ全部済ませる
function flush(){
  if (anim){ endTurn(anim.turn, anim.q); anim = null; }
  while (queue.length){ const {m} = queue.shift(); endTurn(beginTurn(m.ax, m.mask), m.q); }
  settle();
}

// ---- そろったか ----
// キューブそのものが回るので、向きはキューブの中（cubeRoot の中）で見る。止まっているときだけ呼ぶ
const QW = new T.Quaternion(), NW = new V3();
function stickerLocal(st, P){
  const c = st.parent;
  QW.copy(c.quaternion).multiply(st.quaternion);
  NW.set(0, 0, 1).applyQuaternion(QW);
  if (P) P.copy(st.position).applyQuaternion(c.quaternion).add(c.position);
  return nearestAxis(NW);
}
function isSolved(){
  const seen = {};
  for (const st of stickers){
    const n = stickerLocal(st), key = n.ax*2 + (n.s > 0 ? 1 : 0);
    if (seen[key] === undefined) seen[key] = st.userData.face;
    else if (seen[key] !== st.userData.face) return false;
  }
  return true;
}
// 面ごとの色（確かめ用・開き直しの照合用）
function faceColors(){
  const out = {}, P = new V3();
  for (const st of stickers){
    const n = stickerLocal(st, P), key = 'xyz'[n.ax] + (n.s > 0 ? '+' : '-');
    (out[key] = out[key] || []).push([Math.round(P.x), Math.round(P.y), Math.round(P.z), st.userData.face].join(','));
  }
  for (const k in out) out[k].sort();
  return out;
}

// ---- 手を記録する ----
function recordUserMove(m){
  ST.hist.push(m);
  GUIDE.moved(m);
  if (ST.timer === 'done') ST.timer = 'idle';
  if (m.mask !== 7 && ST.timer === 'ready'){ ST.timer = 'running'; ST.startAt = performance.now(); }
  UI.refresh();
}
// 回しきって止まったときに呼ぶ
function settle(){
  if (busy()) return;
  if (ST.hist.length && isSolved()){
    if (ST.timer === 'running'){
      const now = performance.now();
      ST.doneMs = elapsed(now);
      ST.doneMoves = userMoves();
      ST.timer = 'done';
      ST.prev = null;   // 解き終えたら、前の形には戻さない
      SND.chime();
      VIEW.spin = {t0:now, dur:1900, from:cubeRoot.quaternion.clone()};
      PETALS.burst();
      BIRDS.celebrate();
    } else if (ST.timer !== 'done') ST.timer = 'idle';
    GUIDE.rebase();   // 手の記録を空にしても、案内の形はいまの向きのまま
    ST.hist = []; ST.userFrom = 0; ST.baseMs = 0;
  }
  UI.refresh();
  save();
}

// ---- ボタンの中身 ----
// うっかり崩す・巻き戻すを押したとき用：押す前の形を一つ取っておく。
// 遊ぶ人の手を全部戻しきったところ（一手戻す手がないところ）で Undo を押すと、押す前の形・手・時間に戻る。
// 押したあと一手も回さないうちにもう一度押したときは、最初に押す前の形を残す（崩す・巻き戻すを続けて押しても戻れる）
function keepPrev(){
  if (ST.prev && ST.hist.length === ST.userFrom) return;
  ST.prev = ST.hist.length ? {h:ST.hist.slice(), u:ST.userFrom, run:ST.timer === 'running' || ST.timer === 'ready', ms:elapsed(performance.now())} : null;   // そろっているときは失うものがない
}
const canRestore = ()=>!!ST.prev && ST.hist.length === ST.userFrom;
const sameMove = (a, b)=>a.ax === b.ax && a.mask === b.mask && a.q === b.q;
function restorePrev(){
  const p = ST.prev;
  if (!p) return;
  ST.prev = null;
  // 同じところまでは動かさない。違うところから先を逆にたどって、前の手を回し直す
  let k = 0;
  while (k < ST.hist.length && k < p.h.length && sameMove(ST.hist[k], p.h[k])) k++;
  const seq = ST.hist.slice(k).reverse().map(inv).concat(p.h.slice(k));
  const dur = clamp(3600/Math.max(1, seq.length), 8, 110);
  for (const m of seq) push(m, dur, 0.5);
  ST.hist = p.h.slice(); ST.userFrom = p.u;
  // 測っていた時間は、押したときの値で止めておき、次の一手から続ける（開き直したときと同じ）
  ST.timer = p.run ? 'ready' : 'idle'; ST.baseMs = p.run ? p.ms : 0;
  GUIDE.reset();
  UI.refresh();
}
function scramble(){
  keepPrev();
  const names = ['U', 'D', 'R', 'L', 'F', 'B'];
  const seq = [];
  let p1 = null, p2 = null;
  while (seq.length < 25){
    const f = names[Math.floor(Math.random()*6)];
    if (f === p1) continue;
    if (p1 && p2 && FACES[p1].ax === FACES[f].ax && FACES[p2].ax === FACES[f].ax) continue;   // R L R のような並びを避ける
    p2 = p1; p1 = f;
    seq.push(faceTurn(FACES[f], sideMask(FACES[f].s), [1, -1, 2][Math.floor(Math.random()*3)]));
  }
  for (const m of seq){ ST.hist.push(m); push(m, 70, 0.55); }
  BIRDS.startle();
  ST.userFrom = ST.hist.length;
  ST.timer = 'ready'; ST.baseMs = 0;
  GUIDE.reset();
  UI.refresh();
}
function undo(){
  if (ST.hist.length <= ST.userFrom){ if (canRestore()) restorePrev(); return; }
  const m = inv(ST.hist.pop());
  push(m, 150);
  GUIDE.moved(m);
  UI.refresh();
}
function rewind(){
  if (!ST.hist.length) return;
  keepPrev();
  const seq = ST.hist.slice().reverse().map(inv);
  const dur = clamp(3600/seq.length, 8, 110);   // 長くても 4 秒ほどで戻る
  for (const m of seq) push(m, dur, 0.5);
  ST.hist = []; ST.userFrom = 0; ST.timer = 'idle'; ST.baseMs = 0;
  GUIDE.reset();
  UI.refresh();
}

// ---- 残す ----
function save(){
  try {
    const now = performance.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      h:ST.hist.map(m=>[m.ax, m.mask, m.q]), u:ST.userFrom,
      // 測っている途中で閉じたら、経った時間を残して次の一手まで止めておく
      s:(ST.timer === 'running' || ST.timer === 'ready') ? 'ready' : 'idle', t:Math.round(elapsed(now)),
      p:ST.prev && {h:ST.prev.h.map(m=>[m.ax, m.mask, m.q]), u:ST.prev.u, r:ST.prev.run ? 1 : 0, t:Math.round(ST.prev.ms)},
      snd:ST.sound, q:cubeRoot.quaternion.toArray().map(x=>+x.toFixed(4)),
      g:GUIDE.dump(),
    }));
  } catch (e){}
}
// 残した手を読む（形の崩れたものは飛ばす）
function readMoves(arr){
  const out = [];
  for (const a of arr){
    if (!Array.isArray(a)) continue;
    const [ax, mask, q] = a;
    if (![0, 1, 2].includes(ax) || !(mask >= 1 && mask <= 7) || ![-1, 1, 2].includes(q)) continue;
    out.push(mv(ax, mask, q));
  }
  return out;
}
function load(){
  let d = null;
  try { d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e){}
  if (!d || typeof d !== 'object') return;
  if (Array.isArray(d.h)) for (const m of readMoves(d.h)){
    endTurn(beginTurn(m.ax, m.mask), m.q);
    ST.hist.push(m);
  }
  ST.userFrom = clamp(d.u | 0, 0, ST.hist.length);
  ST.timer = d.s === 'ready' && ST.hist.length ? 'ready' : 'idle';
  ST.baseMs = ST.timer === 'ready' ? Math.max(0, +d.t || 0) : 0;
  ST.sound = d.snd !== false;
  if (d.p && Array.isArray(d.p.h)){
    const h = readMoves(d.p.h);
    if (h.length) ST.prev = {h, u:clamp(d.p.u | 0, 0, h.length), run:!!d.p.r, ms:Math.max(0, +d.p.t || 0)};
  }
  if (Array.isArray(d.q) && d.q.length === 4 && d.q.every(Number.isFinite)){
    cubeRoot.quaternion.fromArray(d.q);
    if (cubeRoot.quaternion.lengthSq() < 0.5) cubeRoot.quaternion.copy(CUBE_Q0);
    cubeRoot.quaternion.normalize();
  }
  if (ST.hist.length && isSolved()){ ST.hist = []; ST.userFrom = 0; ST.timer = 'idle'; ST.baseMs = 0; }
}
