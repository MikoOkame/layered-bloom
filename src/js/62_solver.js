// ---- そろえ方（初めての人向けの、段ごとの解き方） ----
// 藤（D）を一段目、山吹（U）を最後の段にする。七つの段：
//   1 藤の十字 → 2 藤の角 → 3 二段目 → 4 山吹の十字 → 5 山吹の辺 → 6 山吹の角の場所 → 7 山吹の角の向き
// plan(col) は、いまの形から「次にやるひとまとまり」を返す：
//   {stage, frame:{up, front}（この向きで持つ）, segs:[{moves, rep}]（手。真ん中の駒の座標の面の名前）, focus（見る駒の位置）, note}
// 手順は持ち方で書き（R U R' U' など）、frame で真ん中の駒の座標の面に直す。覚える手順は段 2〜7 の六つ。
const SOLVER = (()=>{
  const {VEC, nameOf, idx, MOVES, MOVE_NAMES, apply, isSolved, colorsAt, pieceSolved, find, same} = LC;
  const add = (...vs)=>vs.reduce((a, b)=>[a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);
  const neg = a=>[-a[0] + 0, -a[1] + 0, -a[2] + 0];
  const cross = (a, b)=>[a[1]*b[2] - a[2]*b[1] + 0, a[2]*b[0] - a[0]*b[2] + 0, a[0]*b[1] - a[1]*b[0] + 0];
  // 持ち方：上の面と手前の面。右 = 上 × 手前
  function frameMap(up, front){
    const u = VEC[up], f = VEC[front], r = cross(u, f);
    return {U:up, D:nameOf(neg(u)), F:front, B:nameOf(neg(f)), R:nameOf(r), L:nameOf(neg(r))};
  }
  const SIDES = ['F', 'R', 'B', 'L'];
  // 持ち方で書いた手順を、真ん中の駒の座標の手に
  const abs = (alg, fr)=>alg.split(' ').filter(Boolean).map(m=>fr[m[0]] + m.slice(1));
  const pos = (fr, ...names)=>add(...names.map(n=>VEC[fr[n]]));
  const AUF = [[], ['U'], ["U'"], ['U2']];

  const ALG = {
    corner: "R U R' U'",
    right: "U R U' R' U' F' U F",
    left: "U' L' U L U F U' F'",
    cross: "F R U R' U' F'",
    edges: "R U R' U R U2 R' U",
    corners: "U R U' L' U R' U' L",
    twist: "R' D' R D",
  };

  // ---- 段の見分け ----
  const D_EDGES = [[0, -1, 1], [1, -1, 0], [0, -1, -1], [-1, -1, 0]];
  const D_CORNERS = [[1, -1, 1], [1, -1, -1], [-1, -1, -1], [-1, -1, 1]];
  const MID_EDGES = [[1, 0, 1], [1, 0, -1], [-1, 0, -1], [-1, 0, 1]];
  const U_EDGES = [[0, 1, 1], [1, 1, 0], [0, 1, -1], [-1, 1, 0]];
  const U_CORNERS = [[1, 1, 1], [1, 1, -1], [-1, 1, -1], [-1, 1, 1]];
  const upColor = (col, p)=>col[idx(p, [0, 1, 0])];
  const edgesOriented = col=>U_EDGES.filter(p=>upColor(col, p) === 'U').length;
  const cornerPlaced = (col, p)=>LC.setKey(colorsAt(col, p)) === LC.setKey(LC.normalsAt(p).map(nameOf));
  function stageOf(col){
    if (!D_EDGES.every(p=>pieceSolved(col, p))) return 1;
    if (!D_CORNERS.every(p=>pieceSolved(col, p))) return 2;
    if (!MID_EDGES.every(p=>pieceSolved(col, p))) return 3;
    if (edgesOriented(col) < 4) return 4;
    if (!U_EDGES.every(p=>pieceSolved(col, p))) return 5;
    if (!U_CORNERS.every(p=>cornerPlaced(col, p))) return 6;
    return isSolved(col) ? 0 : 7;
  }

  // ---- 1 藤の十字：辺を一つずつ、置いた辺を崩さない一番短い手で（探して決める） ----
  const W = 54;
  let seen = null;
  function bfs(start, goal, maxDepth){
    const k = start.length, size = Math.pow(W, k);
    if (!seen || seen.length < size) seen = new Int8Array(Math.pow(W, 4));
    seen.fill(0, 0, size);
    const enc = a=>{ let e = 0; for (let i = k - 1; i >= 0; i--) e = e*W + a[i]; return e; };
    const dec = e=>{ const a = []; for (let i = 0; i < k; i++){ a.push(e % W); e = Math.floor(e/W); } return a; };
    const g = enc(goal), s = enc(start);
    if (g === s) return [];
    seen[s] = -1;
    let frontier = [s];
    for (let d = 0; d < maxDepth && frontier.length; d++){
      const next = [];
      for (const e of frontier){
        const st = dec(e);
        for (let mi = 0; mi < MOVE_NAMES.length; mi++){
          const perm = MOVES[MOVE_NAMES[mi]];
          let ne = 0;
          for (let i = k - 1; i >= 0; i--) ne = ne*W + perm[st[i]];
          if (seen[ne]) continue;
          seen[ne] = mi + 1;
          if (ne === g){
            const path = [];
            let cur = ne;
            while (seen[cur] > 0){
              const m = MOVE_NAMES[seen[cur] - 1], inv = MOVES[LC.invMove(m)];
              path.push(m);
              cur = enc(dec(cur).map(x=>inv[x]));
            }
            return path.reverse();
          }
          next.push(ne);
        }
      }
      frontier = next;
    }
    return null;
  }
  // 十字の辺：藤のシールの番号で追う
  const dSticker = (col, side)=>{ const p = find(col, ['D', side]); return idx(p, LC.normalsAt(p).find(n=>col[idx(p, n)] === 'D')); };
  function planCross(col){
    const done = [], todo = [];
    for (const side of SIDES){
      const home = add(VEC.D, VEC[side]);
      (pieceSolved(col, home) ? done : todo).push(side);
    }
    let best = null;
    for (const side of todo){
      const list = done.concat([side]);
      const start = list.map(s=>dSticker(col, s)), goal = list.map(s=>idx(add(VEC.D, VEC[s]), [0, -1, 0]));
      const path = bfs(start, goal, 9);
      if (path && (!best || path.length < best.path.length)) best = {side, path};
    }
    return {stage:1, frame:{up:'D', front:best.side}, segs:[{moves:best.path}], focus:find(col, ['D', best.side]), note:'cross'};
  }

  // ---- 2 藤の角：角を真上（右手前の上）に回して、R U R' U' をそろうまで ----
  function planCorner(col){
    let best = null;
    for (let i = 0; i < 4; i++){
      const slot = D_CORNERS[i];
      if (pieceSolved(col, slot)) continue;
      const colors = colorsAt(LC.SOLVED, slot), p = find(col, colors);
      // 入れる場所が右手前の下になる持ち方
      const a = nameOf([slot[0], 0, 0]), b = nameOf([0, 0, slot[2]]);
      const fr = frameMap('U', a).R === b ? frameMap('U', a) : frameMap('U', b);
      const rep = abs(ALG.corner, fr);
      if (p[1] === 1){
        // 上にある：U で真上へ → 入るまでくり返す
        for (const u of AUF){
          const c1 = apply(col, u);
          if (!same(find(c1, colors), pos(fr, 'U', 'F', 'R'))) continue;
          let c = c1, n = 0;
          while (n < 6 && !pieceSolved(c, slot)){ c = apply(c, rep); n++; }
          if (n >= 6) continue;
          const cost = u.length + 4*n;
          if (!best || cost < best.cost) best = {cost, fr, segs:[...(u.length ? [{moves:u}] : []), ...Array.from({length:n}, ()=>({moves:rep, rep:true}))], focus:p, note:'corner'};
        }
      } else {
        // 下にある：いまの場所を右手前の下にして持つ。自分の場所ならそろうまで、違う場所なら一度だけで上に出す
        const here = nameOf([p[0], 0, 0]), there = nameOf([0, 0, p[2]]);
        const fh = frameMap('U', here).R === there ? frameMap('U', here) : frameMap('U', there);
        const rh = abs(ALG.corner, fh);
        let c = col, n = 0;
        if (same(p, slot)){ while (n < 6 && !pieceSolved(c, slot)){ c = apply(c, rh); n++; } }
        else n = 1;
        const cost = 100 + 4*n;
        if (!best || cost < best.cost) best = {cost, fr:fh, segs:Array.from({length:n}, ()=>({moves:rh, rep:true})), focus:p, note:same(p, slot) ? 'cornerTwist' : 'cornerOut'};
      }
    }
    return {stage:2, frame:{up:'U', front:best.fr.F}, segs:best.segs, focus:best.focus, note:best.note};
  }

  // ---- 3 二段目：上の辺を横の色に合わせ、右か左の手順で入れる ----
  function planMiddle(col){
    let best = null;
    for (const p of U_EDGES){
      const cs = colorsAt(col, p);
      if (cs.includes('U')) continue;
      const top = upColor(col, p), side = cs.find(c=>c !== top);
      const fr = frameMap('U', side);
      const alg = top === fr.R ? ALG.right : ALG.left;
      for (const u of AUF){
        const c1 = apply(col, u);
        if (!same(find(c1, cs), pos(fr, 'U', 'F')) || c1[idx(pos(fr, 'U', 'F'), [0, 1, 0])] !== top) continue;
        const cost = u.length + 8;
        if (!best || cost < best.cost) best = {cost, fr, segs:[...(u.length ? [{moves:u}] : []), {moves:abs(alg, fr)}], focus:p, note:top === fr.R ? 'right' : 'left'};
      }
    }
    if (!best){
      // 上に入れられる辺がない：真ん中の段で違う辺を、右の手順で一度上に出す
      const p = MID_EDGES.find(q=>!pieceSolved(col, q));
      const a = nameOf([p[0], 0, 0]), b = nameOf([0, 0, p[2]]);
      const fr = frameMap('U', b).R === a ? frameMap('U', b) : frameMap('U', a);
      best = {fr, segs:[{moves:abs(ALG.right, fr)}], focus:p, note:'middleOut'};
    }
    return {stage:3, frame:{up:'U', front:best.fr.F}, segs:best.segs, focus:best.focus, note:best.note};
  }

  // ---- 4 山吹の十字：F R U R' U' F' を、形に合わせた向きで ----
  // 形：点 → L → 線 → 十字。L は左奥に、線は横に持つと一つ先の形になる
  function crossShape(col){
    const up = U_EDGES.map(p=>upColor(col, p) === 'U'), n = up.filter(Boolean).length;
    if (n === 4) return 3;
    if (n === 2) return (up[0] && up[2]) || (up[1] && up[3]) ? 2 : 1;
    return 0;
  }
  // 持ち方で見て、上を向いた黄の辺（F・R・B・L のどれ）
  const upEdges = (col, fr)=>['F', 'R', 'B', 'L'].filter(n=>upColor(col, pos(fr, 'U', n)) === 'U').join('');
  function planTopCross(col){
    const sh = crossShape(col), shape = ['dot', 'L', 'line'][sh];
    // L は左奥（後ろと左）、線は横（右と左）に、上の段を回して置く（持ち方は変えない）。点はどこからでも
    const want = {L:'BL', line:'RL'}[shape], fr = frameMap('U', 'F');
    const u = AUF.find(u=>!want || upEdges(apply(col, u), fr) === want);
    return {stage:4, frame:{up:'U', front:'F'}, segs:[...(u.length ? [{moves:u}] : []), {moves:abs(ALG.cross, fr)}], focus:null, note:'topCross', shape};
  }

  // ---- 5 山吹の辺：上を回して二つ合わせ、R U R' U R U2 R' U ----
  const edgesMatch = col=>U_EDGES.filter(p=>pieceSolved(col, p)).length;
  const aufFor = (col, test)=>AUF.find(u=>test(apply(col, u)));
  function planTopEdges(col){
    const only = aufFor(col, c=>edgesMatch(c) === 4);
    if (only) return {stage:5, frame:{up:'U', front:'F'}, segs:[{moves:only}], focus:null, note:'align'};
    let pre = AUF[0], m = -1;
    for (const u of AUF){ const k = edgesMatch(apply(col, u)); if (k > m){ m = k; pre = u; } }
    const c0 = apply(col, pre);
    // 合った二つが隣りなら、後ろと右に置く。向かい合わせなら、どこからでも一度（そのあと隣りになる）
    const matched = fr=>['F', 'R', 'B', 'L'].filter(n=>pieceSolved(c0, pos(fr, 'U', n))).join('');
    const adj = !['FB', 'RL'].includes(matched(frameMap('U', 'F')));
    const f = adj ? SIDES.find(f=>matched(frameMap('U', f)) === 'RB') : 'F';
    const fr = frameMap('U', f), mv = abs(ALG.edges, fr), a = aufFor(apply(c0, mv), c=>edgesMatch(c) === 4) || [];
    const segs = [...(pre.length ? [{moves:pre}] : []), {moves:mv}, ...(a.length ? [{moves:a}] : [])];
    return {stage:5, frame:{up:'U', front:f}, segs, focus:null, note:'topEdges', shape:adj ? 'adj' : 'opp'};
  }

  // ---- 6 山吹の角の場所：場所の合った角を右手前に、U R U' L' U R' U' L ----
  const placedCount = col=>U_CORNERS.filter(p=>cornerPlaced(col, p)).length;
  function planTopCorners(col){
    for (const f of SIDES){
      const fr = frameMap('U', f), mv = abs(ALG.corners, fr);
      for (let n = 1; n <= 2; n++){
        let c = col;
        for (let i = 0; i < n; i++) c = apply(c, mv);
        if (placedCount(c) === 4) return {stage:6, frame:{up:'U', front:f}, segs:Array.from({length:n}, ()=>({moves:mv, rep:true})), focus:pos(fr, 'U', 'F', 'R'), note:'topCorners'};
      }
    }
    const fr = frameMap('U', 'F');
    return {stage:6, frame:{up:'U', front:'F'}, segs:[{moves:abs(ALG.corners, fr)}], focus:null, note:'topCornersNone'};
  }

  // ---- 7 山吹の角の向き：持ち方を変えずに、右手前の角へ R' D' R D をくり返し、U で次の角を右手前へ ----
  function step7(col, front){
    const fr = frameMap('U', front), ufr = pos(fr, 'U', 'F', 'R');
    if (U_CORNERS.every(p=>upColor(col, p) === 'U')){
      const a = aufFor(col, isSolved);
      return a && a.length ? {stage:7, frame:{up:'U', front}, segs:[{moves:a}], focus:null, note:'finish'} : null;
    }
    if (upColor(col, ufr) !== 'U'){
      const rep = abs(ALG.twist, fr);
      let c = col, n = 0;
      while (n < 6 && upColor(c, ufr) !== 'U'){ c = apply(c, rep); n++; }
      return {stage:7, frame:{up:'U', front}, segs:Array.from({length:n}, ()=>({moves:rep, rep:true})), focus:ufr, note:'twist'};
    }
    const u = AUF.find(m=>m.length && upColor(apply(col, m), ufr) !== 'U');
    return {stage:7, frame:{up:'U', front}, segs:[{moves:u}], focus:null, note:'nextCorner'};
  }
  // この持ち方で七段目を続けて、最後までそろうか（途中で下が崩れているときの見分け）
  function finishes7(col, front){
    let c = col;
    for (let i = 0; i < 30; i++){
      const s = step7(c, front);
      if (!s) return isSolved(c);
      for (const g of s.segs) c = apply(c, g.moves);
    }
    return false;
  }
  function start7(col){
    const f = SIDES.find(f=>upColor(col, pos(frameMap('U', f), 'U', 'F', 'R')) !== 'U') || 'F';
    return step7(col, f);
  }

  // ctx.front7：七段目の途中なら、その持ち方（七段目は持ち方を変えない）
  function plan(col, ctx = {}){
    if (isSolved(col)) return null;
    if (ctx.front7 && finishes7(col, ctx.front7)) return step7(col, ctx.front7);
    switch (stageOf(col)){
      case 1: return planCross(col);
      case 2: return planCorner(col);
      case 3: return planMiddle(col);
      case 4: return planTopCross(col);
      case 5: return planTopEdges(col);
      case 6: return planTopCorners(col);
      default: return start7(col);
    }
  }
  return {plan, stageOf, frameMap, ALG, abs, finishes7};
})();
