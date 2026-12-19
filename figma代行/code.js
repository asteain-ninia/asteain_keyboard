"use strict";
// 橋渡しサーバーから届いた命令を、開いている Figma のファイルに対して実行する。
// 命令は下の commands にあるものだけ。読む命令、足す命令、段の真ん中に空きを入れる命令と、
// この道具が作ったガイドだけのページを消す命令を置く。
// ユーザーが描いたものを消す・形を書き換える命令は作らない (図面は git の外にあり、戻す手段が Figma の取り消ししか無い)。
// 描いたものに触るのは openRowGap だけで、升といっしょに横へずらすだけ。
// 消すのは、足す命令が途中で失敗したときの作りかけと、removeGuidePage が確かめたページだけ。
// 届いた文字列をコードとして実行する命令も作らない。

const CELL_W = 56;
const ROW_PITCH = 128; // 升の高さ 64 の上に、お手本の段が挟まる
const SAMPLE_RISE = 61; // お手本はガイドの 61 上に置く
const HALF_ROW = 10; // 段の 10 字目と 11 字目の間に、1 升ぶんの空きを入れる
const BAND_BOTTOM = 96; // 升の上端からここまでを、その升の縦の帯とする (latin_group_route.py と同じ)
// 升とお手本の雛形。「ラテン文字」ページの ASCII の大文字の段から複製する。
const TEMPLATE = { page: "ラテン文字", guide: "ガイド", samples: "文字配列", row: "大文字" };
// この本体の版。書き換えたら上げる。プラグインを実行し直したかどうかを send.mjs の側で見分ける。
const VERSION = 8;

figma.showUI(__html__, { width: 300, height: 110 });

figma.ui.onmessage = async (job) => {
  if (job.type === "hello") {
    figma.ui.postMessage({ type: "hello", version: VERSION, file: figma.root.name, page: figma.currentPage.name });
    return;
  }
  const reply = { type: "result", id: job.id, command: job.command };
  try {
    const command = commands[job.command];
    if (!command) {
      throw new Error(`知らない命令: ${job.command}`);
    }
    reply.result = await command(job.args || {});
    reply.ok = true;
  } catch (error) {
    reply.ok = false;
    reply.error = String((error && error.message) || error);
  }
  figma.ui.postMessage(reply);
};

const commands = { inspect, addGuideSet, openRowGap, paintGuide, removeGuidePage, snapshot };

// 段の c 字目 (0 から) が、左端から数えて何升目 (0 から) に置かれるか。10 字目と 11 字目の間に 1 升ぶん空ける。
function slotOf(c) {
  if (c < HALF_ROW) {
    return c;
  }
  return c + 1;
}

function columnOffset(c) {
  return slotOf(c) * CELL_W;
}

// 升の雛形。「ラテン文字」ページの ASCII の大文字の段の 26 升を、左から順に並べたもの。
// 雛形の升は隣どうしで色が違う。足す升の色は、段の左端から数えた升目 (空きも 1 升と数える) で雛形から選ぶ。
function templateCellsOf(templateGuide) {
  const templateRow = childNamed(templateGuide, TEMPLATE.row);
  const templateCells = templateRow.children.slice().sort((a, b) => a.x - b.x);
  for (const cell of templateCells) {
    if (cell.width !== CELL_W) {
      throw new Error(`升の雛形「${cell.name}」の幅が ${cell.width} (期待 ${CELL_W})`);
    }
  }
  return templateCells;
}

