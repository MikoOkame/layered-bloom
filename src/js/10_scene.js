// ---- 描画の土台 ----
const canvas = $('gl');
const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene();
const HORIZON = 0xf3e6e1;
scene.background = new T.Color(HORIZON);
scene.fog = new T.Fog(HORIZON, 38, 150);
const camera = new T.PerspectiveCamera(30, 1, 0.5, 400);

// 空：頂は水色、地平は薄い桃色。頂点の色で塗る（半透明は使わない）
const SKY_TOP = new T.Color(0x9ec8ec), SKY_MID = new T.Color(0xcfe2f1), SKY_LOW = new T.Color(0xf6e3de);
function skyDome(r){
  const g = new T.SphereGeometry(r, 40, 20), p = g.attributes.position, col = [];
  const c = new T.Color();
  for (let i = 0; i < p.count; i++){
    const h = p.getY(i)/r;
    if (h < 0) c.copy(SKY_LOW);
    else if (h < 0.18) c.copy(SKY_LOW).lerp(SKY_MID, smooth(h/0.18));
    else c.copy(SKY_MID).lerp(SKY_TOP, smooth((h - 0.18)/0.6));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return new T.Mesh(g, new T.MeshBasicMaterial({vertexColors:true, side:T.BackSide, fog:false, depthWrite:false}));
}
const sky = skyDome(300);
sky.renderOrder = -10;
scene.add(sky);

// 映り込み（真珠と金に映る庭の光）：空・芝・日差しを PMREM でぼかす
function makeEnv(){
  const s = new T.Scene();
  s.add(skyDome(40));
  const ground = new T.Mesh(new T.CircleGeometry(39, 32), new T.MeshBasicMaterial({color:0xc9b99a}));   // 金が芝の緑を映してくすまないよう、映り込みの地面は暖かい色にする
  ground.rotation.x = -HALF_PI; ground.position.y = -6; s.add(ground);
  const sunDisc = new T.Mesh(new T.SphereGeometry(3.2, 16, 8), new T.MeshBasicMaterial({color:new T.Color(9, 8.2, 7)}));
  sunDisc.position.set(-14, 24, 18); s.add(sunDisc);
  const soft = new T.Mesh(new T.PlaneGeometry(30, 10), new T.MeshBasicMaterial({color:new T.Color(1.6, 1.55, 1.5), side:T.DoubleSide}));
  soft.position.set(10, 8, 26); soft.lookAt(0, 0, 0); s.add(soft);
  const pm = new T.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.035).texture;
  pm.dispose();
  return tex;
}
scene.environment = makeEnv();

// 日差し（左上の手前から）と空の明るさ
const sun = new T.DirectionalLight(0xfff1de, 2.5);   // three.js 0.160 の明かりは π で割られるので、強めに置く
sun.position.set(-7, 14, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, {left:-9, right:9, top:9, bottom:-9, near:1, far:40});
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(new T.HemisphereLight(0xfff6ee, 0xc6d4ae, 1.45));

