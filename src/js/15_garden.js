// ---- 庭 ----
// 芝・石畳・台座とクッション・薔薇のアーチ・生け垣・薔薇の茂み・花壇・木立・遠くのお城。
// 形は three.js の基本の形で組む。並びは決まった種の乱数で作り、開くたびに同じ庭になるようにした。
const GROUND = -6;
const seeded = seed=>()=>{ seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; };
const R = seeded(20261220);
const rr = (a, b)=>a + R()*(b - a);
const garden = new T.Group();
scene.add(garden);
const lam = (color, extra = {})=>new T.MeshLambertMaterial(Object.assign({color}, extra));

// 頂点を少し揺らして、葉の茂った形にする
function bumpy(geo, amp, freq, seed = 0){
  const p = geo.attributes.position, v = new V3();
  for (let i = 0; i < p.count; i++){
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x*freq + seed)*Math.sin(v.y*freq*1.3 + seed*2) + Math.sin(v.z*freq*0.9 - seed)*Math.cos(v.x*freq*0.7 + v.y*freq);
    v.multiplyScalar(1 + amp*n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
function add(mesh, x, y, z, {cast = false, receive = false} = {}){
  mesh.position.set(x, y, z);
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  garden.add(mesh);
  return mesh;
}
// 同じ形をたくさん置く（花・葉・薔薇）
function scatter(geo, mat, list){
  const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D(), c = new T.Color();
  list.forEach((it, i)=>{
    o.position.copy(it.p); o.quaternion.copy(it.q || new T.Quaternion()); o.scale.setScalar(it.s || 1);
    if (it.sv) o.scale.copy(it.sv);
    o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.set(it.c));
  });
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  garden.add(m);
  return m;
}
const randQ = ()=>new T.Quaternion().setFromEuler(new T.Euler(rr(0, 6.3), rr(0, 6.3), rr(0, 6.3)));
const choose = arr=>arr[Math.floor(R()*arr.length)];

// 芝：明るさを少しずつ変える
{
  const g = new T.PlaneGeometry(300, 300, 90, 90);
  g.rotateX(-HALF_PI);
  const p = g.attributes.position, col = [], c = new T.Color(), a = new T.Color(0x86b866), b = new T.Color(0x6fa252);
  for (let i = 0; i < p.count; i++){
    const x = p.getX(i), z = p.getZ(i);
    const n = 0.5 + 0.25*Math.sin(x*0.21 + z*0.13) + 0.25*Math.sin(z*0.37 - x*0.11);
    c.copy(b).lerp(a, n); col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  add(new T.Mesh(g, lam(0xffffff, {vertexColors:true})), 0, GROUND, 0, {receive:true});
}
// 石畳：台座のまわりの丸い広場と、アーチへ続く道・手前へ続く道
const stone = lam(0xefe7da), stoneEdge = lam(0xd9ccb7);
{
  const plaza = new T.Mesh(new T.CircleGeometry(4.3, 64), stone); plaza.rotation.x = -HALF_PI;
  add(plaza, 0, GROUND + 0.015, 0, {receive:true});
  const ring = new T.Mesh(new T.RingGeometry(4.3, 4.75, 64), stoneEdge); ring.rotation.x = -HALF_PI;
  add(ring, 0, GROUND + 0.02, 0, {receive:true});
  for (const [z0, z1] of [[-4.4, -40], [4.4, 30]]){
    const len = Math.abs(z1 - z0);
    const path = new T.Mesh(new T.PlaneGeometry(2.6, len), stone); path.rotation.x = -HALF_PI;
    add(path, 0, GROUND + 0.01, (z0 + z1)/2, {receive:true});
    for (const sx of [-1, 1]){
      const edge = new T.Mesh(new T.PlaneGeometry(0.22, len), stoneEdge); edge.rotation.x = -HALF_PI;
      add(edge, sx*1.4, GROUND + 0.012, (z0 + z1)/2, {receive:true});
    }
  }
}
// 台座（白い大理石）
{
  const prof = [[0, -6], [1.3, -6], [1.3, -5.78], [1.1, -5.72], [1.04, -5.55], [0.74, -5.45], [0.58, -5.25], [0.5, -4.85], [0.47, -4.4],
    [0.52, -4.0], [0.7, -3.8], [0.98, -3.66], [1.22, -3.58], [1.22, -3.36], [0, -3.36]].map(([r, y])=>new T.Vector2(r, y - GROUND));
  const ped = new T.Mesh(new T.LatheGeometry(prof, 56), new T.MeshLambertMaterial({color:0xf7f3ec}));
  add(ped, 0, GROUND, 0, {cast:true, receive:true});
  const band = new T.Mesh(new T.TorusGeometry(1.21, 0.035, 8, 64), goldMat); band.rotation.x = HALF_PI;
  add(band, 0, -3.47, 0);
}
// クッション（薔薇色のびろうど、金の房）
const CUSHION_TOP = -2.86;
{
  const g = roundedBox(1, 0.12, 3);
  g.scale(2.4, 0.46, 2.4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++){   // まんなかをふくらませる
    const x = p.getX(i)/1.2, z = p.getZ(i)/1.2, y = p.getY(i);
    const k = Math.max(0, 1 - Math.pow(Math.max(Math.abs(x), Math.abs(z)), 2.2));
    p.setY(i, y + Math.sign(y)*0.09*k);
  }
  g.computeVertexNormals();
  const velvet = new T.MeshPhysicalMaterial({color:0xcf5f84, roughness:0.85, sheen:1, sheenColor:new T.Color(0xffc6d6), sheenRoughness:0.45});
  add(new T.Mesh(g, velvet), 0, CUSHION_TOP - 0.32, 0, {cast:true, receive:true});
  const knob = new T.SphereGeometry(0.075, 12, 8), tassel = new T.ConeGeometry(0.075, 0.3, 12, 1, true);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]){
    add(new T.Mesh(knob, goldMat), sx*1.17, CUSHION_TOP - 0.3, sz*1.17);
    add(new T.Mesh(tassel, goldMat), sx*1.2, CUSHION_TOP - 0.47, sz*1.2);
  }
}

