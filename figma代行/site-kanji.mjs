// サイトの画面に出る漢字を拾い、教育課程の順に並べて出す。
//   node site-kanji.mjs
// 拾うのは HTML の本文と、JS の文字列のうち画面へ出すもの。注釈と console への出力は数えない。
// 出力は guide-sets.mjs の「漢字・サイト」へ貼る字の並び。
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { 表題の字, 教育課程の順位 } from './guide-sets.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const toolFolders = /^(アーカイブ|かな取り込みツール|figローカル編集|figma代行|autoFlater|autoPacker|fontForgePlugin|グリフsvg)\//;
const files = execFileSync('git', ['-c', 'core.quotepath=false', 'ls-files'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  // kanji_sets.js はガイドの組そのものの写しで、サイトの文面ではないので数えない
  .filter(f => /\.(html|js)$/.test(f) && !toolFolders.test(f) && f !== 'kanji_sets.js');

const kanjiIn = text => text.match(/[㐀-䶿一-鿿豈-﫿]/gu) ?? [];

// JS を文字列と注釈に分ける。正規表現リテラルは考えない大まかな分け方なので、
// 下で「どちらにも入らなかった漢字」が無いことを確かめる。
function splitJs(source) {
  const withoutConsole = source.replace(/console\.\w+\([^;]*\);/g, '');
  let strings = '';
  let comments = '';
  let i = 0;
  while (i < withoutConsole.length) {
    const two = withoutConsole.slice(i, i + 2);
    const one = withoutConsole[i];
    if (two === '//') {
      let end = withoutConsole.indexOf('\n', i);
      if (end < 0) end = withoutConsole.length;
      comments += withoutConsole.slice(i, end);
      i = end;
    } else if (two === '/*') {
      let end = withoutConsole.indexOf('*/', i + 2);
      if (end < 0) end = withoutConsole.length;
      comments += withoutConsole.slice(i, end);
      i = end + 2;
    } else if (one === '"' || one === "'" || one === '`') {
      let end = i + 1;
      while (end < withoutConsole.length && withoutConsole[end] !== one) {
        if (withoutConsole[end] === '\\') end++;
        end++;
      }
      strings += withoutConsole.slice(i + 1, end) + '\n';
      i = end + 1;
    } else {
      i++;
    }
  }
  return { strings, comments, console: source.match(/console\.\w+\([^;]*\);/g)?.join('') ?? '' };
}

const onScreen = []; // 画面に出る字 (出た順)
const onIndex = []; // そのうち index.html に出る字
for (const file of files) {
  const source = fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  let shown = '';
  let hidden = '';
  let scripts = [source];
  if (file.endsWith('.html')) {
    scripts = [];
    shown = source
      .replace(/<!--[\s\S]*?-->/g, comment => { hidden += comment; return ''; })
      .replace(/<script\b[^>]*>([\s\S]*?)<\/script>/gi, (_, body) => { scripts.push(body); return ''; })
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, style => { hidden += style; return ''; });
  }
  for (const script of scripts) {
    const parts = splitJs(script);
    shown += parts.strings;
    hidden += parts.comments + parts.console;
  }
  for (const ch of kanjiIn(shown)) {
    if (!onScreen.includes(ch)) onScreen.push(ch);
    if (file === 'index.html' && !onIndex.includes(ch)) onIndex.push(ch);
  }
  // 文字列にも注釈にも入らなかった漢字は、JS の識別子 (五十音表 など) のはず。
  // 分け損ねた文字列が混ざっていないか、目で確かめるために出す。
  const identifiers = [...new Set(kanjiIn(source))].filter(ch => !shown.includes(ch) && !hidden.includes(ch));
  if (identifiers.length > 0) console.log(`(${file} の識別子だけに出る字: ${identifiers.join('')})`);
}

const byCurriculum = (a, b) => 教育課程の順位(a) - 教育課程の順位(b);
const 目次 = onIndex.filter(ch => !表題の字.includes(ch));
const ほか = onScreen.filter(ch => !onIndex.includes(ch) && !表題の字.includes(ch));
console.log(`表題 ${表題の字.length} 字: ${表題の字.join('')}`);
console.log(`index.html の残り ${目次.length} 字: ${目次.sort(byCurriculum).join('')}`);
console.log(`ほかのページ ${ほか.length} 字: ${ほか.sort(byCurriculum).join('')}`);
