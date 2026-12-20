// ---- 案内の手の追い方（画面に触らない部分） ----
// 3D のキューブの並び（キューブの中の座標。cl）を、真ん中の駒で決めた座標（col。U の真ん中がいつも山吹）に読み替える。
// 持ち替え（X・Y・Z）は col を変えない。真ん中の層は、両側の面を逆に回したのと同じになる。
// 手順は col の面の名前（R U R' U' など）で持ち、見せるときに、いまの向きでキューブの中の手に直す。
const TRACK = (()=>{
  const {VEC, nameOf, idx, P, N} = LC;
  const cross = (a, b)=>[a[1]*b[2] - a[2]*b[1] + 0, a[2]*b[0] - a[0]*b[2] + 0, a[0]*b[1] - a[1]*b[0] + 0];
  const dot = (a, b)=>a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const DIRS = Object.values(VEC);
  // 真ん中の駒の向き：r・u・f が、col の R・U・F の面のキューブの中の向き
  function frameOf(cl){
    const dir = name=>DIRS.find(v=>cl[idx(v, v)] === name);
    const u = dir('U'), f = dir('F');
    return {r:cross(u, f), u, f};
  }
  const toCube = (fr, v)=>[0, 1, 2].map(i=>v[0]*fr.r[i] + v[1]*fr.u[i] + v[2]*fr.f[i] + 0);
  const toCol = (fr, c)=>[dot(c, fr.r) + 0, dot(c, fr.u) + 0, dot(c, fr.f) + 0];
  function colOf(cl, fr = frameOf(cl)){
    const col = new Array(54);
    for (let i = 0; i < 54; i++) col[idx(toCol(fr, P[i]), toCol(fr, N[i]))] = cl[i];
    return col;
  }
  // 手の名前
  const kOf = m=>m.endsWith('2') ? 2 : m.endsWith("'") ? -1 : 1;
  const mk = (f, k)=>f + (k === 2 ? '2' : k === -1 ? "'" : '');
  const invName = m=>mk(m[0], normQ(-kOf(m)));
  // col の手 → キューブの中の手
  function cubeMove(fr, name){
    const d = toCube(fr, VEC[name[0]]), ax = d.findIndex(x=>x !== 0), s = d[ax];
    return faceTurn({ax, s}, sideMask(s), kOf(name));
  }
  // キューブの中の手 → col の手（0〜2 個）。fr は回す前の向き
  function colMoves(fr, m){
    if (m.mask === 7) return [];
    const mid = !!(m.mask & 2), out = [];
    for (const c of [-1, 1]){
      const inMask = !!(m.mask & (1 << (c + 1)));
      if (mid === inMask) continue;   // 真ん中を含む手は、含まない外の層を逆に回したのと同じ
      const q = mid ? -m.q : m.q, d = [0, 0, 0];
      d[m.ax] = c;
      out.push(mk(nameOf(toCol(fr, d)), normQ(-c*q)));
    }
    return out;
  }
  const AXIS = {U:1, D:1, R:0, L:0, F:2, B:2};
  // 外れた手を足す。同じ面の手（間に向かいの面の手だけがあるときも）はまとめる
  function addOff(off, m){
    for (let i = off.length - 1; i >= 0 && AXIS[off[i][0]] === AXIS[m[0]]; i--){
      if (off[i][0] !== m[0]) continue;
      const k = normQ(kOf(off[i]) + kOf(m));
      if (k) off[i] = mk(m[0], k); else off.splice(i, 1);
      return;
    }
    off.push(m);
  }
  const key = col=>col.join('');
  // 一つのまとまりを追い始める
  function begin(col, step){
    const seq = [], segOf = [];
    step.segs.forEach((g, i)=>{ for (const m of g.moves){ seq.push(m); segOf.push(i); } });
    const states = [key(col)];
    let c = col;
    for (const m of seq){ c = LC.apply(c, [m]); states.push(key(c)); }
    return {step, seq, segOf, states, s0:col.slice(), ptr:0, off:[]};
  }
  // 手を一つ（col の手 0〜2 個）回したあとの形で、どこまで進んだかを見る。
  // 'on'：手順の上にいる／'done'：まとまりを終えた／'off'：外れた（もどす手がある）／'lost'：外れすぎた
  function feed(t, col, lm){
    const k = key(col), n = t.states.length;
    for (let d = 0; d < n; d++){
      const j = (t.ptr + d) % n;
      if (t.states[j] === k){ t.ptr = j; t.off = []; return j === t.seq.length ? 'done' : 'on'; }
    }
    for (const m of lm) addOff(t.off, m);
    if (!t.off.length) return 'lost';   // 手順にない形なのに外れた手がない（起きないはず）
    return t.off.length > 6 ? 'lost' : 'off';
  }
  // 次に回す手。外れていればもどす手（同じ面を回しすぎた・足りないときは、その差だけ）
  function next(t){
    if (!t.off.length) return {name:t.seq[t.ptr], wrong:false, list:t.step.segs[t.segOf[t.ptr]].moves, at:t.ptr - t.segOf.indexOf(t.segOf[t.ptr])};
    const want = t.seq[t.ptr];
    if (t.off.length === 1 && t.off[0][0] === want[0]){
      // 回す向き・回数が足りない（同じ面）：違う所ではないので、残りだけを普通の手として出す（N の指摘、2026-12-20）
      const m = mk(want[0], normQ(kOf(want) - kOf(t.off[0])));
      return {name:m, wrong:false, list:[m], at:0};
    }
    const fix = t.off.slice().reverse().map(invName);
    return {name:fix[0], wrong:true, list:fix, at:0};
  }
  // 形が t の今の位置と合っているか（開き直したとき）
  const fits = (t, col)=>key(LC.apply(t.states[t.ptr].split(''), t.off)) === key(col);
  return {frameOf, colOf, toCube, toCol, cubeMove, colMoves, kOf, mk, invName, addOff, begin, feed, next, fits, key};
})();
