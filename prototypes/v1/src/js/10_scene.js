// ---- 描画の土台 ----
const canvas = $('gl');
const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.NoToneMapping;
const scene = new T.Scene();
scene.background = new T.Color(0xdcd6cb);
const camera = new T.PerspectiveCamera(30, 1, 0.5, 200);

// 映り込み用の部屋（明かりの板を置いた箱）。PMREM でぼかして環境の光にする
function makeEnv(){
  const s = new T.Scene();
  s.add(new T.Mesh(new T.BoxGeometry(14, 14, 14), new T.MeshBasicMaterial({color:0x9d968b, side:T.BackSide})));
  const lamp = (w, h, pos, k)=>{
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color:new T.Color(k, k, k), side:T.DoubleSide}));
    m.position.set(pos[0], pos[1], pos[2]); m.lookAt(0, 0, 0); s.add(m);
  };
  lamp(8, 5, [0.5, 6.9, 1.5], 4.2);    // 天井の明かり
  lamp(4, 6, [-6.9, 1.5, 2.5], 2.0);   // 左の窓
  lamp(5, 3, [6.9, 2.5, -2], 1.3);     // 右奥
  lamp(6, 2, [1, -1.5, 6.9], 0.9);     // 手前の低い返り
  lamp(8, 8, [0, -6.9, 0], 0.8);       // 床の照り返し（下から覗いたときの面）
  const pm = new T.PMREMGenerator(renderer);
  const tex = pm.fromScene(s, 0.03).texture;
  pm.dispose();
  return tex;
}
scene.environment = makeEnv();
const sun = new T.DirectionalLight(0xffffff, 0.55);
sun.position.set(2.5, 6, 3.5);
scene.add(sun);
scene.add(new T.HemisphereLight(0xffffff, 0x9a9184, 0.55));   // どの向きから見ても色の見分けがつくように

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
function roundedSquare(w, r){
  const s = new T.Shape(), h = w/2;
  s.moveTo(-h + r, -h);
  s.lineTo(h - r, -h);  s.quadraticCurveTo(h, -h, h, -h + r);
  s.lineTo(h, h - r);   s.quadraticCurveTo(h, h, h - r, h);
  s.lineTo(-h + r, h);  s.quadraticCurveTo(-h, h, -h, h - r);
  s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h);
  return s;
}

const CUBIE = 0.97;   // ひとつの駒の大きさ（間隔は 1）
const COLORS = {U:0xf3f1ea, D:0xf7cf12, F:0x11a258, B:0x1658cc, R:0xcc1d2c, L:0xf6711a};
const bodyMat = new T.MeshStandardMaterial({color:0x111111, roughness:0.38, metalness:0});
const faceMat = {};
for (const f in COLORS) faceMat[f] = new T.MeshStandardMaterial({color:COLORS[f], roughness:0.28, metalness:0});
const bodyGeo = roundedBox(CUBIE, 0.085, 3);
const stickerGeo = new T.ExtrudeGeometry(roundedSquare(0.80, 0.11),
  {depth:0.01, bevelEnabled:true, bevelThickness:0.008, bevelSize:0.012, bevelSegments:2, curveSegments:5});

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
  c.add(new T.Mesh(bodyGeo, bodyMat));
  const pos = [x, y, z];
  for (const [f, ax, s] of SIDES){
    if (pos[ax] !== s) continue;
    const st = new T.Mesh(stickerGeo, faceMat[f]);
    const nv = new V3(); nv.setComponent(ax, s);
    st.position.copy(nv).multiplyScalar(CUBIE/2 + 0.004);
    st.quaternion.setFromUnitVectors(ZV, nv);
    st.userData.face = f;
    c.add(st);
    stickers.push(st);
  }
  cubeRoot.add(c);
  cubies.push(c);
}

// ---- 床の影 ----
// ImageData に直接書く。色は一色に固定してアルファだけ変える（iPhone の虹色の点々よけ）
function shadowTexture(){
  const N = 64, im = new ImageData(N, N), d = im.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){
    const r = Math.hypot(x + .5 - N/2, y + .5 - N/2)/(N/2), i = (y*N + x)*4;
    d[i] = 0x3a; d[i + 1] = 0x32; d[i + 2] = 0x2a;
    d[i + 3] = Math.round(255*Math.pow(clamp(1 - r, 0, 1), 1.8));
  }
  const t = new T.Texture(im);
  t.premultiplyAlpha = false;
  t.colorSpace = T.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
const SHADOW_A = 0.42;
const shadow = new T.Mesh(new T.PlaneGeometry(7, 7),
  new T.MeshBasicMaterial({map:shadowTexture(), transparent:true, depthWrite:false, opacity:SHADOW_A}));
shadow.rotation.x = -HALF_PI;
shadow.position.y = -2.55;
scene.add(shadow);

// ---- 見る向き ----
// カメラがキューブのまわりを回る。向きは四元数で持ち、上下も左右も止めずに回し続けられる（真上・真下を越えて一回りできる）
const VIEW = {q:new T.Quaternion().setFromEuler(new T.Euler(-0.5, 0.62, 0, 'YXZ')), dist:30, spin:null};
function placeCamera(){
  camera.position.set(0, 0, VIEW.dist).applyQuaternion(VIEW.q);
  camera.quaternion.copy(VIEW.q);
  camera.updateMatrixWorld();
  // 床より下から見るときは影を消す
  const k = clamp((Math.asin(clamp(camera.position.y/VIEW.dist, -1, 1)) + 0.05)/0.3, 0, 1);
  shadow.material.opacity = SHADOW_A*k;
  shadow.visible = k > 0.001;
  dirty = true;
}
// 画面の縦横の軸のまわりにカメラを回す
const QO = new T.Quaternion(), AY = new V3(0, 1, 0), AX = new V3(1, 0, 0);
function orbit(dx, dy){
  VIEW.q.multiply(QO.setFromAxisAngle(AY, -dx)).multiply(QO.setFromAxisAngle(AX, -dy)).normalize();
  placeCamera();
}
function fitCamera(){
  const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w/h;
  // 上の時間（そろった・時間・手数）と下のボタンの間に収める
  const TOP = 112, BOTTOM = 78;
  const H = Math.max(140, h - TOP - BOTTOM), W = Math.max(140, w - 32);
  const tv = Math.tan(T.MathUtils.degToRad(camera.fov/2));
  const tV = tv*H/h, tH = tv*camera.aspect*W/w;
  // 幅で決まる縦長の画面では大きめに、高さで決まる横長の画面では少し控える
  VIEW.dist = 2.5/((tH < tV ? 0.9 : 0.8)*Math.min(tV, tH));
  camera.setViewOffset(w, h, 0, -(TOP - BOTTOM)/2, w, h);   // 真ん中を少し下へ
  camera.updateProjectionMatrix();
  placeCamera();
}
// 画面の向きに一番近いキューブの軸（{ax, s}）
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
// いま手前・上・右にあるキューブの面
function viewFrame(){
  const F = nearestAxis(camera.position);
  const up = new V3().setFromMatrixColumn(camera.matrixWorld, 1);
  const U = nearestAxis(up, F.ax);
  const R = nearestAxis(new V3().crossVectors(axisVec(U), axisVec(F)));
  return {F, U, R};
}
function toScreen(v){
  const q = v.clone().project(camera), r = canvas.getBoundingClientRect();
  return {x:r.left + (q.x + 1)/2*r.width, y:r.top + (1 - q.y)/2*r.height};
}
