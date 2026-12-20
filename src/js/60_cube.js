// ---- 教えるための、キューブの色の並び（3D とは切り離して持つ） ----
// 座標は真ん中の駒で決める：U=+y（山吹）、D=-y（藤）、R=+x、L=-x、F=+z、B=-z。
// 持ち替え（X・Y・Z）や真ん中の層を回したあとでも、真ん中の駒の並びに合わせて読み直すので、いつも U の面の真ん中は山吹。
// シール 54 枚を「駒の位置 p」と「向き n」で番号にする。col[番号] がそのシールの色（面の名前 U〜B）。
const LC = (()=>{
  const NAMES = ['U', 'D', 'R', 'L', 'F', 'B'];
  const VEC = {U:[0, 1, 0], D:[0, -1, 0], R:[1, 0, 0], L:[-1, 0, 0], F:[0, 0, 1], B:[0, 0, -1]};
  const same = (a, b)=>a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  const nameOf = v=>NAMES.find(f=>same(VEC[f], v));
  const key = (p, n)=>p.join() + '/' + n.join();
  const P = [], N = [], IDX = new Map();
  for (const f of NAMES){
    const n = VEC[f];
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++){
      const p = [x, y, z];
      if (p[0]*n[0] + p[1]*n[1] + p[2]*n[2] !== 1) continue;
      IDX.set(key(p, n), P.length); P.push(p); N.push(n);
    }
  }
  const idx = (p, n)=>IDX.get(key(p.map(v=>v + 0), n.map(v=>v + 0)));   // -0 を 0 に
  // 軸 ax のまわりに +90°（右手の向き）を t 回
  function rot(v, ax, t){
    let [x, y, z] = v;
    for (let i = 0; i < ((t % 4) + 4) % 4; i++){
      if (ax === 0) [y, z] = [-z, y];
      else if (ax === 1) [x, z] = [z, -x];
      else [x, y] = [-y, x];
    }
    return [x + 0, y + 0, z + 0];
  }
  // 面の手：'R'（外から見て時計回り）、"R'"（反時計回り）、'R2'。シールの行き先の表
  const MOVES = {};
  for (const f of NAMES){
    const n = VEC[f], ax = n.findIndex(c=>c !== 0), s = n[ax];
    for (const [suf, k] of [['', 1], ["'", -1], ['2', 2]]){
      const t = -s*k, perm = new Int16Array(54);
      for (let i = 0; i < 54; i++) perm[i] = P[i][ax] === s ? idx(rot(P[i], ax, t), rot(N[i], ax, t)) : i;
      MOVES[f + suf] = perm;
    }
  }
  const MOVE_NAMES = Object.keys(MOVES);
  function permute(col, perm){ const d = new Array(54); for (let i = 0; i < 54; i++) d[perm[i]] = col[i]; return d; }
  function apply(col, seq){
    let c = col;
    for (const m of seq) c = permute(c, MOVES[m]);
    return c;
  }
  // 3D のキューブの手 {ax, mask, q}（mask の層を、+軸のまわりに右手の向きで q×90°）。真ん中の層・持ち替えも
  const MV = new Map();
  function mvPerm(ax, mask, q){
    const k = ax*100 + mask*10 + q + 2;
    let perm = MV.get(k);
    if (!perm){
      perm = new Int16Array(54);
      for (let i = 0; i < 54; i++) perm[i] = mask & (1 << (P[i][ax] + 1)) ? idx(rot(P[i], ax, q), rot(N[i], ax, q)) : i;
      MV.set(k, perm);
    }
    return perm;
  }
  const applyMv = (col, m)=>permute(col, mvPerm(m.ax, m.mask, m.q));
  const invMove = m=>m.endsWith('2') ? m : m.endsWith("'") ? m[0] : m + "'";
  const SOLVED = N.map(nameOf);
  const isSolved = col=>col.every((c, i)=>c === SOLVED[i]);
  // 駒：位置 p のシールの向き（0 でない座標ごとに一枚）
  const normalsAt = p=>p.map((v, ax)=>{ if (!v) return null; const n = [0, 0, 0]; n[ax] = v; return n; }).filter(Boolean);
  const colorsAt = (col, p)=>normalsAt(p).map(n=>col[idx(p, n)]);
  const pieceSolved = (col, p)=>normalsAt(p).every(n=>col[idx(p, n)] === nameOf(n));
  const setKey = cs=>cs.slice().sort().join('');
  const EDGES = [], CORNERS = [];
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++){
    const k = Math.abs(x) + Math.abs(y) + Math.abs(z);
    if (k === 2) EDGES.push([x, y, z]); else if (k === 3) CORNERS.push([x, y, z]);
  }
  // その色の組の駒がいまある位置
  function find(col, colors){
    const want = setKey(colors), list = colors.length === 2 ? EDGES : CORNERS;
    return list.find(p=>setKey(colorsAt(col, p)) === want);
  }
  return {NAMES, VEC, same, nameOf, idx, rot, MOVES, MOVE_NAMES, apply, applyMv, invMove, SOLVED, isSolved, normalsAt, colorsAt, pieceSolved, setKey, EDGES, CORNERS, find, P, N};
})();
