// ---- 音 ----
// 回すたびの「カチッ」と、そろったときの二音。Web Audio で作る（音の素材は使っていない）
const SND = (()=>{
  let ctx = null, noise = null, lastClick = 0;
  function wake(){
    if (!ctx){
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const n = Math.floor(ctx.sampleRate*0.045);
      noise = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random()*2 - 1)*Math.pow(1 - i/n, 7);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }
  const ok = ()=>ST.sound && ctx && ctx.state === 'running';
  function click(vol = 1){
    if (!ok()) return;
    const t = ctx.currentTime;
    if (t - lastClick < 0.03) return;   // 速く続くときは間引く
    lastClick = t;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 0.85 + Math.random()*0.3;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 2300 + Math.random()*800; bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = 0.5*vol;
    src.connect(bp); bp.connect(g); g.connect(ctx.destination);
    const o = ctx.createOscillator(), og = ctx.createGain();   // 低い胴鳴り
    o.type = 'triangle';
    o.frequency.setValueAtTime(380, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.045);
    og.gain.setValueAtTime(0.16*vol, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o.connect(og); og.connect(ctx.destination);
    src.start(t); o.start(t); o.stop(t + 0.07);
    src.onended = ()=>{ src.disconnect(); bp.disconnect(); g.disconnect(); };
    o.onended = ()=>{ o.disconnect(); og.disconnect(); };
  }
  function chime(){
    if (!ok()) return;
    const t0 = ctx.currentTime + 0.05;
    [[1046.5, 0], [1568, 0.11]].forEach(([f, dt])=>{
      const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + dt;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 1.45);
      o.onended = ()=>{ o.disconnect(); g.disconnect(); };
    });
  }
  return {wake, click, chime};
})();
