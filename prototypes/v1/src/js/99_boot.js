// ---- 起動 ----
load();
fitCamera();
UI.refresh();
addEventListener('resize', fitCamera);
// 閉じる・隠れるときに残す（測っている途中の時間も）
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', ()=>{ if (document.hidden) save(); });

function frame(now){
  requestAnimationFrame(frame);
  stepAnim(now);
  if (VIEW.spin){
    const s = VIEW.spin, t = (now - s.t0)/s.dur;
    VIEW.q.copy(s.from).multiply(QO.setFromAxisAngle(AY, -Math.PI*2*easeInOut(t)));
    if (t >= 1){ VIEW.q.copy(s.from); VIEW.spin = null; }
    placeCamera();
  }
  UI.tick(now);
  if (dirty){ renderer.render(scene, camera); dirty = false; }
}
requestAnimationFrame(frame);

if (DEBUG) window.RS = {
  ST, VIEW, camera, cubies, stickers, isSolved, faceColors, viewFrame, keyMove, toScreen, mv, inv, push, flush, scramble, undo, rewind,
  recordUserMove, busy, placeCamera, orbit, targetQuarter, get anim(){ return anim; }, get live(){ return live; },
};
}
