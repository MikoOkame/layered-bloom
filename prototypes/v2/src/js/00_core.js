function RokumenSoroeV2(){
'use strict';
const $ = id=>document.getElementById(id);
const T = THREE;
const V3 = T.Vector3;
const HALF_PI = Math.PI/2;
const clamp = (x, a, b)=>Math.min(b, Math.max(a, x));
const easeOut = t=>1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = t=>{ t = clamp(t, 0, 1); return t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3)/2; };
const lerp = (a, b, t)=>a + (b - a)*t;
const smooth = t=>{ t = clamp(t, 0, 1); return t*t*(3 - 2*t); };
const rnd = (a, b)=>a + Math.random()*(b - a);   // 見た目の揺れ（鳥のしぐさの間・花びら）にだけ使う
const QS = new URLSearchParams(location.search);
const DEBUG = QS.has('debug');
const SAVE_KEY = 'rokumen-soroe-v2';
if (QS.has('reset')) try { localStorage.removeItem(SAVE_KEY); } catch (e){}

// ---- 手 ----
// ax：回す軸（0=x 1=y 2=z）。mask：回す層（1 が -1 の層、2 が真ん中、4 が +1 の層、7 で全体）。
// q：+軸のまわりに 90° を何回（-1・1・2。右手の向きが正）。
const mv = (ax, mask, q)=>({ax, mask, q});
const inv = m=>mv(m.ax, m.mask, normQ(-m.q));
const normQ = q=>{ q = ((Math.round(q) % 4) + 4) % 4; return q === 3 ? -1 : q; };   // → 0・1・2・-1
const sideMask = s=>s > 0 ? 4 : 1;
// 外向きの法線 n = {ax, s} の面を、外から見て時計回りに k 回（k=-1 で反時計回り、2 で半回転）
const faceTurn = (n, mask, k)=>mv(n.ax, mask, normQ(-n.s*k));
// キューブの向きで固定した面（崩すときに使う）。最初の向きで U が白、F が緑、R が赤。
const FACES = {U:{ax:1, s:1}, D:{ax:1, s:-1}, R:{ax:0, s:1}, L:{ax:0, s:-1}, F:{ax:2, s:1}, B:{ax:2, s:-1}};

// ---- 遊びの状態 ----
const ST = {
  hist: [],        // 揃った形からの手、全部（巻き戻すときに逆にたどる）
  userFrom: 0,     // 崩し終わった位置。ここから後が遊ぶ人の手
  timer: 'idle',   // idle：測っていない／ready：崩した、最初の一手を待つ／running：測っている／done：そろった
  baseMs: 0,       // 開き直す前までに経った時間
  startAt: 0,
  doneMs: 0, doneMoves: 0,
  sound: true,
  prev: null,     // 崩す・巻き戻すを押す前の形 {h, u, run, ms}（元に戻す用）
};
// 持ち替え（全体を回す X・Y・Z）は数えない
const userMoves = ()=>{ let n = 0; for (let i = ST.userFrom; i < ST.hist.length; i++) if (ST.hist[i].mask !== 7) n++; return n; };
const elapsed = now=>ST.timer === 'running' ? ST.baseMs + (now - ST.startAt) : ST.baseMs;
const fmtTime = ms=>{
  const cs = Math.floor(ms/10), m = Math.floor(cs/6000), s = Math.floor(cs/100) % 60, c = cs % 100;
  return m + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0');
};

let dirty = true;   // 描き直しが要る
