// 表紙の収録領域サンプルに出す漢字の組を、guide-sets.mjs から kanji_sets.js へ書き出す。
//   node write-kanji-sets.mjs
// サンプルの升の並びを Figma のガイドと同じ (組ごと・1 段 20 字) にするためのもの。
// guide-sets.mjs の漢字の組を変えたら、これを回し直す。
import fs from 'node:fs';
import { SETS } from './guide-sets.mjs';

const 組の一覧 = [];
for (const [名前, 段の一覧] of Object.entries(SETS)) {
  if (!名前.startsWith('漢字・')) continue;
  組の一覧.push({ 名前: 名前.replace('漢字・', ''), 段: 段の一覧.map(段 => 段.chars.join('')) });
}

const lines = [
  '// 収録領域サンプルに出す漢字の組。figma代行/write-kanji-sets.mjs が guide-sets.mjs から自動生成。',
  '// 並びは Figma のガイドと同じで、1 つの文字列が 1 段。手で編集しないこと。',
  'window.ASTEAIN_KANJI_SETS = [',
  ...組の一覧.map(組 => '  ' + JSON.stringify(組) + ','),
  '];',
  '',
];
const output = new URL('../kanji_sets.js', import.meta.url);
fs.writeFileSync(output, lines.join('\n'));
const 字数 = 組の一覧.reduce((sum, 組) => sum + [...組.段.join('')].length, 0);
console.log(`kanji_sets.js を生成  ${組の一覧.length} 組 / ${字数} 字`);