// 升の色を、雛形の升の色に塗り直す。升の中の四角は、雛形と同じ並び・同じ位置と大きさのはず。
// 塗り直したら true を返す。
function paintCell(cell, model) {
  const parts = cell.children;
  const models = model.children;
  if (parts.length !== models.length) {
    throw new Error(`升「${cell.name}」の中身が ${parts.length} 個で、雛形「${model.name}」の ${models.length} 個と違う`);
  }
  let changed = false;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const m = models[i];
    const same = part.x - cell.x === m.x - model.x && part.y - cell.y === m.y - model.y
      && part.width === m.width && part.height === m.height;
    if (!same) {
      throw new Error(`升「${cell.name}」の ${i + 1} 番目の四角が、雛形「${model.name}」と位置か大きさが違う`);
    }
    if (JSON.stringify(part.fills) !== JSON.stringify(m.fills) || JSON.stringify(part.strokes) !== JSON.stringify(m.strokes)) {
      part.fills = m.fills;
      part.strokes = m.strokes;
      changed = true;
    }
  }
  return changed;
}

// ページのガイドの升を、段の左端から数えた升目の色に塗り直す。塗り直した升の数を返す。
async function paintGuideCells(page) {
  const templateCells = templateCellsOf(nearTop(await findPage(TEMPLATE.page), TEMPLATE.guide));
  let painted = 0;
  for (const guide of page.findAll((n) => n.type === "GROUP" && n.name.startsWith("追加ガイド（"))) {
    for (const row of guide.children) {
      const cells = row.children.slice().sort((a, b) => a.x - b.x);
      for (const cell of cells) {
        const slot = Math.round((cell.x - cells[0].x) / CELL_W);
        if (paintCell(cell, templateCells[slot % templateCells.length])) {
          painted += 1;
        }
      }
    }
  }
  return painted;
}

// 塗り直す。ページのガイドの升の色を、段の左端から数えた升目 (空きも 1 升と数える) で雛形に合わせる。
// args: { page }
async function paintGuide(args) {
  const page = await findPage(args.page);
  const painted = await paintGuideCells(page);
  if (typeof figma.commitUndo === "function") {
    figma.commitUndo();
  }
  return { page: page.name, painted };
}

async function findPage(name) {
  const page = figma.root.children.find((p) => p.name === name);
  if (!page) {
    throw new Error(`ページ「${name}」が無い`);
  }
  await page.loadAsync();
  return page;
}

function childNamed(parent, name) {
  const child = parent.children.find((n) => n.name === name);
  if (!child) {
    throw new Error(`「${parent.name}」の下に「${name}」が無い`);
  }
  return child;
}

// ページの直下か、その 1 つ下 (ページ全体をまとめたグループの中) にあるレイヤーを名前で探す。
// それより深くは探さない。描いた字のグループにも「大文字」のような同じ名前があるため。
function nearTop(page, name) {
  for (const child of page.children) {
    if (child.name === name) {
      return child;
    }
  }
  for (const child of page.children) {
    if ("children" in child) {
      const found = child.children.find((n) => n.name === name);
      if (found) {
        return found;
      }
    }
  }
  return null;
}

function describe(node, depth, limit) {
  const info = { id: node.id, name: node.name, type: node.type };
  if ("x" in node) {
    info.x = node.x;
    info.y = node.y;
    info.width = node.width;
    info.height = node.height;
  }
  if (node.locked) {
    info.locked = true;
  }
  if (node.visible === false) {
    info.hidden = true;
  }
  if (node.type === "TEXT") {
    info.characters = node.characters.slice(0, 60);
    info.fontSize = String(node.fontSize);
    info.fontName = "混在";
    if (node.fontName !== figma.mixed) {
      info.fontName = `${node.fontName.family} ${node.fontName.style}`;
    }
  }
  if (node.type === "PAGE") {
    info.backgrounds = node.backgrounds;
  }
  if ("children" in node) {
    info.childCount = node.children.length;
    if (depth > 0) {
      info.children = node.children.slice(0, limit).map((child) => describe(child, depth - 1, limit));
    }
  }
  return info;
}

