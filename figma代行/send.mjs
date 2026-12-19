// 橋渡しサーバーへ命令を出す。
//   node send.mjs status                         … プラグインがつながっているか
//   node send.mjs wait [版]                      … つながるまで待つ。版を書くと、その版以上の本体 (code.js の VERSION) を待つ
//   node send.mjs inspect [引数.json]            … 開いているファイルを読む (ページ・レイヤーの一覧)
//   node send.mjs add-set <組の名前> <ページ名>  … guide-sets.mjs の組のガイドとお手本を足す
//   node send.mjs open-gap <ページ名> [--do]    … 段の 10 字目と 11 字目の間に 1 升空ける。--do が無ければ、動かすものを数えるだけ
//   node send.mjs paint <ページ名>               … ガイドの升の色を、段の左端から数えた升目で雛形に合わせて塗り直す
//   node send.mjs remove-page <ページ名>     … この道具が作ったガイドの組だけのページを消す (作り直すとき。ユーザーに聞いてから使う)
//   node send.mjs snapshot <ノードID> <出力.png|.svg> … レイヤーを画像にして保存する。.svg ならレイヤー名を id に入れた SVG
// inspect の引数は { "page": "ラテン文字", "path": ["ガイド", "大文字"], "depth": 1, "limit": 60 } の形。
import fs from 'node:fs';
import { SETS } from './guide-sets.mjs';

const SERVER = 'http://127.0.0.1:38600';
const [command, ...rest] = process.argv.slice(2);

async function run(name, args) {
  const response = await fetch(SERVER + '/run', { method: 'POST', body: JSON.stringify({ command: name, args }) });
  const reply = await response.json();
  if (!reply.ok) {
    console.error(`失敗: ${reply.error}`);
    process.exit(1);
  }
  return reply.result;
}

async function status() {
  const response = await fetch(SERVER + '/status');
  return response.json();
}

if (command === 'status') {
  console.log(JSON.stringify(await status(), null, 1));
} else if (command === 'wait') {
  const version = Number(rest[0] ?? 0);
  let now = await status();
  while (!now.connected || (now.version ?? 0) < version) {
    await new Promise(resolve => setTimeout(resolve, 2000));
    now = await status();
  }
  console.log(JSON.stringify(now, null, 1));
} else if (command === 'inspect') {
  let args = {};
  if (rest[0]) args = JSON.parse(fs.readFileSync(rest[0], 'utf8'));
  console.log(JSON.stringify(await run('inspect', args), null, 1));
} else if (command === 'add-set') {
  const [setName, page] = rest;
  if (!SETS[setName] || !page) {
    throw Error(`使い方: node send.mjs add-set <${Object.keys(SETS).join('|')}> <ページ名>`);
  }
  console.log(JSON.stringify(await run('addGuideSet', { setName, page, rows: SETS[setName] }), null, 1));
} else if (command === 'open-gap') {
  const [page, mode] = rest;
  if (!page || (mode && mode !== '--do')) {
    throw Error('使い方: node send.mjs open-gap <ページ名> [--do]');
  }
  console.log(JSON.stringify(await run('openRowGap', { page, dryRun: mode !== '--do' }), null, 1));
} else if (command === 'paint') {
  console.log(JSON.stringify(await run('paintGuide', { page: rest[0] }), null, 1));
} else if (command === 'remove-page') {
  console.log(JSON.stringify(await run('removeGuidePage', { page: rest[0] }), null, 1));
} else if (command === 'snapshot') {
  const [id, output] = rest;
  let format = 'PNG';
  if (output.toLowerCase().endsWith('.svg')) format = 'SVG';
  const result = await run('snapshot', { id, format, scale: Number(rest[2] ?? 1) });
  fs.writeFileSync(output, Buffer.from(result.base64, 'base64'));
  console.log(`${output} (${result.name}, ${result.width}×${result.height})`);
} else {
  throw Error('使い方は、このファイルの冒頭を参照');
}
