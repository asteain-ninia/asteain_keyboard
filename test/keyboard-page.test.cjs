const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { runInNewContext } = require("node:vm");

const source = readFileSync(join(__dirname, "../keyboard_controls.js"), "utf8");

function page(value, pos, direction, shift = false) {
  const textarea = {
    value,
    selectionStart: pos,
    selectionEnd: pos,
    focus() {},
    setSelectionRange(start, end, dir) {
      this.result = [start, end, dir];
    },
  };
  const context = {
    document: { getElementById: () => textarea },
    isKeyboardShiftActive: () => shift,
    consumeKeyboardShift() {},
  };
  runInNewContext(source, context);
  context.pageMove(direction);
  return textarea.result;
}

const text = "😀あい\na\n\nb\nc\nあ😀い";

test("PageDown / PageUp は途中に短い行や空行があっても元の列を保つ", () => {
  // どちらの行も2文字目の直後。選択位置は UTF-16 単位。
  assert.deepEqual(page(text, 3, "down"), [15, 15, undefined]);
  assert.deepEqual(page(text, 15, "up"), [3, 3, undefined]);
  assert.deepEqual(page(text, 3, "down", true), [3, 15, "forward"]);
  assert.deepEqual(page(text, 15, "up", true), [3, 15, "backward"]);
});

test("移動先が短ければその行末、5行進めなければ文頭・文末で止まる", () => {
  const short = "abc\n\n\n\n\nx";
  assert.deepEqual(page(short, 2, "down"), [9, 9, undefined]);
  assert.deepEqual(page(text, 3, "up"), [0, 0, undefined]);
  assert.deepEqual(page(text, 15, "down"), [16, 16, undefined]);
});