// 読むだけ。page を省くと、ファイルの名前とページの一覧を返す。
// path はページの直下からたどるレイヤー名の並び。depth は子をたどる深さ、limit は子を何個まで出すか。
async function inspect(args) {
  if (!args.page) {
    return {
      file: figma.root.name,
      currentPage: figma.currentPage.name,
      pages: figma.root.children.map((p) => p.name),
      selection: figma.currentPage.selection.map((n) => describe(n, 0, 0)),
    };
  }
  let node = await findPage(args.page);
  for (const name of args.path || []) {
    node = childNamed(node, name);
  }
  let depth = 1;
  if (args.depth !== undefined) {
    depth = args.depth;
  }
  return describe(node, depth, args.limit || 60);
}

// 足すだけ。字の組のガイド (升) とお手本を、ページの既存の図面の下へ足す。
// args: { setName, page, rows: [{ name, chars: [字, …] }] }。page が無ければ新しく作る。
async function addGuideSet(args) {
  const names = { guide: `追加ガイド（${args.setName}）`, samples: `お手本文字（${args.setName}）` };
  const chars = args.rows.reduce((all, row) => all.concat(row.chars), []);
  if (new Set(chars).size !== chars.length) {
    throw new Error("組の中に同じ字が 2 回ある");
  }

  const templatePage = await findPage(TEMPLATE.page);
  const templateGuide = nearTop(templatePage, TEMPLATE.guide);
  const templateSamples = nearTop(templatePage, TEMPLATE.samples);
  if (!templateGuide || !templateSamples) {
    throw new Error(`「${TEMPLATE.page}」に「${TEMPLATE.guide}」か「${TEMPLATE.samples}」が無い`);
  }
  const templateCells = templateCellsOf(templateGuide);
  const templateText = childNamed(templateSamples, TEMPLATE.row);
  if (templateText.type !== "TEXT" || templateText.fontName === figma.mixed) {
    throw new Error("お手本の雛形が、書体 1 つの文字レイヤーではない");
  }
  await figma.loadFontAsync(templateText.fontName);

  let page = figma.root.children.find((p) => p.name === args.page);
  let pageCreated = false;
  if (!page) {
    page = figma.createPage();
    page.name = args.page;
    page.backgrounds = templatePage.backgrounds; // お手本は白の半透明なので、背景の色も雛形のページに合わせる
    pageCreated = true;
  }
  await page.loadAsync();
  // グループの中へ移されていても見つかるよう、ページの全体から探す
  if (page.findOne((n) => n.name === names.guide || n.name === names.samples)) {
    throw new Error(`「${args.setName}」はもうこのページに入っている`);
  }

  // 置き場。左端と縦の刻みは、そのページの既存のガイドに揃える。無ければ原点から。
  let originX = 0;
  let baseY = 0;
  const pageGuide = nearTop(page, TEMPLATE.guide);
  if (pageGuide) {
    originX = pageGuide.x;
    baseY = pageGuide.y;
  }
  let guideY = baseY + ROW_PITCH;
  if (page.children.length > 0) {
    let bottom = -Infinity;
    for (const node of page.children) {
      bottom = Math.max(bottom, node.y + node.height);
    }
    guideY = baseY + Math.ceil((bottom + ROW_PITCH + SAMPLE_RISE - baseY) / ROW_PITCH) * ROW_PITCH;
  }

  // 表示しているページは切り替えない (ユーザーが別のページで描いている最中かもしれない)。
  // 複製は「今のページ」にできるが、すぐ置き場のページへ移す。ここから下のグループ化までは
  // 待ちを挟まずに一気に動くので、作りかけが今のページに見えることも残ることも無い。
  const made = []; // この命令で作ったレイヤー。途中で失敗したら、これだけを片付ける
  let guide;
  let samples;
  try {
    const rowGroups = [];
    const texts = [];
    for (let r = 0; r < args.rows.length; r++) {
      const cells = [];
      for (let c = 0; c < args.rows[r].chars.length; c++) {
        const ch = args.rows[r].chars[c];
        const name = `${ch} U+${ch.codePointAt(0).toString(16).toUpperCase()}`;
        const cell = templateCells[slotOf(c) % templateCells.length].clone();
        made.push(cell);
        page.appendChild(cell);
        cell.name = name;
        cell.x = originX + columnOffset(c);
        cell.y = guideY + r * ROW_PITCH;
        cells.push(cell);

        const text = templateText.clone();
        made.push(text);
        page.appendChild(text);
        text.name = name;
        text.textAutoResize = "WIDTH_AND_HEIGHT";
        text.letterSpacing = { value: 0, unit: "PIXELS" };
        text.characters = ch;
        text.x = originX + columnOffset(c) + (CELL_W - text.width) / 2;
        text.y = guideY - SAMPLE_RISE + r * ROW_PITCH;
        texts.push(text);
      }
      const rowGroup = figma.group(cells, page);
      rowGroup.name = args.rows[r].name;
      rowGroups.push(rowGroup);
    }
    guide = figma.group(rowGroups, page);
    guide.name = names.guide;
    guide.locked = true;
    samples = figma.group(texts, page);
    samples.name = names.samples;
    samples.locked = true;
  } catch (error) {
    for (const node of made) {
      if (!node.removed) {
        node.remove();
      }
    }
    if (pageCreated) {
      page.remove();
    }
    throw error;
  }

  if (typeof figma.commitUndo === "function") {
    figma.commitUndo(); // この組を、Figma の取り消し 1 回ぶんにする
  }
  return {
    page: page.name,
    pageCreated,
    cells: chars.length,
    rows: args.rows.length,
    guide: describe(guide, 0, 0),
    samples: describe(samples, 0, 0),
  };
}