// 薔薇の色
const ROSES = [0xe8638f, 0xf3a9c0, 0xfbf1ec, 0xd23f6c, 0xf7c6d3];
const roseGeo = new T.SphereGeometry(0.15, 10, 7).scale(1, 0.8, 1);
const leafGeo = new T.SphereGeometry(0.17, 7, 5).scale(1, 0.55, 1.25);
const roseMat = lam(0xffffff), leafMat = lam(0xffffff);
const roseList = [], leafList = [];
const LEAVES = [0x4f8a44, 0x5e9a4f, 0x467d3d, 0x6aa65a];
// 点 p のまわりに葉と薔薇をつける（n：葉の数、roses：薔薇の数、spread：広がり）
function bloom(p, n, roses, spread){
  for (let i = 0; i < n; i++) leafList.push({p:p.clone().add(new V3(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(spread)), q:randQ(), s:rr(0.8, 1.4), c:choose(LEAVES)});
  for (let i = 0; i < roses; i++) roseList.push({p:p.clone().add(new V3(rr(-1, 1), rr(-0.6, 1), rr(-0.3, 1)).multiplyScalar(spread)), q:randQ(), s:rr(0.8, 1.25), c:choose(ROSES)});
}

// 薔薇のアーチ：二重の白い鉄のアーチに、葉と薔薇をからませる
const ARCH = {z:-6.6, depth:0.9, r:3.5, top:0.1};
const archPerch = [];
{
  const iron = lam(0xfbf8f2);
  const tube = 0.075;
  for (const dz of [0, -ARCH.depth]){
    const z = ARCH.z + dz;
    for (const sx of [-1, 1]){
      const post = new T.Mesh(new T.CylinderGeometry(tube, tube, ARCH.top - GROUND, 10), iron);
      add(post, sx*ARCH.r, (ARCH.top + GROUND)/2, z, {cast:true});
    }
    const arc = new T.Mesh(new T.TorusGeometry(ARCH.r, tube, 8, 48, Math.PI), iron);
    add(arc, 0, ARCH.top, z, {cast:true});
  }
  // 前後をつなぐ横木
  for (let i = 0; i <= 8; i++){
    const a = i/8*Math.PI, x = Math.cos(a)*ARCH.r, y = ARCH.top + Math.sin(a)*ARCH.r;
    const bar = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, ARCH.depth, 6), iron);
    bar.rotation.x = HALF_PI; add(bar, x, y, ARCH.z - ARCH.depth/2);
  }
  // 葉と薔薇（上ほど厚く、柱は下の方だけ）
  const mid = ARCH.z - ARCH.depth/2;
  for (let i = 0; i <= 40; i++){
    const a = i/40*Math.PI, x = Math.cos(a)*ARCH.r, y = ARCH.top + Math.sin(a)*ARCH.r;
    bloom(new V3(x, y, mid), 9, R() < 0.75 ? 2 : 1, 0.42);
  }
  for (const sx of [-1, 1]) for (let y = GROUND + 0.3; y < ARCH.top; y += 0.42){
    const k = (y - GROUND)/(ARCH.top - GROUND);
    if (R() < 0.35 + 0.5*Math.abs(k - 0.5)) bloom(new V3(sx*ARCH.r, y, mid), 6, R() < 0.5 ? 1 : 0, 0.38);
  }
  // 鳥のとまる所：アーチの肩の上
  for (const a of [Math.PI*0.78, Math.PI*0.24]){
    archPerch.push(new V3(Math.cos(a)*ARCH.r, ARCH.top + Math.sin(a)*ARCH.r + 0.3, ARCH.z + 0.05));
  }
}

