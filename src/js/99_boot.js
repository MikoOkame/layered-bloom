// ---- 起動 ----
load();
GUIDE.boot();
fitCamera();
UI.refresh();
addEventListener('resize', fitCamera);
// 閉じる・隠れるときに残す（測っている途中の時間も）
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', ()=>{ if (document.hidden) save(); });
let birdsReady = false;
BIRDS.load().then(()=>{ birdsReady = true; }).catch(e=>console.error(e));

let lastT = 0;
const QSPIN = new T.Quaternion();
function frame(now){
  requestAnimationFrame(frame);
  const dt = lastT ? Math.min(0.05, (now - lastT)/1000) : 0;
  lastT = now;
  const t = now/1000;
  stepAnim(now);
  // そろったとき：キューブがくるりと一回り
  if (VIEW.spin){
    const s = VIEW.spin, k = (now - s.t0)/s.dur;
    QSPIN.setFromAxisAngle(WY, Math.PI*2*easeInOut(k));
    cubeRoot.quaternion.copy(s.from).premultiply(QSPIN);
    if (k >= 1){ cubeRoot.quaternion.copy(s.from); VIEW.spin = null; }
  }
  cubeRoot.position.y = 0.07*Math.sin(t*1.3);   // ふわりと浮かぶ
  PETALS.tick(dt, t);
  GUIDE.tick(now, t);
  if (birdsReady) BIRDS.tick(dt);
  UI.tick(now);
  renderer.render(scene, camera);
  dirty = false;
}
requestAnimationFrame(frame);

if (DEBUG) window.RS = {
  ST, VIEW, camera, cubies, stickers, cubeRoot, isSolved, faceColors, viewFrame, keyMove, toScreen, mv, inv, push, flush, scramble, undo, rewind,
  recordUserMove, busy, placeCamera, targetQuarter, spinCube, BIRDS, PETALS, PERCHES, renderer, scene, SND, BGM, GUIDE, LC, SOLVER, TRACK, fitCamera,
  get anim(){ return anim; }, get live(){ return live; }, get birdsReady(){ return birdsReady; },
};
}