// 動かす。ページのガイドの各段で、10 字目と 11 字目の間に 1 升ぶんの空きを入れる。
// 11 字目から右の升とお手本と、その升に描いてある図形を、1 升ぶん右へずらす。
// 描いた図形がどの升のものかは、見た目の範囲の中心が載っている升で決める (取り込みの latin_group_route.py と同じ)。
// args: { page, dryRun }。dryRun なら動かさずに、動かすものの数と、空きを入れる境目をまたぐ図形を返す。
async function openRowGap(args) {
  const page = await findPage(args.page);
  const isGuide = (n) => n.type === "GROUP" && n.name.startsWith("追加ガイド（");
  const isSamples = (n) => n.type === "GROUP" && n.name.startsWith("お手本文字（");
  const boundsOf = (n) => n.absoluteRenderBounds || n.absoluteBoundingBox;

  const textsByName = new Map();
  for (const group of page.findAll(isSamples)) {
    for (const text of group.children) {
      if (textsByName.has(text.name)) {
        throw new Error(`お手本「${text.name}」がページに 2 つある`);
      }
      textsByName.set(text.name, text);
    }
  }

  const rows = [];
  const alreadyOpen = [];
  const moving = [];
  for (const guide of page.findAll(isGuide)) {
    for (const row of guide.children) {
      const cells = row.children.slice().sort((a, b) => a.x - b.x);
      if (cells.length <= HALF_ROW) {
        continue;
      }
      if (cells[HALF_ROW].x - cells[HALF_ROW - 1].x > CELL_W + 0.5) {
        alreadyOpen.push(row.name);
        continue;
      }
      const box = cells[0].absoluteBoundingBox; // 升の枠そのもの (線の太りを含めない)
      rows.push({
        name: row.name,
        top: box.y,
        boundary: box.x + HALF_ROW * CELL_W,
        right: box.x + cells.length * CELL_W,
      });
      for (const cell of cells.slice(HALF_ROW)) {
        moving.push(cell);
        const text = textsByName.get(cell.name);
        if (!text) {
          throw new Error(`升「${cell.name}」のお手本が無い`);
        }
        moving.push(text);
      }
    }
  }
  const cellCount = moving.length / 2;

  const drawings = [];
  const straddling = [];
  const undecided = [];
  for (const node of page.children) {
    if (isGuide(node) || isSamples(node)) {
      continue;
    }
    const b = boundsOf(node);
    if (!b) {
      continue;
    }
    if (b.width > 2 * CELL_W || b.height > BAND_BOTTOM) {
      undecided.push({ id: node.id, name: node.name, x: b.x, y: b.y, width: b.width, height: b.height });
      continue;
    }
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    const row = rows.find((r) => r.top <= cy && cy < r.top + BAND_BOTTOM);
    if (!row) {
      continue;
    }
    const moves = row.boundary <= cx && cx < row.right;
    if (b.x < row.boundary && row.boundary < b.x + b.width) {
      straddling.push({ id: node.id, name: node.name, row: row.name, x: b.x, width: b.width, moves });
    }
    if (moves) {
      drawings.push(node);
    }
  }

  const result = {
    page: page.name,
    rows: rows.length,
    alreadyOpen,
    cells: cellCount,
    drawings: drawings.length,
    straddling,
    undecided,
  };
  if (args.dryRun) {
    return result;
  }
  if (undecided.length > 0) {
    throw new Error(`どの升のものか決められない図形が ${undecided.length} 個あるので、動かさない`);
  }
  for (const node of moving.concat(drawings)) {
    node.x += CELL_W;
  }
  result.painted = await paintGuideCells(page); // 升目が 1 つずれたので、右半分の升の色が入れ替わる
  if (typeof figma.commitUndo === "function") {
    figma.commitUndo(); // ページ 1 枚ぶんを、Figma の取り消し 1 回ぶんにする
  }
  return result;
}

