// ---- 音 ----
// 回すたびの「カチッ」、そろったときの分散和音、小鳥の声、BGM（42_bgm.js）。Web Audio で作る（音の素材は使っていない）
// 経路（gamedev-notes/audio/web-audio-bgm-design.md §3）：
//   効果音 → sfx ─┐
//   BGM の音 → bgm ┴→ master → コンプレッサー → 持ち上げ(1.15) → スピーカー
//   BGM の音 →（送り）→ 300Hz より下を切る → 残響 → bgm
// AudioContext は触ったとき（wake）に作る。音 OFF・ページが隠れたときは BGM を止める
const SND = (()=>{
  let ctx = null, noise = null, lastClick = 0, A = null;
  function wake(){
    if (!ctx){
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      const n = Math.floor(ctx.sampleRate*0.045);
      noise = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random()*2 - 1)*Math.pow(1 - i/n, 7);
      A = graph(ctx);
    }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume();
    if (ST.sound && !BGM.onAir) BGM.start(0.25);
  }
  // 経路を c に組む（確かめ用の書き出しでは OfflineAudioContext に組む）
  function graph(c){
    const g = {ctx:c, master:c.createGain(), sfx:c.createGain(), bgm:c.createGain(), revIn:c.createBiquadFilter()};
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -6; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.25;
    const makeup = c.createGain(); makeup.gain.value = 1.15;   // 抑えを弱めた分の持ち上げを戻す（設計指針 §3）
    g.master.connect(comp); comp.connect(makeup); makeup.connect(c.destination);
    g.sfx.connect(g.master);
    g.bgm.gain.value = 0; g.bgm.connect(g.master);
    const conv = c.createConvolver(); conv.buffer = roomImpulse(c, 2.8, 2.6);
    const wet = c.createGain(); wet.gain.value = 0.22;
    g.revIn.type = 'highpass'; g.revIn.frequency.value = 300; g.revIn.Q.value = 0.7;
    g.revIn.connect(conv); conv.connect(wet); wet.connect(g.bgm);
    return g;
  }
  // 部屋らしい残響（音綴り）：雑音を、時間とともに閉じていく低域通過に通す。頭に 20ms の間。左右は別の雑音
  function roomImpulse(c, seconds, decay){
    const rate = c.sampleRate, pre = Math.floor(rate*0.02), len = Math.floor(rate*seconds);
    const buf = c.createBuffer(2, len + pre, rate);
    for (let ch = 0; ch < 2; ch++){
      const d = buf.getChannelData(ch);
      let lp = 0, eNew = 0, eRef = 0;
      for (let i = 0; i < len; i++){
        const env = Math.pow(1 - i/len, decay), n = Math.random()*2 - 1;
        const fc = 600 + 8400*Math.exp(-i/rate*1.6), a = Math.exp(-2*Math.PI*fc/rate);
        lp = (1 - a)*n + a*lp;
        const v = lp*env; d[pre + i] = v; eNew += v*v; eRef += (n*env)*(n*env);
      }
      const k = Math.sqrt(eRef/eNew);
      for (let i = pre; i < pre + len; i++) d[i] *= k;
    }
    return buf;
  }
  // 音 OFF：BGM を 40ms で消して止める。ON：wake が BGM を頭から始める
  function apply(){
    if (ST.sound) wake(); else if (ctx) BGM.stop();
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
    src.connect(bp); bp.connect(g); g.connect(A.sfx);
    const o = ctx.createOscillator(), og = ctx.createGain();   // 低い胴鳴り
    o.type = 'triangle';
    o.frequency.setValueAtTime(380, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.045);
    og.gain.setValueAtTime(0.16*vol, t);
    og.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o.connect(og); og.connect(A.sfx);
    src.start(t); o.start(t); o.stop(t + 0.07);
    src.onended = ()=>{ src.disconnect(); bp.disconnect(); g.disconnect(); };
    o.onended = ()=>{ o.disconnect(); og.disconnect(); };
  }
  // そろったとき：オルゴールのような分散和音。
  // BGM が鳴っていれば、その小節の和音の音で、BGM の16分の拍に合わせて鳴らし、BGM を少し下げる（ぶつからないように）
  function chime(){
    if (!ok()) return;
    let notes = [84, 88, 91, 96, 91, 100], at = [0, 0.1, 0.2, 0.3, 0.48, 0.58], t0 = ctx.currentTime + 0.05;   // BGM なし：ハ長調
    const c = BGM.onAir && BGM.chordAt(t0);
    if (c){
      const h = c.h;
      notes = [h[0] + 24, h[1] + 24, h[2] + 24, h[3] + 24, h[2] + 24, h[1] + 36];
      at = [0, 1, 2, 3, 5, 6].map(k=>k*c.step);
      t0 = c.next;
      BGM.duck(t0, 2.6);
    }
    notes.forEach((m, i)=>{
      const f = 440*Math.pow(2, (m - 69)/12), t = t0 + at[i], g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      g.connect(A.sfx);
      const os = [];
      for (const [r, a] of [[1, 1], [3.01, 0.18], [5.4, 0.05]]){   // 金属の櫛の倍音
        const o = ctx.createOscillator(), og = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f*r; og.gain.value = a;
        o.connect(og); og.connect(g); o.start(t); o.stop(t + 1.65); os.push([o, og]);
      }
      os[0][0].onended = ()=>{ for (const [o, og] of os){ o.disconnect(); og.disconnect(); } g.disconnect(); };
    });
  }
  // 小鳥のひと声（羽休めの chirp を写して、高さを鳥ごとに変えられるようにした）
  function chirp(pitch = 1){
    if (!ok()) return;
    const t = ctx.currentTime + 0.005, f = 3100*pitch;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.012); g.gain.setTargetAtTime(0, t + 0.05, 0.02);
    g.gain.setValueAtTime(0, t + 0.11); g.gain.linearRampToValueAtTime(0.05, t + 0.122); g.gain.setTargetAtTime(0, t + 0.16, 0.025);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f*1.22, t + 0.07);
    o.frequency.setValueAtTime(f*1.1, t + 0.11); o.frequency.exponentialRampToValueAtTime(f*1.4, t + 0.19);
    o.connect(g); g.connect(A.sfx); o.start(t); o.stop(t + 0.4);
    o.onended = ()=>{ o.disconnect(); g.disconnect(); };
  }
  // ページが隠れたら止め、戻ったら続きから（AudioContext ごと止めるので、時計も止まる）
  document.addEventListener('visibilitychange', ()=>{
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (ST.sound) ctx.resume();
  });
  return {wake, apply, click, chime, chirp, graph, get ctx(){ return ctx; }, get A(){ return A; }};
})();
