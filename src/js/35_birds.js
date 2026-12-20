// ---- 小鳥（サンドボックスの鳥。shared/bird/ のモデルとテクスチャ） ----
// 庭のあちこちにとまって、ときどき羽づくろい・のぞき込み・伸び・歌・つつきをする。
// 触れると歌う。崩すと驚き、そろうとみんなで跳ねて歌う。V3 では、クッションのしろが案内役（64_guide.js から act で動かす）。
// モーションの切り替えは crossFadeTo を使わず、重みを毎フレーム自分で動かす（gamedev-notes の graphics/threejs_animation_blending.md）。
const BIRDS = (()=>{
  const CAST = [
    // s：大きさ（モデルは長さ 0.32 ほど。キューブの駒は 1）。look：カメラの方からずらす向き
    {id:'shiro',  tex:'01_shiro',  at:'cushion', s:2.6, look:0.7,   pitch:1.0,  ground:false},
    {id:'momo',   tex:'03_momo',   at:'archL',   s:3.3, look:0.45,  pitch:1.12, ground:false},
    {id:'sumire', tex:'04_sumire', at:'archR',   s:3.3, look:-0.45, pitch:0.92, ground:false},
    {id:'sora',   tex:'06_sora',   at:'hedge2',  s:4.2, look:0.3,   pitch:1.05, ground:false},
    {id:'hoshi',  tex:'10_hoshi',  at:'hedge5',  s:4.2, look:-0.3,  pitch:1.2,  ground:false},
    {id:'kinako', tex:'07_kinako', at:'plaza',   s:3.2, look:-0.7,  pitch:0.86, ground:true},
  ];
  const FACE = 0;   // モデルの正面の向きの補正（ラジアン）
  let GLTF = null, CLIPS = {};
  const list = [];
  const b64buf = s=>{ const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  function birdTex(image){ const t = new T.Texture(image); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; }
  // 目を閉じたテクスチャ（羽休めの closedEyes を写した。不透明な絵に描くので iOS でも崩れない）
  function closedEyes(img){
    const S = img.width, k = S/1024, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d', {willReadFrequently:true}); g.drawImage(img, 0, 0);
    const x0 = Math.round(112*k), y0 = Math.round(130*k), w = Math.round(60*k), h = Math.round(76*k);
    const ec = g.getImageData(Math.round(141*k), Math.round(167*k), 1, 1).data;
    const src = g.getImageData(x0, y0 - h, w, h), dst = g.getImageData(x0, y0, w, h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++){
      const nx = (px + 0.5)/w*2 - 1, ny = (py + 0.5)/h*2 - 1, m = 1 - clamp((Math.hypot(nx, ny) - 0.62)/0.34, 0, 1), i = (py*w + px)*4;
      for (let ch = 0; ch < 3; ch++) dst.data[i + ch] = lerp(dst.data[i + ch], src.data[i + ch], smooth(m));
    }
    g.putImageData(dst, x0, y0);
    g.strokeStyle = `rgb(${ec[0]},${ec[1]},${ec[2]})`; g.lineWidth = 7.5*k; g.lineCap = 'round';
    g.beginPath(); g.moveTo(121*k, 166*k); g.quadraticCurveTo(141.5*k, 184*k, 162*k, 166*k); g.stroke();
    return c;
  }
  const loadImg = b64=>new Promise((res, rej)=>{ const im = new Image(); im.onload = ()=>res(im); im.onerror = rej; im.src = 'data:image/jpeg;base64,' + b64; });

  async function load(){
    GLTF = await new Promise((res, rej)=>new GLTFLoader().parse(b64buf(ASSETS.glb), '', res, rej));
    for (const c of GLTF.animations) CLIPS[c.name] = c;
    for (const def of CAST){
      const img = await loadImg(ASSETS.tex[def.tex]);
      list.push(make(def, birdTex(img), birdTex(closedEyes(img))));
    }
  }
  function perchOf(at){ return at.startsWith('hedge') ? PERCHES.hedge[+at.slice(5)] : PERCHES[at]; }
  function make(def, open, shut){
    const root = cloneSkinned(GLTF.scene);
    const mat = new T.MeshLambertMaterial({map:open});
    root.traverse(o=>{ if (o.isMesh){ o.material = mat; o.frustumCulled = false; o.castShadow = true; } });
    const obj = new T.Group();
    obj.add(root);
    root.scale.setScalar(def.s);
    const home = perchOf(def.at).clone();
    obj.position.copy(home);
    // 正面：カメラの方へ向けて、少しずらす
    const baseYaw = Math.atan2(camera.position.x - home.x, camera.position.z - home.z) + def.look + FACE;
    obj.rotation.y = baseYaw;
    scene.add(obj);
    const b = {def, obj, root, mat, open, shut, home, baseYaw, yaw:baseYaw, yawTo:baseYaw,
      mixer:new T.AnimationMixer(root), acts:new Set(), blend:new Map(), cur:null, name:'',
      steps:[], stepT:0, wait:rnd(2, 7), blinkT:rnd(1, 4), shutT:0, chirps:[]};
    b.mixer.addEventListener('finished', e=>{ if (e.action === b.cur) next(b); });
    play(b, 'idle', true, 0);
    return b;
  }

  // ---- モーション：重みを自分で動かす ----
  function play(b, name, loop = true, fade = 0.25){
    const clip = CLIPS[name];
    if (!clip) return null;
    const a = b.mixer.clipAction(clip);
    const alive = o=>b.acts.has(o) && o.enabled;
    const w = alive(a) ? a.getEffectiveWeight() : 0;
    a.setLoop(loop ? T.LoopRepeat : T.LoopOnce, Infinity);
    a.clampWhenFinished = !loop;
    if (w <= 0.001 || !loop) a.reset();
    a.play(); a.setEffectiveWeight(w); b.acts.add(a);
    for (const o of b.acts){
      const from = o === a ? w : (alive(o) ? o.getEffectiveWeight() : 0);
      b.blend.set(o, {from, to:o === a ? 1 : 0, t:0, dur:Math.max(fade, 1e-3)});
    }
    b.cur = a; b.name = name;
    return a;
  }
  function tickBlend(b, dt){
    for (const [o, f] of b.blend){
      f.t += dt;
      const k = f.t >= f.dur ? 1 : smooth(f.t/f.dur);
      o.setEffectiveWeight(f.from + (f.to - f.from)*k);
      if (k >= 1){ b.blend.delete(o); if (f.to === 0){ o.stop(); b.acts.delete(o); } }
    }
  }
  // しぐさの並び：[名前, 秒]（秒があれば繰り返してその秒数、無ければ一回きり）
  function run(b, steps){ b.steps = steps.slice(); next(b); }
  function next(b){
    const s = b.steps.shift();
    if (!s){ if (b.name !== 'idle') play(b, 'idle', true, 0.35); b.stepT = 0; b.wait = rnd(4, 11); return; }
    const [name, secs, opt] = s;
    play(b, name, secs != null, 0.22);
    b.stepT = secs != null ? secs : 0;
    if (opt && opt.turn) b.yawTo = b.baseYaw + opt.turn;
    if (opt && opt.chirp) song(b, opt.chirp);
  }
  // さえずり：時刻をずらして、ひと声ずつ鳴らす
  function song(b, n){ for (let i = 0; i < n; i++) b.chirps.push(rnd(0.08, 0.2) + i*rnd(0.3, 0.42)); }
  const busyBird = b=>b.steps.length > 0 || b.name !== 'idle';

  function gesture(b){
    const r = Math.random();
    if (b.def.ground){
      if (r < 0.45) return run(b, [['peck'], ['peck']]);
      if (r < 0.65) return run(b, [['hop', null, {turn:rnd(-0.6, 0.6)}]]);
      if (r < 0.8) return run(b, [['sing', null, {chirp:3}]]);
      return run(b, [['preen']]);
    }
    if (r < 0.25) return run(b, [['preen']]);
    if (r < 0.45) return run(b, [['peer_in'], ['peer', rnd(1, 2)], ['peer_out']]);
    if (r < 0.58) return run(b, [['stretch']]);
    if (r < 0.8) return run(b, [['sing', null, {chirp:4}]]);
    run(b, [['hop', null, {turn:rnd(-0.5, 0.5)}]]);
  }

  function tick(dt){
    for (const b of list){
      if (b.stepT > 0){ b.stepT -= dt; if (b.stepT <= 0) next(b); }
      else if (!busyBird(b)){ b.wait -= dt; if (b.wait <= 0) gesture(b); }
      // まばたき
      b.blinkT -= dt;
      if (b.blinkT <= 0){ b.shutT = 0.13; b.blinkT = rnd(2, 6); }
      if (b.shutT > 0){ b.shutT -= dt; b.mat.map = b.shut; } else b.mat.map = b.open;
      // 向き：跳ねたあと、少しずつ元の向きへ
      b.yaw += (b.yawTo - b.yaw)*Math.min(1, dt*6);
      if (!busyBird(b)) b.yawTo += (b.baseYaw - b.yawTo)*Math.min(1, dt*0.4);
      b.obj.rotation.y = b.yaw;
      for (let i = b.chirps.length - 1; i >= 0; i--){
        b.chirps[i] -= dt;
        if (b.chirps[i] <= 0){ SND.chirp(b.def.pitch*rnd(0.94, 1.06)); b.chirps.splice(i, 1); }
      }
      tickBlend(b, dt);
      b.mixer.update(dt);
    }
  }
  function celebrate(){
    list.forEach((b, i)=>setTimeout(()=>{ b.chirps.length = 0; run(b, [['sing_hop', rnd(2.2, 2.8), {chirp:5}], ['sing', null, {chirp:3}]]); }, 250 + i*140));
  }
  function startle(){
    list.forEach((b, i)=>setTimeout(()=>{ b.chirps.length = 0; run(b, [['alert_in'], ['alert', rnd(0.5, 1.1)], ['alert_out']]); if (i % 2 === 0) song(b, 1); }, i*70));
  }
  // 触れた鳥：光線に一番近い鳥が歌う
  const S = new T.Sphere();
  function tap(r){
    let best = null, bd = Infinity;
    for (const b of list){
      S.center.copy(b.obj.position); S.center.y += 0.13*b.def.s; S.radius = 0.24*b.def.s;
      if (!r.intersectsSphere(S)) continue;
      const d = r.origin.distanceTo(S.center);
      if (d < bd){ bd = d; best = b; }
    }
    if (!best) return false;
    best.chirps.length = 0;
    run(best, [['sing', null, {chirp:4}]]);
    return true;
  }
  // 案内役のしろのしぐさ：sing（一まとまり終えた）・hop（段を終えた）・peer（違う所が回った。のぞき込む）
  function act(id, kind){
    const b = list.find(x=>x.def.id === id);
    if (!b) return;
    b.chirps.length = 0;
    if (kind === 'sing') run(b, [['sing', null, {chirp:2}]]);
    else if (kind === 'hop') run(b, [['sing_hop', 1.4, {chirp:4}], ['sing', null, {chirp:2}]]);
    else if (kind === 'peer') run(b, [['peer_in'], ['peer', 0.8], ['peer_out']]);
  }
  return {load, tick, celebrate, startle, tap, act, list, get CLIPS(){ return CLIPS; }};
})();
