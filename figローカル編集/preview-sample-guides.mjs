// Local layout check from the saved .fig; this is not a Figma-app screenshot.
import fs from 'node:fs';
import { readFig, id } from './fig.mjs';
import { SETS, groupNames } from './sample-sets.mjs';
const [source, output, setName] = process.argv.slice(2);
if (!source || !output || !SETS[setName]) {
  throw Error(`Usage: node preview-sample-guides.mjs input.fig output.svg <${Object.keys(SETS).join('|')}>`);
}
const { message } = readFig(source);
const nodes = message.nodeChanges;
function pathData(index) {
  const data = Buffer.from(message.blobs[index].bytes);
  const commands = ['Z', 'M', 'L', 'Q', 'C'];
  const lengths = [0, 2, 2, 4, 6];
  let d = '';
  for (let i = 0; i < data.length;) {
    const op = data[i++];
    if (!(op in commands)) throw Error(`Unknown path opcode ${op}`);
    const values = [];
    for (let j = 0; j < lengths[op]; j++, i += 4) values.push(data.readFloatLE(i));
    // 輪郭キャッシュは閉じる命令から始まる。SVG では M より前の Z が誤りになり、
    // ブラウザがその path を丸ごと描かないので、先頭の Z は書かない。
    if (d === '' && op === 0) continue;
    d += `${commands[op]}${values.join(' ')} `;
  }
  return d;
}
function paint(p) {
  if (!p || p.visible === false) return 'fill="none"';
  const c = p.color;
  return `fill="rgb(${c.r * 255},${c.g * 255},${c.b * 255})" fill-opacity="${(c.a ?? 1) * (p.opacity ?? 1)}"`;
}
function byPosition(a, b) {
  if (a.parentIndex.position < b.parentIndex.position) return -1;
  return 1;
}
function render(n) {
  const t = n.transform;
  let content = '';
  if (n.type === 'TEXT') {
    content = n.derivedTextData.glyphs.map(g => `<path d="${pathData(g.commandsBlob)}" ${paint(n.fillPaints[0])} transform="translate(${g.position.x} ${g.position.y}) scale(${g.fontSize} ${-g.fontSize})"/>`).join('');
  } else {
    for (const [geometry, paints] of [[n.fillGeometry, n.fillPaints], [n.strokeGeometry, n.strokePaints]]) {
      for (const g of geometry ?? []) content += `<path d="${pathData(g.commandsBlob)}" ${paint(paints?.[0])}/>`;
    }
  }
  const children = nodes.filter(c => id(c.parentIndex?.guid) === id(n.guid)).sort(byPosition);
  return `<g transform="matrix(${t.m00} ${t.m10} ${t.m01} ${t.m11} ${t.m02} ${t.m12})">${content}${children.map(render).join('')}</g>`;
}
const names = groupNames(setName);
const guide = nodes.find(n => n.name === names.guide);
const samples = nodes.find(n => n.name === names.samples);
if (!guide || !samples) throw Error('Expected two added groups');
// 追加した 2 グループの周りに 16 の余白を付けて切り出す
const x = guide.transform.m02 - 16;
const y = samples.transform.m12 - 16;
const width = guide.size.x + 32;
const height = guide.transform.m12 + guide.size.y - samples.transform.m12 + 32;
fs.writeFileSync(output, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${x} ${y} ${width} ${height}"><rect x="${x}" y="${y}" width="${width}" height="${height}" fill="#a76969"/>${[guide, samples].map(render).join('')}</svg>`, { flag: 'wx' });