// 生け垣：後ろに半円。真ん中は道のために空ける。つなぎ目に丸い刈り込み
const HEDGE_R = 12.5;
const hedgePerch = [];
{
  const hedgeMat = lam(0x52804a);
  const topiMat = lam(0x5f8f50);
  const segGeo = bumpy(roundedBox(1, 0.18, 2).scale(2.3, 1.5, 1.2), 0.035, 4.5, 1.3);
  const ballGeo = bumpy(new T.SphereGeometry(0.62, 24, 16), 0.04, 6, 2.1);
  const stemGeo = new T.CylinderGeometry(0.09, 0.12, 0.7, 8);
  const pot = lam(0xf2ede4);
  for (let a = -1.45; a <= 1.45; a += 0.19){
    if (Math.abs(a) < 0.12) continue;
    const x = Math.sin(a)*HEDGE_R, z = -Math.cos(a)*HEDGE_R;
    const m = new T.Mesh(segGeo, hedgeMat); m.rotation.y = -a;
    add(m, x, GROUND + 0.75, z, {receive:true});
  }
  for (const a of [-1.33, -0.95, -0.57, -0.22, 0.22, 0.57, 0.95, 1.33]){
    const x = Math.sin(a)*HEDGE_R, z = -Math.cos(a)*HEDGE_R;
    add(new T.Mesh(new T.CylinderGeometry(0.42, 0.34, 0.5, 16), pot), x, GROUND + 1.75, z);
    add(new T.Mesh(stemGeo, lam(0x7a5a3e)), x, GROUND + 2.3, z);
    add(new T.Mesh(ballGeo, topiMat), x, GROUND + 3.05, z);
    hedgePerch.push(new V3(x, GROUND + 3.62, z));
  }
}
// 薔薇の茂み：アーチの足もとと、生け垣の前
{
  const bushMat = lam(0x4d8443);
  const spots = [[-4.3, -6.2, 1.0], [4.3, -6.4, 1.0], [-7.5, -9.5, 1.2], [7.8, -9.8, 1.2], [-10.5, -5.5, 1.1], [10.8, -5.8, 1.1], [-5.6, 1.5, 0.9], [5.9, 1.2, 0.9]];
  spots.forEach(([x, z, s], i)=>{
    const g = bumpy(new T.SphereGeometry(1, 24, 16), 0.06, 5, i*1.7).scale(1.25*s, 0.85*s, 1.1*s);
    add(new T.Mesh(g, bushMat), x, GROUND + 0.62*s, z, {cast:true});
    for (let k = 0; k < 22; k++){
      const d = new V3(rr(-1, 1), rr(-0.1, 1), rr(-0.2, 1)).normalize();
      roseList.push({p:new V3(x + d.x*1.25*s, GROUND + 0.62*s + d.y*0.85*s, z + d.z*1.1*s), q:randQ(), s:rr(1, 1.5)*s, c:choose(ROSES)});
    }
  });
}
// 花壇：小さな花を散らす
{
  const fl = [], cols = [0xf6c2d2, 0xfdf7f2, 0xc7b3ea, 0xf8e08e, 0xf09ab4, 0xb9d3f3];
  const bed = (cx, cz, rx, rz, n)=>{
    for (let i = 0; i < n; i++){
      const a = rr(0, 6.28), r = Math.sqrt(R());
      fl.push({p:new V3(cx + Math.cos(a)*r*rx, GROUND + rr(0.05, 0.25), cz + Math.sin(a)*r*rz),
        q:new T.Quaternion().setFromEuler(new T.Euler(-HALF_PI + rr(-0.4, 0.4), 0, rr(0, 6.3))), s:rr(0.8, 1.3), c:choose(cols)});
    }
  };
  for (const sx of [-1, 1]){
    bed(sx*3.4, 6, 1.0, 3.5, 140);          // 手前の道の両わき
    bed(sx*6.2, -7.5, 2.2, 1.4, 160);       // アーチの両わき
    bed(sx*9.6, -9.5, 2.4, 1.2, 150);       // 生け垣の前
    bed(sx*8.5, 2.5, 2.0, 2.6, 160);
  }
  const g = new T.CircleGeometry(0.13, 5);
  scatter(g, lam(0xffffff, {side:T.DoubleSide}), fl);
  const leaves = fl.filter((_, i)=>i % 2 === 0).map(f=>({p:f.p.clone().setY(GROUND + 0.08), q:randQ(), s:rr(0.7, 1.1), c:choose(LEAVES)}));
  scatter(leafGeo, leafMat, leaves);
}
// 木立：生け垣の向こう
{
  const trunk = lam(0x8a6b4d);
  const crowns = [lam(0x86b264), lam(0x78a65a), lam(0x92bb70)];
  for (let i = 0; i < 18; i++){
    const a = -1.5 + i/17*3 + rr(-0.05, 0.05), r = rr(26, 38);
    if (a > -0.02 && a < 0.3) continue;   // お城が見えるように空ける
    const x = Math.sin(a)*r, z = -Math.cos(a)*r - 2, s = rr(0.8, 1.15);
    add(new T.Mesh(new T.CylinderGeometry(0.35*s, 0.5*s, 5*s, 8), trunk), x, GROUND + 2.5*s, z);
    for (let k = 0; k < 3; k++){
      const g = bumpy(new T.SphereGeometry(rr(2.2, 3)*s, 20, 14), 0.07, 1.6, i + k);
      add(new T.Mesh(g, crowns[(i + k) % 3]), x + rr(-1.6, 1.6)*s, GROUND + (5.2 + rr(0, 2.2))*s, z + rr(-1, 1)*s);
    }
  }
  // 遠くの丘
  for (const [x, z, sx, sy] of [[-70, -120, 60, 10], [30, -140, 70, 14], [110, -90, 50, 9], [-130, -60, 50, 8]]){
    const hill = new T.Mesh(new T.SphereGeometry(1, 24, 12), lam(0x9fc283));
    hill.scale.set(sx, sy, sx*0.6); add(hill, x, GROUND - 1, z);
  }
}
// 遠くのお城：白い壁に、水色と桃色のとんがり屋根
{
  const wall = lam(0xfaf3ef), blue = lam(0x8fb2e2), pink = lam(0xe9a8bf), gold = lam(0xe8c87a);
  const cx = 11, cz = -95, base = GROUND + 2;
  const g = new T.Group();
  const box = (w, h, d, x, y, z, m)=>{ const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); };
  const tower = (r, h, x, z, roof, rh)=>{
    const t = new T.Mesh(new T.CylinderGeometry(r, r, h, 20), wall); t.position.set(x, h/2, z); g.add(t);
    const c = new T.Mesh(new T.ConeGeometry(r*1.25, rh, 20), roof); c.position.set(x, h + rh/2, z); g.add(c);
    const f = new T.Mesh(new T.SphereGeometry(r*0.18, 8, 6), gold); f.position.set(x, h + rh + r*0.1, z); g.add(f);
  };
  box(16, 9, 8, 0, 4.5, 0, wall);
  box(7, 14, 6, 0, 7, -1, wall);
  tower(2.1, 22, 0, -1, blue, 9);
  tower(1.5, 14, -8.5, 3.5, pink, 6.5);
  tower(1.5, 14, 8.5, 3.5, pink, 6.5);
  tower(1.2, 17, -4.5, -3, blue, 6);
  tower(1.2, 17, 4.5, -3, blue, 6);
  tower(1.0, 11, -12, 1, blue, 4.5);
  tower(1.0, 11, 12, 1, blue, 4.5);
  g.position.set(cx, base, cz);
  g.rotation.y = -0.25;
  g.scale.setScalar(0.85);
  garden.add(g);
  const hill = new T.Mesh(new T.SphereGeometry(1, 24, 12), lam(0x93ba79));
  hill.scale.set(34, 10, 20); add(hill, cx, GROUND - 4, cz + 2);
}
scatter(leafGeo, leafMat, leafList);
scatter(roseGeo, roseMat, roseList);

// 鳥のとまる所（35_birds.js で使う）
const PERCHES = {
  cushion:new V3(-0.86, CUSHION_TOP + 0.03, 0.9),   // しろ。角の上だと少し落ちて見えたので内へ寄せた（N の指摘、2026-12-20）
  archL:archPerch[0], archR:archPerch[1],
  hedge:hedgePerch,
  plaza:new V3(2.55, GROUND + 0.02, -1.6),
  path:new V3(-1.15, GROUND + 0.02, 5.2),
};
