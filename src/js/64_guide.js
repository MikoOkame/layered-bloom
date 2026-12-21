// ---- そろえ方の案内（クッションのしろが教える） ----
// N の注文（2026-12-20）：「一面揃えるだけで1時間かかる人向けの完成手順ガイド」。
// N が決めたこと：教え方は光らせる方式（次に回す層に矢印）。ゴールは覚えて自力で解けるようになること（手がかりを減らせる）。教えるのは小鳥。
// 七つの段（62_solver.js）のどこにいて、次に何を回すかを、しろの札と矢印で見せる。
// 手がかり：0 矢印（矢印・見る駒の枠・記号）／1 記号（枠・記号）／2 段だけ（段の目あてだけ。手順は追わない）。
// 形は手の記録から作る：キューブの中の並び cl ＝ base に ST.hist を順に回したもの（20_turn.js の手は全部ここを通る）。
// 教えるのは Scramble で崩したあとだけ（手の記録に崩した手があるとき）。そろった形から手で回して遊んでいる間は、口を出さない。
const GUIDE = (()=>{
  const card = $('guide'), gStage = $('gStage'), gDots = $('gDots'), gSay = $('gSay'), gAlg = $('gAlg'), gTail = $('gTail'), bGuide = $('bGuide');
  const hintBtns = [...card.querySelectorAll('#gHint button')];
  const STAGES = ['', '紫の十字', '紫の角', '二段目', '黄の十字', '黄の辺', '黄の角の場所', '黄の角の向き'];
  // 段だけ：段の目あて
  const GOAL = ['',
    '紫の十字を作る。横の色は、となりの真ん中と同じ色に。',
    '紫の角を下の四すみに入れて、紫の面をそろえる。',
    '真ん中の段の四つの辺を入れる。',
    '黄の十字を作る。',
    '黄の辺の横の色を、真ん中に合わせる。',
    '黄の角を、正しい場所へ。',
    '黄の角の向きをそろえる。'];
  // しろの言うこと（62_solver.js の note・shape ごと）。手順は覚える形で書く（持ち方は札の向きに合わせて回してある）
  const SAY = {
    idle:'Scrambleで崩したら、そろえ方を教えるよ。',   // N の文（2026-12-20）
    // cross・corner・right・topCross:L は N の文（2026-12-20）。left は right に合わせて Claude が書いた
    cross:'紫が真ん中の面で、紫の十字を作る。\n外側の色は、その面の真ん中の色と揃える。',
    corner:'紫の角を揃える。入れる場所の真上へ回し、紫の面を下にして、その角が右手前に来るように箱の向きを変え、R U R\' U\' をそろうまでくり返す。',
    cornerTwist:'場所は合っていて、向きだけ違う紫の角。R U R\' U\' をそろうまでくり返す。',
    cornerOut:'違う場所に入った紫の角を、R U R\' U\' で一度上に出す。',
    right:'紫の面を下にして、中段を揃える。\n上面の黄色は中段には使わないため、黄色のない駒を選ぶ。\n選んだ駒を正面の上段の真ん中に置き、手前の色を正面の真ん中に合わせて、上の色が右の面の色なら、U R U\' R\' U\' F\' U F で右へ入れる。',
    left:'紫の面を下にして、中段を揃える。\n上面の黄色は中段には使わないため、黄色のない駒を選ぶ。\n選んだ駒を正面の上段の真ん中に置き、手前の色を正面の真ん中に合わせて、上の色が左の面の色なら、U\' L\' U L U F U\' F\' で左へ入れる。',
    middleOut:'真ん中の段に入った違う辺を、右へ入れる手順で一度上に出す。',
    'topCross:dot':'黄が真ん中だけ。F R U R\' U\' F\' で、L の字になる。',
    'topCross:L':'上の面に黄色の十字を作る。上の面で、真ん中の上下左右にある黄色2マスが奥と左に来るように上段を回して、F R U R\' U\' F\'。',
    'topCross:line':'黄が一列。上段を回して横向きに置き、F R U R\' U\' F\'。',
    'topEdges:adj':'黄の辺の横の色を合わせる。合った二つを後ろと右に置いて、R U R\' U R U2 R\' U。',
    'topEdges:opp':'黄の辺の横の色を合わせる。合った二つが向かい合っていたら、そのまま R U R\' U R U2 R\' U。',
    align:'上の段を回して、横の色を合わせる。',
    topCorners:'黄の角を正しい場所へ。場所の合った角を右手前に置いて、U R U\' L\' U R\' U\' L。',
    topCornersNone:'場所の合った黄の角が一つもない。どこからでも U R U\' L\' U R\' U\' L。',
    twist:'右手前の角の黄が上を向くまで、R\' D\' R D をくり返す。下が崩れても、最後にはもどる。',
    nextCorner:'持ち方は変えずに、上の段だけ回して、次の角を右手前へ。',
    finish:'上の段を回せば、そろう。',
    wrong:'違う所が回った。もどしてから続ける。',
  };
  const DONE = ['そろった。次は矢印なしで。', 'そろった。次は記号もなしで。', 'そろった。'];

  const G = {on:true, hint:0, base:null, cl:null, t:null, f7:null, top:0, done:false, peer:false, orient:null, wantOrient:false};
  const col = ()=>TRACK.colOf(G.cl);
  const active = ()=>G.on && ST.userFrom > 0;
  const stageNum = c=>SOLVER.stageOf(c) || 8;   // そろっていれば 8

  // ---- 3D の並びを読む（止まっているときだけ） ----
  function read3D(){
    const cl = new Array(54), P = new V3();
    for (const st of stickers){
      const n = stickerLocal(st, P), nv = [0, 0, 0];
      nv[n.ax] = n.s;
      cl[LC.idx([Math.round(P.x), Math.round(P.y), Math.round(P.z)], nv)] = st.userData.face;
    }
    return cl;
  }

  // ---- 手順を決める・追う ----
  // 次のまとまりを決める。終わりの手と次のまとまりの頭の手が同じ面なら（回した直後に逆に回して戻すなど）、
  // 二つを一つの手にまとめ（打ち消し合えば消し）、次のまとまりも続けて一つの手順にする（N の指摘、2026-12-21）。
  // 手順の中も同じ：同じ面の手が並べばまとめる。parts は、つないだまとまりごとの段・文・持ち方・見る駒（from は手順の何手目から）
  const kOf = TRACK.kOf, mk = TRACK.mk;
  function pushMove(seq, m){
    const last = seq[seq.length - 1];
    if (last && last[0] === m[0]){ const k = normQ(kOf(last) + kOf(m)); seq.pop(); if (k) seq.push(mk(m[0], k)); return; }
    seq.push(m);
  }
  function chain(c0){
    const seq = [], parts = [];
    let c = c0, f7 = G.f7;
    for (let n = 0; n < 40; n++){
      const st = SOLVER.plan(c, {front7:f7});
      if (!st) break;
      const raw = st.segs.flatMap(g=>g.moves), ms = [];
      for (const m of raw) pushMove(ms, m);   // 先にまとまりの中をまとめる（頭の U と手順の U' が消えることがある）
      if (parts.length && (!seq.length || !ms.length || seq[seq.length - 1][0] !== ms[0][0])) break;   // 境目でまとまらない：ここで切る（次は終えたあとに決め直す）
      const from = Math.max(0, seq.length - (parts.length ? 1 : 0));
      for (const m of ms) pushMove(seq, m);
      parts.push({from:Math.min(from, seq.length), stage:st.stage, note:st.note, shape:st.shape || null, frame:st.frame,
        fk:st.focus ? LC.setKey(LC.colorsAt(c, st.focus)) : null, f7:st.stage === 7 ? st.frame.front : null});
      c = LC.apply(c, raw);
      f7 = st.stage === 7 ? st.frame.front : null;
      if (!seq.length) break;
    }
    if (!parts.length) return null;
    // 打ち消しで頭が空いたまとまりは、次と重なる。手が一つもないまとまりは外す
    const ps = parts.filter((p, i)=>i < parts.length - 1 ? parts[i + 1].from > p.from : p.from < seq.length);
    if (!ps.length) return null;
    const p0 = ps[0];
    return {stage:p0.stage, note:p0.note, shape:p0.shape, frame:p0.frame, segs:[{moves:seq}], parts:ps};
  }
  // いまのまとまり
  const partAt = (t, ptr = t.ptr)=>{ const ps = t.step.parts; let p = ps[0]; for (const q of ps) if (q.from <= ptr) p = q; return p; };
  const cur = ()=>partAt(G.t);
  function replan(c = col()){
    const st = chain(c);
    G.t = st && st.segs[0].moves.length ? TRACK.begin(c, st) : null;
    if (G.t){ G.f7 = st.parts[st.parts.length - 1].f7; G.wantOrient = true; }
    else G.f7 = null;
    G.peer = false;
  }
  // 崩す・巻き戻す・元に戻す：手の記録から形を作り直して、最初から
  function reset(){
    G.cl = ST.hist.reduce((c, m)=>LC.applyMv(c, m), G.base);
    G.t = null; G.f7 = null; G.done = false; G.peer = false; G.orient = null;
    const c = col();
    G.top = stageNum(c);
    if (active() && G.hint < 2 && !LC.isSolved(c)) replan(c);
    show();
  }
  // そろって手の記録を空にするとき：いまの形を土台にする
  function rebase(){ G.base = G.cl.slice(); }
  const react = kind=>BIRDS.act('shiro', kind);
  // 遊ぶ人の手（キューブの中の手）が一つ記録された
  function moved(m){
    const fr = TRACK.frameOf(G.cl);
    G.cl = LC.applyMv(G.cl, m);
    if (!active()){
      if (G.done && !LC.isSolved(col())){ G.done = false; show(); }   // そろったあと手で回し始めたら、「そろった」は下げる
      return;
    }
    const c = col();
    if (LC.isSolved(c)){
      if (G.t || G.top < 8) G.done = true;
      G.t = null; G.f7 = null; G.top = 8;
      show();
      return;
    }
    G.done = false;
    if (G.hint === 2){
      const s = stageNum(c);
      if (s > G.top){ react('hop'); G.top = s; }   // 段だけ：自分で解いている途中は崩れるので、上がったときだけ数える
      show();
      return;
    }
    if (!G.t){ replan(c); show(); return; }
    const old = cur();
    const r = TRACK.feed(G.t, c, TRACK.colMoves(fr, m));
    if (r === 'done'){ replan(c); react(G.t && cur().stage > old.stage ? 'hop' : 'sing'); }
    // 外れすぎた・自分で先へ進んだ：いまの形から決め直す
    else if (r === 'lost' || (r === 'off' && old.stage < 7 && SOLVER.stageOf(c) > old.stage)) replan(c);
    else if (r === 'on' && cur() !== old){   // つないだ次のまとまりへ進んだ
      react(cur().stage > old.stage ? 'hop' : 'sing');
      if (cur().frame.up !== old.frame.up || cur().frame.front !== old.frame.front) G.wantOrient = true;
    }
    else if (r === 'off' && !G.peer && TRACK.next(G.t).wrong){ G.peer = true; react('peer'); }
    else if (r === 'on') G.peer = false;
    show();
  }

  // ---- しろの札 ----
  let lastSay = null, lastStage = -1, lastHint = -1;
  function sayText(){
    if (G.done) return DONE[G.hint];
    if (!active()) return SAY.idle;
    if (G.hint === 2) return G.top >= 1 && G.top <= 7 ? GOAL[G.top] : SAY.idle;
    if (!G.t) return SAY.idle;
    if (TRACK.next(G.t).wrong) return SAY.wrong;
    const st = cur();
    return SAY[st.shape ? st.note + ':' + st.shape : st.note] || GOAL[st.stage];
  }
  const shownStage = ()=>G.done ? 8 : !active() ? 0 : G.hint === 2 ? (G.top <= 7 ? G.top : 0) : (G.t ? cur().stage : 0);
  function show(){
    card.classList.toggle('hide', !G.on);
    bGuide.querySelector('.v').textContent = G.on ? 'ON' : 'OFF';
    if (!G.on) return;
    const say = sayText();
    if (say !== lastSay){ gSay.textContent = say; lastSay = say; }
    const s = shownStage();
    if (s !== lastStage){
      gStage.textContent = s >= 1 && s <= 7 ? STAGES[s] : '';
      [...gDots.children].forEach((d, i)=>{ d.className = i + 1 < s ? 'on' : i + 1 === s ? 'now' : ''; });
      lastStage = s;
    }
    if (G.hint !== lastHint){ hintBtns.forEach((b, i)=>b.classList.toggle('on', i === G.hint)); lastHint = G.hint; }
  }
  // 記号の行：いまのひとまとまり（外れたら、もどす手）。名前は画面の向きで決める（手前が F）
  let algKey = '';
  function viewName(fr, vf, name){
    const m = TRACK.cubeMove(fr, name), s = m.mask === 4 ? 1 : -1, k = normQ(-s*m.q);
    let f = '?';
    for (const [a, b] of [['F', 'B'], ['U', 'D'], ['R', 'L']]){
      const n = vf[a];
      if (n.ax === m.ax) f = n.s === s ? a : b;
    }
    return TRACK.mk(f, k);
  }
  function updateAlg(vf){
    let k = '', html = '', back = false;
    if (G.on && G.hint < 2 && G.t && !G.done){
      const nx = TRACK.next(G.t), fr = TRACK.frameOf(G.cl);
      const names = nx.list.map(n=>viewName(fr, vf, n));
      back = nx.wrong;
      k = names.join(' ') + '|' + nx.at + '|' + back;
      if (k !== algKey) html = names.map((n, i)=>`<span class="${i < nx.at ? 'past' : i === nx.at ? 'now' : ''}">${n}</span>`).join('');
    }
    if (k === algKey) return;
    algKey = k;
    gAlg.innerHTML = html;
    gAlg.classList.toggle('back', back);
  }

  // ---- 矢印（キューブの中に置く。不透明な板だけ） ----
  const INK = 0x5a3742;
  const matFill = new T.MeshBasicMaterial({color:0xfffaf2, side:T.DoubleSide});
  const matBack = new T.MeshBasicMaterial({color:0xf5bfd0, side:T.DoubleSide});   // もどす手
  const matLine = new T.MeshBasicMaterial({color:INK, side:T.DoubleSide});
  const shapes = polys=>new T.ShapeGeometry(polys.map(pts=>{ const s = new T.Shape(); pts.forEach(([x, y], i)=>i ? s.lineTo(x, y) : s.moveTo(x, y)); return s; }));
  // まっすぐな矢印（+x 向き）。e だけ太らせたものを縁にする。heads=2 は半回転（先が二重）
  function straight(e, heads){
    const L = 2.5, w = 0.17 + 2*e, hw = 0.52 + 2.8*e, hl = 0.4 + 1.8*e, x1 = L/2 + 1.6*e;
    const out = [[[-L/2 - e, -w/2], [x1 - hl, -w/2], [x1 - hl, w/2], [-L/2 - e, w/2]]];
    for (let i = 0; i < heads; i++){ const x = x1 - i*0.34; out.push([[x - hl, -hw/2], [x, 0], [x - hl, hw/2]]); }
    return shapes(out);
  }
  // 回る面に描く弧の矢印（反時計回り）
  function arc(e, heads){
    const r = 0.95, w = 0.17 + 2*e, hw = 0.52 + 2.8*e, hl = 0.4 + 1.8*e;
    const a0 = 0.5 - e/r, tip = 0.5 + 4.1 + 1.6*e/r, aEnd = tip - hl/r, n = 32, body = [];
    for (let i = 0; i <= n; i++){ const a = a0 + (aEnd - a0)*i/n; body.push([Math.cos(a)*(r + w/2), Math.sin(a)*(r + w/2)]); }
    for (let i = n; i >= 0; i--){ const a = a0 + (aEnd - a0)*i/n; body.push([Math.cos(a)*(r - w/2), Math.sin(a)*(r - w/2)]); }
    const out = [body];
    for (let i = 0; i < heads; i++){
      const t = tip - i*0.34/r, b = t - hl/r;
      out.push([[Math.cos(b)*(r - hw/2), Math.sin(b)*(r - hw/2)], [Math.cos(t)*r, Math.sin(t)*r], [Math.cos(b)*(r + hw/2), Math.sin(b)*(r + hw/2)]]);
    }
    return shapes(out);
  }
  const E = 0.045;
  const GEO = {s:[null, {fill:straight(0, 1), line:straight(E, 1)}, {fill:straight(0, 2), line:straight(E, 2)}],
    a:[null, {fill:arc(0, 1), line:arc(E, 1)}, {fill:arc(0, 2), line:arc(E, 2)}]};
  const noRay = o=>{ o.raycast = ()=>{}; return o; };
  function arrowObj(){
    const g = new T.Group(), inner = new T.Group(), line = noRay(new T.Mesh(GEO.s[1].line, matLine)), fill = noRay(new T.Mesh(GEO.s[1].fill, matFill));
    fill.position.z = 0.006;
    inner.add(line, fill); g.add(inner);
    g.userData = {inner, line, fill, n:new V3(), t:new V3()};
    g.visible = false;
    cubeRoot.add(g);
    return g;
  }
  const strips = [arrowObj(), arrowObj(), arrowObj(), arrowObj()], ring = arrowObj();
  const M4G = new T.Matrix4(), VA = new V3(), VB = new V3(), VC = new V3();
  let arrowKey = '';
  const vec = (ax, s)=>{ const v = new V3(); v.setComponent(ax, s); return v; };
  function setArrow(m, back){
    const k = m.ax + '/' + m.mask + '/' + m.q + '/' + back;
    if (k === arrowKey) return;
    arrowKey = k;
    const c = m.mask === 4 ? 1 : -1, sg = m.q > 0 ? 1 : -1, heads = Math.abs(m.q) === 2 ? 2 : 1, e = vec(m.ax, 1);
    // 層の帯：回す軸に直交する四つの面に、動く向きの矢印
    let i = 0;
    for (let b = 0; b < 3; b++){
      if (b === m.ax) continue;
      for (const s of [-1, 1]){
        const g = strips[i++], u = g.userData, n = vec(b, s);
        u.n.copy(n);
        u.t.crossVectors(e, n).multiplyScalar(sg);
        VB.crossVectors(n, u.t);
        g.quaternion.setFromRotationMatrix(M4G.makeBasis(u.t, VB, n));
        g.position.copy(n).multiplyScalar(1.53).addScaledVector(e, c);
        u.line.geometry = GEO.s[heads].line; u.fill.geometry = GEO.s[heads].fill;
        u.fill.material = back ? matBack : matFill;
      }
    }
    // 回る面：弧の矢印。外から見て、右手の向きに +軸のまわりなら、+の面では反時計回り
    const u = ring.userData, n = vec(m.ax, c);
    u.n.copy(n);
    VA.set(0, 0, 0).setComponent((m.ax + 1) % 3, 1);
    VB.crossVectors(n, VA);
    ring.quaternion.setFromRotationMatrix(M4G.makeBasis(VA, VB, n));
    ring.position.copy(n).multiplyScalar(1.53);
    ring.scale.set(1, sg*c, 1);
    u.line.geometry = GEO.a[heads].line; u.fill.geometry = GEO.a[heads].fill;
    u.fill.material = back ? matBack : matFill;
  }
  // カメラから見える面にだけ出す
  function facing(n){
    VA.copy(n).applyQuaternion(cubeRoot.quaternion);
    VC.copy(VA).multiplyScalar(1.5).add(cubeRoot.position);
    VB.copy(camera.position).sub(VC).normalize();
    return VA.dot(VB) > 0.12;
  }

  // ---- 見る駒の枠（駒の子にして、回すとついて行く） ----
  const cage = new T.Group();
  {
    const S = 1.06, th = 0.05;
    for (let ax = 0; ax < 3; ax++){
      const size = [th, th, th];
      size[ax] = S + th;
      const geo = new T.BoxGeometry(...size), o = [0, 1, 2].filter(i=>i !== ax);
      for (const a of [-1, 1]) for (const b of [-1, 1]){
        const mesh = noRay(new T.Mesh(geo, matLine)), p = [0, 0, 0];
        p[o[0]] = a*S/2; p[o[1]] = b*S/2;
        mesh.position.fromArray(p);
        cage.add(mesh);
      }
    }
  }
  const pieceOf = new Map();
  for (const c of cubies){
    const faces = c.children.filter(o=>o.userData.face).map(o=>o.userData.face);
    pieceOf.set(LC.setKey(faces), c);
  }
  function setCage(fk){
    const c = fk ? pieceOf.get(fk) : null;
    if (!c){ cage.visible = false; return; }
    if (cage.parent !== c) c.add(cage);
    cage.visible = true;
  }

  // ---- 持ち方に向きを合わせる（ひとまとまりごと。見ている向きが違うときだけ） ----
  const M4O = new T.Matrix4();
  const cross = (a, b)=>[a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
  const sameDir = (n, v)=>v[n.ax] === n.s;
  function startOrient(){
    const st = cur(), fr = TRACK.frameOf(G.cl);
    const u = TRACK.toCube(fr, LC.VEC[st.frame.up]), f = TRACK.toCube(fr, LC.VEC[st.frame.front]), r = cross(u, f);
    const vf = viewFrame();
    if (sameDir(vf.U, u) && sameDir(vf.F, f)) return;
    M4O.set(r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, f[0], f[1], f[2], 0, 0, 0, 0, 1);   // 行が r・u・f：キューブの中の向きを、最初の見え方の右・上・手前へ
    const to = new T.Quaternion().setFromRotationMatrix(M4O).premultiply(CUBE_Q0);
    G.orient = {from:cubeRoot.quaternion.clone(), to, t0:performance.now(), dur:700};
  }
  // 指でつかんだら止める（その向きのまま）
  function hold(){ G.orient = null; G.wantOrient = false; }
  // キーを押したら、合わせ終えた向きにしてから読む
  function snap(){ if (G.orient){ cubeRoot.quaternion.copy(G.orient.to); G.orient = null; } }

  // ---- 毎フレーム ----
  let tailKey = '', lastBarTop = -1;
  function tick(now, t){
    const guiding = G.on && G.hint < 2 && G.t && !G.done;
    if (guiding && G.wantOrient && !busy() && !VIEW.spin && !drag){ G.wantOrient = false; startOrient(); }
    if (G.orient){
      const o = G.orient, k = (now - o.t0)/o.dur;
      cubeRoot.quaternion.slerpQuaternions(o.from, o.to, easeInOut(k));
      if (k >= 1) G.orient = null;
    }
    // 矢印：回している間は消す
    const showArrow = guiding && G.hint === 0 && !busy();
    if (showArrow){
      const nx = TRACK.next(G.t);
      setArrow(TRACK.cubeMove(TRACK.frameOf(G.cl), nx.name), nx.wrong);
      const p = Math.sin(t*Math.PI*2/1.2);
      for (const g of strips){ g.visible = facing(g.userData.n); g.userData.inner.position.x = 0.07*p; }
      ring.visible = facing(ring.userData.n);
      ring.userData.inner.rotation.z = 0.07*p;
    } else { for (const g of strips) g.visible = false; ring.visible = false; }
    setCage(guiding ? cur().fk : null);
    if (cage.visible) cage.scale.setScalar(1 + 0.025*Math.sin(t*Math.PI*2/1.2));
    // 下の帯の高さが変わったら（Safari のツールバーの出入り・タブの切り替えなど、resize が来ないことがある）札とカメラを置き直す
    if (Math.abs($('bar').getBoundingClientRect().top - lastBarTop) > 0.5) fitCamera();
    if (G.on){
      updateAlg(viewFrame());
      // 札の角：しろの方を指す
      const r = card.getBoundingClientRect(), b = toScreen(VA.copy(PERCHES.cushion).add(VB.set(0, 0.45, 0)));
      const wide = document.body.classList.contains('wide');
      const k = wide ? 'y' + Math.round(clamp(b.y - r.top, 22, r.height - 22)) : 'x' + Math.round(clamp(b.x - r.left, 26, r.width - 26));
      if (k !== tailKey){
        tailKey = k;
        gTail.style.left = wide ? '' : (+k.slice(1) - 8) + 'px';
        gTail.style.top = wide ? (+k.slice(1) - 8) + 'px' : '';
      }
    }
  }

  // ---- 札の置き場所（fitCamera から） ----
  function layout(){
    const w = innerWidth, h = innerHeight, wide = w >= 560 && w >= h*1.15;
    document.body.classList.toggle('wide', wide);
    const bar = $('bar').getBoundingClientRect();
    card.style.bottom = (h - bar.top + 10) + 'px';
    lastBarTop = bar.top;
    if (!G.on) return {left:0, bottom:0};
    // 文の欄の高さ：どの文も切れずに入る高さを、いまの幅で測る（縦の画面で文が変わってもキューブが動かないように）
    const keep = gSay.textContent;
    gSay.style.height = 'auto';
    let hMax = 0;
    for (const t of [...Object.values(SAY), ...GOAL, ...DONE]){ gSay.textContent = t; hMax = Math.max(hMax, gSay.scrollHeight); }
    gSay.textContent = keep;
    gSay.style.height = hMax + 'px';
    const r = card.getBoundingClientRect();
    return wide ? {left:r.right + 6, bottom:0} : {left:0, bottom:h - r.top + 2};
  }

  // ---- 残す・読む ----
  function dump(){
    const t = G.t;
    return {on:G.on ? 1 : 0, h:G.hint, top:G.top, d:G.done ? 1 : 0, f7:G.f7,
      t:t && {s0:TRACK.key(t.s0), st:{segs:t.step.segs.map(g=>({moves:g.moves})), parts:t.step.parts}, p:t.ptr, o:t.off}};
  }
  const okMove = m=>typeof m === 'string' && !!LC.MOVES[m];
  function restoreStep(d, c){
    const st = d.st, ps = st && st.parts;
    if (typeof d.s0 !== 'string' || d.s0.length !== 54 || !st || !Array.isArray(st.segs) || !Array.isArray(ps) || !ps.length) return null;
    if (!st.segs.every(g=>g && Array.isArray(g.moves) && g.moves.every(okMove)) || !Array.isArray(d.o) || !d.o.every(okMove)) return null;
    const parts = ps.map(p=>p && [1, 2, 3, 4, 5, 6, 7].includes(p.stage) && p.frame && LC.VEC[p.frame.up] && LC.VEC[p.frame.front] && p.from >= 0 ?
      {from:p.from | 0, stage:p.stage, note:String(p.note), shape:p.shape ? String(p.shape) : null, frame:{up:p.frame.up, front:p.frame.front},
        fk:typeof p.fk === 'string' ? p.fk : null, f7:LC.VEC[p.f7] ? p.f7 : null} : null);
    if (parts.some(p=>!p)) return null;
    const p0 = parts[0];
    const t = TRACK.begin(d.s0.split(''), {stage:p0.stage, note:p0.note, shape:p0.shape, frame:p0.frame, segs:st.segs.map(g=>({moves:g.moves})), parts});
    if (!t.seq.length || !(d.p >= 0 && d.p < t.seq.length)) return null;
    t.ptr = d.p | 0; t.off = d.o.slice();
    return TRACK.fits(t, c) ? t : null;
  }
  function boot(){
    let g = null;
    try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); g = d && d.g; } catch (e){}
    const now = read3D();
    G.base = ST.hist.slice().reverse().reduce((c, m)=>LC.applyMv(c, inv(m)), now);
    G.cl = now;
    if (g && typeof g === 'object'){ G.on = g.on !== 0; G.hint = [0, 1, 2].includes(g.h) ? g.h : 0; }
    const c = col();
    G.top = stageNum(c);
    if (active() && !LC.isSolved(c)){
      if (G.hint === 2) G.top = Math.max(G.top, clamp(g && g.top | 0, 0, 7));
      else {
        let t = null;
        try { t = g && g.t && restoreStep(g.t, c); } catch (e){ t = null; }
        if (t){ G.t = t; G.f7 = t.step.parts[t.step.parts.length - 1].f7; }
        else replan(c);
        G.wantOrient = false;   // 開き直したときは、残した向きのまま
      }
    }
    G.done = !!(g && g.d) && LC.isSolved(c);
    show();
  }

  // ---- ボタン ----
  bGuide.addEventListener('click', ()=>{
    G.on = !G.on;
    if (G.on) reset(); else { G.t = null; G.orient = null; show(); }
    fitCamera();
    save();
  });
  hintBtns.forEach((b, i)=>b.addEventListener('click', ()=>{
    if (G.hint === i) return;
    G.hint = i;
    const c = col();
    G.done = G.done && LC.isSolved(c);
    if (i === 2){ G.t = null; G.f7 = null; G.top = stageNum(c); }
    else if (!G.t && active() && !LC.isSolved(c)) replan(c);
    show();
    save();
  }));

  return {moved, reset, rebase, boot, dump, tick, layout, hold, snap, read3D, get state(){ return G; }, get parts(){ return {strips, ring, cage}; }};
})();