// ---- キューブの形 ----
// 角の丸い箱：k 区間で丸める（等間隔の格子を、角の帯に k 区間・平らな所に 1 区間となるよう並べ直して丸める）
function roundedBox(size, r, k){
  const seg = 2*k + 1, h = size/2, inner = h - r;
  const g = new T.BoxGeometry(1, 1, 1, seg, seg, seg);
  const p = g.attributes.position, n = g.attributes.normal;
  const remap = x=>{ const j = Math.round((x + 0.5)*seg); return j <= k ? -h + r*(j/k) : h - r*((seg - j)/k); };
  const v = new V3(), c = new V3(), d = new V3();
  for (let i = 0; i < p.count; i++){
    v.set(remap(p.getX(i)), remap(p.getY(i)), remap(p.getZ(i)));
    c.set(clamp(v.x, -inner, inner), clamp(v.y, -inner, inner), clamp(v.z, -inner, inner));
    d.subVectors(v, c).normalize();
    v.copy(c).addScaledVector(d, r);
    p.setXYZ(i, v.x, v.y, v.z);
    n.setXYZ(i, d.x, d.y, d.z);
  }
  g.computeBoundingSphere();
  return g;
}
function roundedSquarePath(target, w, r, reverse){
  const h = w/2;
  if (!reverse){
    target.moveTo(-h + r, -h);
    target.lineTo(h - r, -h);  target.quadraticCurveTo(h, -h, h, -h + r);
    target.lineTo(h, h - r);   target.quadraticCurveTo(h, h, h - r, h);
    target.lineTo(-h + r, h);  target.quadraticCurveTo(-h, h, -h, h - r);
    target.lineTo(-h, -h + r); target.quadraticCurveTo(-h, -h, -h + r, -h);
  } else {
    // 穴は逆回りに書く
    target.moveTo(-h + r, -h);
    target.quadraticCurveTo(-h, -h, -h, -h + r); target.lineTo(-h, h - r);
    target.quadraticCurveTo(-h, h, -h + r, h);   target.lineTo(h - r, h);
    target.quadraticCurveTo(h, h, h, h - r);     target.lineTo(h, -h + r);
    target.quadraticCurveTo(h, -h, h - r, -h);   target.lineTo(-h + r, -h);
  }
  return target;
}
// 五弁の花（真ん中の駒の飾り）
function flowerShape(R){
  const s = new T.Shape();
  const N = 5, steps = 60;
  for (let i = 0; i <= steps; i++){
    const a = i/steps*Math.PI*2 + Math.PI/2;
    const r = R*(0.55 + 0.45*Math.pow(Math.abs(Math.cos(a*N/2 - Math.PI*N/4)), 0.8));
    const x = Math.cos(a)*r, y = Math.sin(a)*r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  const hole = new T.Path();
  hole.absarc(0, 0, R*0.2, 0, Math.PI*2, true);
  s.holes.push(hole);
  return s;
}

const CUBIE = 0.97;
// 姫らしい六色。向かい合う面は似た色どうし（薔薇と杏、若草と勿忘草、山吹と藤）にして、一つの駒に並ばないようにした
const COLORS = {U:0xf0bb1e, D:0x7f55cf, F:0x52ad3b, B:0x2f8fdc, R:0xd8306b, L:0xf2813a};
const FACE_NAMES = {U:'山吹', D:'藤', F:'若草', B:'勿忘草', R:'薔薇', L:'杏'};
const bodyMat = new T.MeshPhysicalMaterial({color:0xf6efe8, roughness:0.34, metalness:0, clearcoat:0.6, clearcoatRoughness:0.25,
  iridescence:0.45, iridescenceIOR:1.35, iridescenceThicknessRange:[220, 480]});
const goldMat = new T.MeshStandardMaterial({color:0xf3cf80, metalness:1, roughness:0.2});
const faceMat = {};
for (const f in COLORS) faceMat[f] = new T.MeshPhysicalMaterial({color:COLORS[f], roughness:0.4, metalness:0, clearcoat:0.7, clearcoatRoughness:0.15, envMapIntensity:0.35});
const bodyGeo = roundedBox(CUBIE, 0.09, 3);
const frameGeo = (()=>{ const s = roundedSquarePath(new T.Shape(), 0.86, 0.14); s.holes.push(roundedSquarePath(new T.Path(), 0.75, 0.1, true));
  return new T.ExtrudeGeometry(s, {depth:0.012, bevelEnabled:true, bevelThickness:0.008, bevelSize:0.006, bevelSegments:2, curveSegments:6}); })();
const tileGeo = new T.ExtrudeGeometry(roundedSquarePath(new T.Shape(), 0.75, 0.1),
  {depth:0.006, bevelEnabled:true, bevelThickness:0.006, bevelSize:0.004, bevelSegments:2, curveSegments:6});
const emblemGeo = new T.ExtrudeGeometry(flowerShape(0.17), {depth:0.008, bevelEnabled:true, bevelThickness:0.006, bevelSize:0.006, bevelSegments:2, curveSegments:4});

const cubeRoot = new T.Group();
scene.add(cubeRoot);
const pivot = new T.Group();   // 回す層をいったん載せる台
cubeRoot.add(pivot);
const cubies = [], stickers = [];
const SIDES = [['R', 0, 1], ['L', 0, -1], ['U', 1, 1], ['D', 1, -1], ['F', 2, 1], ['B', 2, -1]];
const ZV = new V3(0, 0, 1);
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++){
  if (!x && !y && !z) continue;
  const c = new T.Group();
  c.position.set(x, y, z);
  const body = new T.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  c.add(body);
  const pos = [x, y, z], center = Math.abs(x) + Math.abs(y) + Math.abs(z) === 1;
  for (const [f, ax, s] of SIDES){
    if (pos[ax] !== s) continue;
    const nv = new V3(); nv.setComponent(ax, s);
    const q = new T.Quaternion().setFromUnitVectors(ZV, nv);
    const frame = new T.Mesh(frameGeo, goldMat);
    frame.position.copy(nv).multiplyScalar(CUBIE/2 - 0.002); frame.quaternion.copy(q);
    c.add(frame);
    const st = new T.Mesh(tileGeo, faceMat[f]);
    st.position.copy(nv).multiplyScalar(CUBIE/2 + 0.004); st.quaternion.copy(q);
    st.userData.face = f;
    c.add(st);
    stickers.push(st);
    if (center){
      const em = new T.Mesh(emblemGeo, goldMat);
      em.position.copy(nv).multiplyScalar(CUBIE/2 + 0.016); em.quaternion.copy(q);
      c.add(em);
    }
  }
  cubeRoot.add(c);
  cubies.push(c);
}

