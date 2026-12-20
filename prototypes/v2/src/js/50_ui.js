// ---- 画面の文字とボタン ----
const UI = (()=>{
  const top = $('top'), done = $('done'), time = $('time'), moves = $('moves');
  const bScr = $('bScr'), bUndo = $('bUndo'), bRew = $('bRew'), bSnd = $('bSnd');
  let shownMs = -1;
  function refresh(){
    const now = performance.now();
    const on = ST.timer !== 'idle';
    top.classList.toggle('off', !on);
    done.classList.toggle('hide', ST.timer !== 'done');
    top.classList.toggle('paused', ST.timer === 'ready' && ST.baseMs > 0);
    if (on){
      const ms = ST.timer === 'done' ? ST.doneMs : elapsed(now);
      time.textContent = fmtTime(ms); shownMs = ms;
      moves.textContent = (ST.timer === 'done' ? ST.doneMoves : userMoves()) + '手';
    }
    // Undo：遊ぶ人の手を一手戻す。戻せる手がないところでは、Scramble・Reset を押す前の形に戻す
    bUndo.disabled = ST.hist.length <= ST.userFrom && !canRestore();
    bRew.disabled = !ST.hist.length;
    bSnd.querySelector('.v').textContent = ST.sound ? 'ON' : 'OFF';
  }
  function tick(now){
    if (ST.timer !== 'running') return;
    const ms = elapsed(now);
    if (Math.floor(ms/10) !== Math.floor(shownMs/10)){ time.textContent = fmtTime(ms); shownMs = ms; }
  }
  bScr.addEventListener('click', ()=>{ SND.wake(); VIEW.spin = null; scramble(); });
  bUndo.addEventListener('click', ()=>{ SND.wake(); undo(); });
  bRew.addEventListener('click', ()=>{ SND.wake(); rewind(); });
  bSnd.addEventListener('click', ()=>{ ST.sound = !ST.sound; SND.apply(); refresh(); save(); });
  if (/Mac|iPhone|iPad/.test(navigator.platform || '')) $('kUndo').textContent = '⌘Z';
  return {refresh, tick};
})();
