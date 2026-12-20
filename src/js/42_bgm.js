// ---- BGM「庭のワルツ」（N の注文「庭園と小鳥とお姫様っぽい BGM」、2026-12-20） ----
// 3/4 拍子、♩=112、ヘ長調、40小節＋余韻1小節（約66秒）で繰り返す。
//   前奏（1-4）ハープの分散和音と小鳥 → A（5-12）オルゴールの旋律、ワルツの伴奏 → A'（13-20）
//   → B（21-28）笛の旋律、ハープが流れる。ニ短調へ寄り、26小節で変ロ短調を借りる → A''（29-36）オルゴール＋笛の下の旋律
//   → 終わり（37-40）ハープをかき鳴らして閉じる。小鳥は句の切れ目に鳴く。
// 乱数は使わない。拍・長さ・強さはすべて下に書いた値（伴奏は「型」に書いた値に、小節ごとの強弱を足す）。拍は16分の格子に乗っている。
// 楽器と経路は gamedev-notes/audio/bgm_sound_upgrade.md の採用版（音綴り）に、笛と小鳥を足したもの。
// 先読み予約（25ms ごとに 0.2 秒先まで）。鳴り終えたノードは切る（web-audio-bgm-design.md §1・§2）
const BGM = (()=>{
  const BPM = 112, SPB = 60/BPM, BEATS = 3, LOOP_BARS = 41, BAR_SEC = BEATS*SPB, LOOP = LOOP_BARS*BAR_SEC;
  const LEVEL = 0.62;   // BGM 全体の大きさ（効果音に対して）
  const LV = {mbox:0.62, harp:0.8, pad:0.6, bass:0.9, flute:0.85, bird:0.7};   // 楽器ごとの大きさ

  // 音名 → MIDI（C4 = 60）
  const PC = {C:0, D:2, E:4, F:5, G:7, A:9, B:11};
  function nm(s){
    const m = /^([A-G])(b|#)?(\d)$/.exec(s);
    if (!m) throw new Error('音名が読めない：' + s);
    return 12*(+m[3] + 1) + PC[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0);
  }
  const list = s=>s.split(' ').map(nm);

  // ---- 譜面 ----
  // 和音：b＝ベース、h＝ハープの4音（低い順）、p＝パッドの3音
  const CHORD = {
    'F':    {b:'F2',  h:'C4 F4 A4 C5',    p:'A3 C4 F4'},
    'Bb/F': {b:'F2',  h:'D4 F4 Bb4 D5',   p:'Bb3 D4 F4'},
    'C/E':  {b:'E2',  h:'C4 E4 G4 C5',    p:'G3 C4 E4'},
    'Dm':   {b:'D2',  h:'D4 F4 A4 D5',    p:'A3 D4 F4'},
    'Am':   {b:'A2',  h:'C4 E4 A4 C5',    p:'A3 C4 E4'},
    'Bb':   {b:'Bb2', h:'D4 F4 Bb4 D5',   p:'Bb3 D4 F4'},
    'F/A':  {b:'A2',  h:'C4 F4 A4 C5',    p:'A3 C4 F4'},
    'Gm7':  {b:'G2',  h:'D4 F4 Bb4 D5',   p:'Bb3 D4 F4'},
    'C7':   {b:'C3',  h:'C4 E4 Bb4 C5',   p:'G3 Bb3 E4'},
    'A7':   {b:'A2',  h:'C#4 E4 G4 A4',   p:'G3 C#4 E4'},
    'F7':   {b:'F2',  h:'C4 F4 A4 Eb5',   p:'A3 C4 Eb4'},
    'Bbm':  {b:'Bb2', h:'Db4 F4 Bb4 Db5', p:'Bb3 Db4 F4'},
    'F/C':  {b:'C3',  h:'C4 F4 A4 C5',    p:'A3 C4 F4'},
  };
  for (const k in CHORD){ const c = CHORD[k]; c.b = nm(c.b); c.h = list(c.h); c.p = list(c.p); }

  // 伴奏の型（拍は小節の頭から）。bass・pad：[拍, 長さ, 強さ]　harp：[拍, ハープの何音目, 長さ, 強さ]
  const TEX = {
    // 流れる分散和音（前奏・B）
    flow:  {bass:[[0, 2, 72]], pad:[[0, 3, 46]],
            harp:[[0, 0, .5, 58], [.5, 1, .5, 44], [1, 2, .5, 50], [1.5, 3, .5, 48], [2, 2, .5, 52], [2.5, 1, .5, 42]]},
    // ワルツの「ズン・チャッ・チャッ」（A）
    waltz: {bass:[[0, 1, 80]], pad:[[0, 3, 40]],
            harp:[[1, 1, 1, 50], [1, 2, 1, 46], [2, 1, 1, 42], [2, 2, 1, 38]]},
    // 下から上へかき鳴らす（終わり）
    roll:  {bass:[[0, 3, 70]], pad:[[0, 3, 44]],
            harp:[[0, 0, 2.75, 58], [.25, 1, 2.5, 54], [.5, 2, 2.25, 52], [.75, 3, 2, 56]]},
    last:  {bass:[[0, 3, 62]], pad:[[0, 3, 38]],
            harp:[[0, 0, 3, 50], [.25, 1, 2.75, 46], [.5, 2, 2.5, 44], [.75, 3, 2.25, 48]]},
  };

  // 小節ごとの [和音, 伴奏の型, 強弱（型の強さに足す）]
  const FORM = [
    // 前奏 1-4
    ['F', 'flow', -6], ['Bb/F', 'flow', -4], ['F', 'flow', -2], ['C7', 'flow', -2],
    // A 5-12
    ['F', 'waltz', 0], ['C/E', 'waltz', 0], ['Dm', 'waltz', 2], ['Am', 'waltz', 0],
    ['Bb', 'waltz', 2], ['F/A', 'waltz', 4], ['Gm7', 'waltz', 2], ['C7', 'waltz', 0],
    // A' 13-20
    ['F', 'waltz', 2], ['C/E', 'waltz', 2], ['Dm', 'waltz', 4], ['Am', 'waltz', 4],
    ['Bb', 'waltz', 6], ['C7', 'waltz', 6], ['F', 'waltz', 2], ['F', 'flow', -4],
    // B 21-28
    ['Dm', 'flow', -2], ['A7', 'flow', 0], ['Dm', 'flow', 0], ['F7', 'flow', 2],
    ['Bb', 'flow', 4], ['Bbm', 'flow', 4], ['F/C', 'flow', 0], ['C7', 'flow', -2],
    // A'' 29-36
    ['F', 'waltz', 2], ['C/E', 'waltz', 2], ['Dm', 'waltz', 4], ['Am', 'waltz', 4],
    ['Bb', 'waltz', 6], ['C7', 'waltz', 6], ['F', 'waltz', 4], ['F', 'flow', -4],
    // 終わり 37-40（41小節目は余韻と小鳥だけ）
    ['Bb', 'roll', 0], ['Bbm', 'roll', -2], ['F', 'roll', -4], ['F', 'last', -8],
  ];

  // 旋律：小節番号 → 「音名 長さ(拍) 強さ」を順に。r は休み（r 長さ）
  const MBOX = {   // オルゴール
    4:  'r 2, C6 1 60',
    5:  'A5 2 86, C6 1 68',
    6:  'G5 2 78, E5 1 60',
    7:  'F5 1.5 80, E5 .5 58, D5 1 62',
    8:  'E5 2 72, C5 1 54',
    9:  'D5 1 70, F5 1 72, Bb5 1 80',
    10: 'A5 1.5 84, G5 .5 62, F5 1 64',
    11: 'Bb5 1 76, A5 1 68, F5 1 62',
    12: 'G5 2 70, C6 1 60',
    13: 'A5 2 88, C6 1 72',
    14: 'G5 1.5 80, A5 .5 60, G5 1 62',
    15: 'F5 1 76, A5 1 74, D6 1 84',
    16: 'C6 2 82, A5 1 62',
    17: 'Bb5 1 80, D6 1 80, F6 1 88',
    18: 'E6 1.5 84, D6 .5 64, C6 1 70',
    19: 'A5 3 78',
    28: 'r 2, C6 1 58',
    29: 'A5 2 84, C6 1 70',
    30: 'G5 1.5 78, A5 .5 58, G5 1 60',
    31: 'F5 1 74, A5 1 72, D6 1 82',
    32: 'C6 2 80, A5 1 60',
    33: 'Bb5 1 80, D6 1 82, F6 1 90',
    34: 'E6 1.5 86, D6 .5 66, C6 1 70',
    35: 'A5 1 74, C6 1 66, F6 1 70',
    37: 'D6 1 70, C6 1 64, Bb5 1 60',
    38: 'Db6 1.5 64, C6 .5 52, Bb5 1 54',
    39: 'A5 3 62',
    40: 'r 1, C6 1 44, F6 1 52',
  };
  const FLUTE = {   // 笛：B の旋律と、A'' と終わりの下の旋律
    20: 'r 2, F5 .5 50, G5 .5 56',
    21: 'A5 2 70, F5 .5 54, A5 .5 58',
    22: 'G5 2 68, E5 1 54',
    23: 'F5 1 62, A5 1 66, D6 1 76',
    24: 'C6 2 74, A5 1 58',
    25: 'Bb5 2 76, D6 1 68',
    26: 'Db6 2 74, Bb5 1 58',
    27: 'A5 1.5 70, G5 .5 54, F5 1 56',
    28: 'G5 2 62',
    29: 'F5 3 46', 30: 'E5 3 44', 31: 'D5 3 46', 32: 'C5 3 44',
    33: 'D5 3 48', 34: 'E5 3 52', 35: 'F5 3 48',
    37: 'F5 3 44', 38: 'F5 3 42', 39: 'C5 3 40',
  };
  // 小鳥：小節番号 → 「拍 音名 強さ 鳴き方」。鳴き方 0＝下からしゃくり上げる／1＝上から降りる
  const BIRD = {
    1:  '1.5 C7 50 0',
    2:  '1 A6 44 1, 1.25 A6 40 1',
    3:  '2 F7 46 0',
    4:  '.5 D7 40 1',
    12: '1 C7 42 0, 1.5 D7 38 0',
    19: '1 F7 44 1, 2 C7 40 0',
    20: '.5 A6 42 1, .75 A6 38 1, 1.5 D7 40 0',
    28: '2 C7 40 0, 2.5 F7 36 1',
    36: '.5 C7 44 1, 1 A6 40 1, 2 F7 46 0',
    41: '.5 C7 36 0, 1.5 A6 32 1, 1.75 A6 28 1',
  };

  // 譜面 → 曲頭からの秒で並べた音の列
  const EV = (()=>{
    const ev = [], at = (bar, beat)=>((bar - 1)*BEATS + beat)*SPB;
    function seq(tab, fn){
      for (const k in tab){
        const bar = +k;
        let pos = 0;
        for (const tok of tab[k].split(',')){
          const w = tok.trim().split(/\s+/);
          if (w[0] !== 'r') ev.push({t:at(bar, pos), fn, m:nm(w[0]), d:+w[1]*SPB, v:+w[2]});
          pos += +w[1];
        }
        if (pos > BEATS + 1e-9) throw new Error(bar + '小節目が' + pos + '拍ある');
      }
    }
    seq(MBOX, 'mbox');
    seq(FLUTE, 'flute');
    for (const k in BIRD) for (const tok of BIRD[k].split(',')){
      const w = tok.trim().split(/\s+/);
      ev.push({t:at(+k, +w[0]), fn:'bird', m:nm(w[1]), d:0, v:+w[2], s:+w[3]});
    }
    FORM.forEach(([name, tex, dyn], i)=>{
      const c = CHORD[name], T = TEX[tex], bar = i + 1;
      for (const [b, d, v] of T.bass) ev.push({t:at(bar, b), fn:'bass', m:c.b, d:d*SPB, v:v + dyn});
      for (const [b, d, v] of T.pad) for (const m of c.p) ev.push({t:at(bar, b), fn:'pad', m, d:d*SPB, v:v + dyn});
      for (const [b, k, d, v] of T.harp) ev.push({t:at(bar, b), fn:'harp', m:c.h[k], d:d*SPB, v:v + dyn});
    });
    ev.sort((a, b)=>a.t - b.t);
    return ev;
  })();

  // ---- 楽器 ----
  // どれも (開始秒, MIDI, 長さ秒, 強さ, 鳴き方)。鳴り終えたら、作ったノードを全部切る
  let C = null, G = null;   // いま鳴らしている AudioContext と、その経路（SND.graph）
  let sends = {}, noiseBuf = null, padWave = null, fluteWave = null;
  const live = new Set();   // 止めるときのために、鳴っている発振器を持っておく
  const track = n=>{ live.add(n); n.addEventListener('ended', ()=>live.delete(n)); return n; };
  const mtof = m=>440*Math.pow(2, (m - 69)/12);
  const vol = v=>clamp(v/127, 0.05, 1);
  function bind(ctx, graph){
    if (C === ctx) return;
    C = ctx; G = graph; sends = {}; noiseBuf = padWave = fluteWave = null;
  }
  // 残響への送りは、送り量ごとに1個だけ作って使い回す
  function send(g, amt){
    if (!sends[amt]){ const s = C.createGain(); s.gain.value = amt; s.connect(G.revIn); sends[amt] = s; }
    g.connect(sends[amt]);
  }
  function noise(){
    if (!noiseBuf){
      const n = Math.round(C.sampleRate*0.06), d = (noiseBuf = C.createBuffer(1, n, C.sampleRate)).getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random()*2 - 1;
    }
    return noiseBuf;
  }
  // オルゴール（音綴りの音色2・柔らかさ2）。ファ6（1400Hz）より上は高さに反比例して弱める
  function mbox(t, m, d, v){
    const f = mtof(m), hi = f > 1400 ? 1400/f : 1;
    const peak = vol(v)*0.5*hi*LV.mbox, attack = 0.006, release = Math.min(d*2.4 + 0.3, 2), stopAt = t + attack + release + 0.05;
    const g = C.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    g.connect(G.bgm); send(g, 0.5);
    const parts = [g];
    const o0 = track(C.createOscillator()); o0.frequency.value = f; o0.connect(g); parts.push(o0);
    o0.start(t); o0.stop(stopAt);
    // 上の音：[倍率, 強さ, 消えるまでの秒]。2倍 −24dB・3倍 −16dB、6.27倍は弾いた瞬間だけ
    for (const [r, amp, life] of [[2, 0.063*hi, release*0.6], [3, 0.158*hi*hi, release*0.45], [6.27, 0.08*hi*hi, 0.07]]){
      if (f*r > 15000) continue;
      const o = track(C.createOscillator()), og = C.createGain();
      o.frequency.value = f*r;
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(peak*amp, t + attack*0.5);
      og.gain.exponentialRampToValueAtTime(0.0001, t + attack*0.5 + life);
      o.connect(og); og.connect(G.bgm); send(og, 0.5); parts.push(o, og);
      o.start(t); o.stop(Math.min(stopAt, t + attack + life + 0.05));
    }
    // ピンが歯を弾く雑音（5ms）。読み出す位置は音の高さで決める（乱数にしない）
    const n = track(C.createBufferSource()), bp = C.createBiquadFilter(), ng = C.createGain();
    n.buffer = noise();
    bp.type = 'bandpass'; bp.frequency.value = Math.min(6000, 2200 + f*1.2); bp.Q.value = 1.2;
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(peak*0.125, t + 0.0008);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.006);
    n.connect(bp); bp.connect(ng); ng.connect(G.bgm); parts.push(n, bp, ng);
    n.start(t, (m*7 % 30)/1000, 0.02);
    o0.addEventListener('ended', ()=>parts.forEach(x=>x.disconnect()));
  }
  // ハープ（分散和音の柔らかい音：正弦波＋2倍音）
  function harp(t, m, d, v){
    const f = mtof(m), peak = vol(v)*0.22*LV.harp, attack = 0.008, release = Math.min(d*1.1 + 0.15, 1.4), end = t + attack + release + 0.05;
    const g = C.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    g.connect(G.bgm); send(g, 0.5);
    const o = track(C.createOscillator()), o2 = track(C.createOscillator()), g2 = C.createGain();
    o.frequency.value = f; o2.frequency.value = f*2; g2.gain.value = 0.12;
    o.connect(g); o2.connect(g2); g2.connect(g);
    o.start(t); o.stop(end); o2.start(t); o2.stop(end);
    o.addEventListener('ended', ()=>[o, o2, g2, g].forEach(x=>x.disconnect()));
  }
  // パッド（3声の重ね：±6セント、左・中・右。150Hz より下は切る）
  function pad(t, m, d, v){
    const f = mtof(m);
    if (!padWave) padWave = C.createPeriodicWave(new Float32Array([0, 0, 0, 0]), new Float32Array([0, 1, 0.16, 0.05]));
    const peak = vol(v)*0.1*LV.pad, release = Math.min(d*0.5, 1.2), end = t + d;
    const lp = C.createBiquadFilter(), hp = C.createBiquadFilter(), g = C.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 1600;
    hp.type = 'highpass'; hp.frequency.value = 150; hp.Q.value = 0.7;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.03);   // 直線で入る（指数だと拍より遅れて聞こえる）
    g.gain.setTargetAtTime(peak*0.7, t + 0.03, Math.max(0.3, d*0.6));
    g.gain.setTargetAtTime(0.0001, t + Math.max(d - release, 0.03), release/4);
    lp.connect(hp); hp.connect(g); g.connect(G.bgm); send(g, 0.5);
    const parts = [lp, hp, g];
    let first = null;
    for (const [cents, pan] of [[-6, -0.6], [0, 0], [6, 0.6]]){
      const o = track(C.createOscillator());
      o.setPeriodicWave(padWave); o.frequency.value = f*Math.pow(2, cents/1200);
      if (C.createStereoPanner){ const pn = C.createStereoPanner(); pn.pan.value = pan; o.connect(pn); pn.connect(lp); parts.push(pn); }
      else o.connect(lp);   // 左右に置けない古い端末は真ん中
      o.start(t); o.stop(end + 0.05); parts.push(o);
      if (!first) first = o;
    }
    first.addEventListener('ended', ()=>parts.forEach(x=>x.disconnect()));
  }
  // ベース（短く切って次の音と重ねない。2倍音を少し足して小さいスピーカーでも高さが分かるように）
  function bass(t, m, d, v){
    const f = mtof(m), peak = vol(v)*0.3*LV.bass, attack = 0.01, release = Math.min(d*0.9, 0.5), end = t + attack + release + 0.05;
    const g = C.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
    g.connect(G.bgm); send(g, 0.5);
    const o = track(C.createOscillator()), o2 = track(C.createOscillator()), g2 = C.createGain();
    o.frequency.value = f; o2.frequency.value = f*2; g2.gain.value = 0.3;
    o.connect(g); o2.connect(g2); g2.connect(g);
    o.start(t); o.stop(end); o2.start(t); o2.stop(end);
    o.addEventListener('ended', ()=>[o, o2, g2, g].forEach(x=>x.disconnect()));
  }
  // 笛：正弦波に2倍・3倍を少し。直線で入り、伸ばす間に少し弱まる。0.2秒あとからゆっくり揺れる。頭に息の音
  function flute(t, m, d, v){
    const f = mtof(m);
    if (!fluteWave) fluteWave = C.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.2, 0.07, 0.025]));
    const peak = vol(v)*0.2*LV.flute, rel = Math.min(0.12, d*0.4), stop = t + d + 0.3;
    const g = C.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.05);
    g.gain.setTargetAtTime(peak*0.78, t + 0.05, Math.max(0.25, d*0.5));
    g.gain.setTargetAtTime(0, t + d - rel, rel/3);
    g.connect(G.bgm); send(g, 0.6);
    const o = track(C.createOscillator()), lfo = track(C.createOscillator()), lg = C.createGain();
    o.setPeriodicWave(fluteWave); o.frequency.value = f;
    lfo.frequency.value = 5.2;
    lg.gain.value = 0;
    lg.gain.setValueAtTime(0, t + 0.2);
    lg.gain.linearRampToValueAtTime(f*0.0045, t + 0.6);
    lfo.connect(lg); lg.connect(o.frequency); o.connect(g);
    const n = track(C.createBufferSource()), bp = C.createBiquadFilter(), ng = C.createGain();
    n.buffer = noise();
    bp.type = 'bandpass'; bp.frequency.value = Math.min(6000, f*2.5); bp.Q.value = 0.9;
    ng.gain.setValueAtTime(0, t);
    ng.gain.linearRampToValueAtTime(peak*0.3, t + 0.01);
    ng.gain.linearRampToValueAtTime(0, t + 0.05);
    n.connect(bp); bp.connect(ng); ng.connect(g);
    n.start(t, (m*11 % 10)/1000, 0.05);
    o.start(t); o.stop(stop); lfo.start(t); lfo.stop(stop);
    o.addEventListener('ended', ()=>[o, lfo, lg, n, bp, ng, g].forEach(x=>x.disconnect()));
  }
  // 小鳥（羽結び J節 → 音綴りの chirp）。0：しゃくり上げ／1：上から降りる
  function bird(t, m, d, v, style){
    const f = mtof(m), dur = 0.24, peak = vol(v)*0.3*LV.bird;
    const g = C.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.012 + dur);
    g.connect(G.bgm); send(g, 0.6);
    const a = track(C.createOscillator()), b = track(C.createOscillator()), lfo = track(C.createOscillator());
    const lg = C.createGain(), g2 = C.createGain();
    a.frequency.setValueAtTime(f*(style ? 1.12 : 0.82), t);
    a.frequency.exponentialRampToValueAtTime(f*(style ? 0.99 : 1.015), t + 0.05);
    a.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    lfo.frequency.value = style ? 9 : 7;
    lg.gain.value = f*0.012; lfo.connect(lg); lg.connect(a.frequency);
    b.type = 'triangle'; b.frequency.value = f*2;
    g2.gain.value = style ? 0.05 : 0.08; b.connect(g2); g2.connect(g);
    a.connect(g);
    const stop = t + dur + 0.06;
    for (const o of [a, b, lfo]){ o.start(t); o.stop(stop); }
    a.addEventListener('ended', ()=>[a, b, lfo, lg, g2, g].forEach(x=>x.disconnect()));
  }
  const INS = {mbox, harp, pad, bass, flute, bird};

  // ---- 進行：先読み予約 ----
  let gen = 0, t0 = 0, cursor = 0, onAir = false;
  function tick(my){
    if (my !== gen) return;
    const now = C.currentTime, until = now + 0.2;
    // 時計が大きく飛んだとき（裏から戻ったなど）は、いまの位置まで進める
    if (now - t0 > LOOP + 1){
      t0 += Math.floor((now - t0)/LOOP)*LOOP; cursor = 0;
      while (cursor < EV.length && t0 + EV[cursor].t < now) cursor++;
    }
    for (let guard = 0; guard < 400; guard++){
      if (cursor >= EV.length){
        if (t0 + LOOP <= until){ t0 += LOOP; cursor = 0; continue; }
        break;
      }
      const e = EV[cursor], t = t0 + e.t;
      if (t > until) break;
      cursor++;
      if (t < now - 0.03) continue;
      INS[e.fn](t, e.m, e.d, e.v, e.s);
    }
    setTimeout(()=>tick(my), 25);   // どの道を通っても、必ず次を予約する
  }
  function start(delay = 0.25){
    const ctx = SND.ctx;
    if (!ctx) return;
    bind(ctx, SND.A);
    gen++; onAir = true;
    const now = ctx.currentTime, g = G.bgm.gain;
    g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.linearRampToValueAtTime(LEVEL, now + Math.max(0.12, delay));
    t0 = now + delay; cursor = 0;
    tick(gen);
  }
  // 40ms で消してから止める（いきなり切るとプツッと鳴る）
  function stop(){
    if (!onAir) return;
    gen++; onAir = false;
    const now = C.currentTime, g = G.bgm.gain;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.04);
    for (const n of live){ try { n.stop(now + 0.05); } catch (err){} }
    live.clear();
  }
  // そろったときの和音に、いまの小節の和音を貸す。next：次の16分の拍、step：16分の長さ
  function chordAt(t){
    const step = SPB/4, next = t0 + Math.ceil((t - t0)/step)*step;
    const bar = Math.floor((((next - t0) % LOOP) + LOOP) % LOOP/BAR_SEC);
    const f = FORM[Math.min(bar, FORM.length - 1)];
    return {h:CHORD[f[0]].h, step, next};
  }
  // そろったときの和音を聞かせるために、しばらく BGM を下げる
  function duck(at, dur){
    const g = G.bgm.gain;
    g.cancelScheduledValues(at);
    g.setTargetAtTime(LEVEL*0.5, at, 0.08);
    g.setTargetAtTime(LEVEL, at + dur, 0.6);
  }
  // 確かめ用：曲を頭から sec 秒、オフラインで書き出す（大きさを測る）
  async function render(sec, rate = 44100){
    stop();   // 鳴らしている最中に書き出すと、予約が書き出し側に入ってしまう
    const keep = [C, G];
    const oc = new OfflineAudioContext(2, Math.ceil(sec*rate), rate);
    bind(oc, SND.graph(oc));
    G.bgm.gain.value = LEVEL;
    for (let L = 0; L*LOOP < sec; L++) for (const e of EV){
      const t = L*LOOP + e.t + 0.05;
      if (t < sec - 0.05) INS[e.fn](t, e.m, e.d, e.v, e.s);
    }
    const buf = await oc.startRendering();
    live.clear();
    C = null; bind(keep[0], keep[1]);
    return buf;
  }
  return {start, stop, chordAt, duck, render, EV, LOOP, SPB, LV,
    get onAir(){ return onAir; }, get live(){ return live.size; }, get pos(){ return C ? ((C.currentTime - t0) % LOOP + LOOP) % LOOP : 0; }};
})();