// 消す。ガイドを作り直すために、この道具が作ったガイドの組だけが入っているページを消す。
// ページの直下が「追加ガイド（…）」と「お手本文字（…）」だけで、その中身が `字 U+XXXX` の升とお手本だけのときに限る。
// それ以外のレイヤーが 1 つでもあれば消さない (ユーザーが描いた字や、まとめ直したグループがあるということ)。
// args: { page }
async function removeGuidePage(args) {
  const page = await findPage(args.page);
  if (page.name === TEMPLATE.page) {
    throw new Error("雛形のページは消さない");
  }
  const cellName = /^. U\+[0-9A-F]+$/u;
  const allNamedAsCells = (nodes) => nodes.every((n) => cellName.test(n.name));
  const removed = [];
  for (const node of page.children) {
    let ours = false;
    if (node.type === "GROUP" && node.name.startsWith("追加ガイド（")) {
      ours = node.children.every((row) => row.type === "GROUP" && allNamedAsCells(row.children));
    } else if (node.type === "GROUP" && node.name.startsWith("お手本文字（")) {
      ours = node.children.every((n) => n.type === "TEXT") && allNamedAsCells(node.children);
    }
    if (!ours) {
      throw new Error(`「${node.name}」はこの道具が作ったガイドの組ではないので、ページを消さない`);
    }
    removed.push(node.name);
  }
  if (figma.currentPage === page) {
    await figma.setCurrentPageAsync(await findPage(TEMPLATE.page));
  }
  page.remove();
  if (typeof figma.commitUndo === "function") {
    figma.commitUndo();
  }
  return { page: args.page, removed };
}

// 読むだけ。レイヤーを PNG か SVG にして返す。
// SVG はレイヤー名を id 属性に入れる (書き出しパネルの「Include "id" attribute」と同じ)。
// 取り込みツール (かな取り込みツール) にそのまま渡せる。
// args: { id, format: "PNG" | "SVG", scale }
async function snapshot(args) {
  const node = await figma.getNodeByIdAsync(args.id);
  if (!node) {
    throw new Error(`ノード ${args.id} が無い`);
  }
  let settings = { format: "PNG", constraint: { type: "SCALE", value: args.scale || 1 } };
  if (args.format === "SVG") {
    settings = { format: "SVG", svgIdAttribute: true };
  }
  const bytes = await node.exportAsync(settings);
  return { name: node.name, width: node.width, height: node.height, base64: figma.base64Encode(bytes) };
}