// ---- 見る向き・キューブの向き ----
// カメラは庭に置いたまま動かさない。キューブの外をなぞると、キューブそのものが回る。
const VIEW = {dist:17, pitch:0.12, spin:null, target:new V3(0, -0.5, 0)};
const CUBE_Q0 = new T.Quaternion().setFromEuler(new T.Euler(0.36, -0.62, 0, 'XYZ'));   // 最初の向き（手前・右・上の三面が見える）
cubeRoot.quaternion.copy(CUBE_Q0);
function placeCamera(){
  const t = VIEW.target;
  camera.position.set(t.x, t.y + VIEW.dist*Math.sin(VIEW.pitch), t.z + VIEW.dist*Math.cos(VIEW.pitch));
  camera.lookAt(t);
  camera.updateMatrixWorld();
  dirty = true;
}
function fitCamera(){
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w/h;
  // キューブ（回しても収まる幅）と下のクッションが、上の時間と下のボタン・しろの札の間に入るよう画角を決める。カメラの位置は動かさない
  // 札は、縦の画面では下の帯の上（BOTTOM を広げる）、横の画面では左（LEFT）
  const g = GUIDE.layout();
  const TOP = 112, BOTTOM = Math.max(92, g.bottom), LEFT = g.left, HALF_W = 2.5, HALF_H = 3.15;
  const H = Math.max(140, h - TOP - BOTTOM), W = Math.max(140, w - 32 - LEFT);
  const tanV = HALF_H/VIEW.dist*h/H, tanW = HALF_W/VIEW.dist*w/(W*camera.aspect);
  camera.fov = T.MathUtils.radToDeg(2*Math.atan(Math.max(tanV, tanW)));
  camera.setViewOffset(w, h, -LEFT/2, -(TOP - BOTTOM)/2, w, h);
  camera.updateProjectionMatrix();
  placeCamera();
}
// 世界の向き v に一番近いキューブの軸（{ax, s}）。キューブの中の向きで渡す
function nearestAxis(v, skip){
  let best = null;
  for (let ax = 0; ax < 3; ax++){
    if (ax === skip) continue;
    const c = v.getComponent(ax);
    if (!best || Math.abs(c) > Math.abs(best.c)) best = {ax, c};
  }
  return {ax:best.ax, s:best.c >= 0 ? 1 : -1};
}
const axisVec = n=>{ const v = new V3(); v.setComponent(n.ax, n.s); return v; };
const QI = new T.Quaternion();
const toCube = v=>v.applyQuaternion(QI.copy(cubeRoot.quaternion).invert());   // 世界の向き → キューブの中の向き
// いま手前・上・右にあるキューブの面
function viewFrame(){
  const F = nearestAxis(toCube(camera.position.clone().sub(cubeRoot.position)));
  const up = toCube(new V3().setFromMatrixColumn(camera.matrixWorld, 1));
  const U = nearestAxis(up, F.ax);
  const R = nearestAxis(new V3().crossVectors(axisVec(U), axisVec(F)));
  return {F, U, R};
}
function toScreen(v){
  const q = v.clone().project(camera), r = canvas.getBoundingClientRect();
  return {x:r.left + (q.x + 1)/2*r.width, y:r.top + (1 - q.y)/2*r.height};
}
// キューブを回す（なぞった量だけ、画面の縦横の軸のまわりに）
const QA = new T.Quaternion(), QB = new T.Quaternion(), WY = new V3(0, 1, 0);
function spinCube(dx, dy){
  const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0);
  QA.setFromAxisAngle(WY, dx*0.009);
  QB.setFromAxisAngle(right, dy*0.009);
  cubeRoot.quaternion.premultiply(QB).premultiply(QA).normalize();
  dirty = true;
}
