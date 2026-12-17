const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const { runInNewContext } = require("node:vm");

const script = readFileSync(resolve(__dirname, "../copy.js"), "utf8");

function fixture(clipboard) {
  const actions = [];
  const area = { value: "󲽁\n本文", focus: () => actions.push("focus"), select: () => actions.push("select") };
  const button = { textContent: "コピー" };
  const timers = [];
  const copy = runInNewContext(script + "\ncopyAll", {
    document: { getElementById: () => area },
    navigator: { clipboard },
    setTimeout: (callback, delay) => timers.push({ callback, delay }),
  });
  return { actions, area, button, timers, click: () => copy(button) };
}

test("クリップボード機能がない場合は入力欄へ戻って全選択する", async () => {
  const f = fixture(undefined);
  await f.click();
  assert.deepEqual(f.actions, ["focus", "select"]);
  assert.equal(f.button.textContent, "コピー");
});

test("書き込みを拒否された場合も入力欄へ戻って全選択する", async () => {
  const f = fixture({ writeText: async () => { throw new Error("denied"); } });
  await f.click();
  await new Promise(setImmediate);
  assert.deepEqual(f.actions, ["focus", "select"]);
  assert.equal(f.button.textContent, "コピー");
});

test("書き込みに成功したときは入力内容を変えず、完了を表示する", async () => {
  let written;
  const clipboard = { async writeText(text) {
    assert.equal(this, clipboard);
    written = text;
  } };
  const f = fixture(clipboard);
  await f.click();
  assert.equal(written, "󲽁\n本文");
  assert.deepEqual(f.actions, []);
  assert.equal(f.button.textContent, "コピーしました");
  assert.equal(f.timers.length, 1);
  assert.equal(f.timers[0].delay, 1500);
  f.timers[0].callback();
  assert.equal(f.button.textContent, "コピー");
});
