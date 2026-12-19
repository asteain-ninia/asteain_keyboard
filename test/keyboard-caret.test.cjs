const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { createContext, runInContext } = require("node:vm");

const controls = readFileSync(resolve(__dirname, "../keyboard_controls.js"), "utf8");

function keyboard(value, pos) {
  const area = {
    value,
    selectionStart: pos,
    selectionEnd: pos,
    focus() {},
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
  };
  const context = createContext({
    document: { getElementById: () => area },
    isKeyboardShiftActive: () => false,
  });
  runInContext(controls, context);
  return (key) => {
    runInContext(key, context);
    assert.equal(area.selectionStart, area.selectionEnd);
    return area.selectionStart;
  };
}

test("先頭が空行でも Home は先頭行の中に留まる", () => {
  assert.equal(keyboard("\n本文", 0)("moveHome()"), 0);
});

test("先頭の空行から ↓ で次の行へ進む", () => {
  assert.equal(keyboard("\n\n本文", 0)('moveCaret("down")'), 1);
});

test("2 行目から ↑ で先頭の空行へ戻る", () => {
  assert.equal(keyboard("\n本文", 2)('moveCaret("up")'), 0);
});

test("途中の空行やサロゲートペアでも列を数える", () => {
  const move = keyboard("𠀀文\n\n字", 2);
  assert.equal(move('moveCaret("down")'), 4);
  assert.equal(move('moveCaret("down")'), 5);
  assert.equal(move('moveCaret("up")'), 4);
});
