// Layered Bloom を単体の HTML にまとめる：node tools/build.mjs
//   V3（本編）：src/              → index.html（リポジトリ直下）
//   V1（試作）：prototypes/v1/src/ → prototypes/v1/index.html（六面そろえ。立体パズルだけ）
//   V2（試作）：prototypes/v2/src/ → prototypes/v2/index.html（六面そろえ V2。庭園と小鳥と BGM）
//   index.html の <!--@js--> に js/*.js を名前の順でつなげて入れ、
//   {{vendor:three-bundle.js}} を vendor/ の three.js の束（羽休めのものの写し）に、
//   {{embed:bird/…}} を assets/bird/ の中身の base64 に置き換える（claude-sandbox の shared/bird/ の写し）。
// 直すのは src/ と prototypes/*/src/ の中だけ。作った HTML は手で編集しない。
// js/00_core.js で関数が開き、99_boot.js の最後の } で閉じる。ファイルは全部その中身。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function build(srcDir, outFile){
  const src = path.join(root, srcDir);
  let html = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
  const jsDir = path.join(src, 'js');
  const js = fs.readdirSync(jsDir).filter(f=>f.endsWith('.js')).sort()
    .map(f=>`/* ======== ${f} ======== */\n` + fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
  if (!html.includes('<!--@js-->')) throw new Error(srcDir + '/index.html に <!--@js--> が無い');
  html = html.replace('<!--@js-->', ()=>js);
  html = html.replace(/\{\{vendor:([^}]+)\}\}/g, (_, p)=>fs.readFileSync(path.join(root, 'vendor', p), 'utf8'));
  html = html.replace(/\{\{embed:bird\/([^}]+)\}\}/g, (_, p)=>fs.readFileSync(path.join(root, 'assets', 'bird', p)).toString('base64'));
  if (/\{\{(vendor|embed):/.test(html)) throw new Error('置き換え残りがある');
  fs.writeFileSync(path.join(root, outFile), html);
  console.log(outFile + ' を作った（' + (html.length/1024).toFixed(0) + ' KB）');
}
build('src', 'index.html');
build('prototypes/v1/src', 'prototypes/v1/index.html');
build('prototypes/v2/src', 'prototypes/v2/index.html');
