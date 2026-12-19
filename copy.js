// コピーボタン。入力欄の中身をそのままクリップボードへ写す。
// basic.js が上の階層に const textarea を置くので、ここでは同じ名前を上の階層に作らない
// (同じ名前を 2 つの script で宣言すると、後から読んだほうが丸ごと動かなくなる)。
async function copyAll(button) {
  const area = document.getElementById("textarea");
  try {
    await navigator.clipboard.writeText(area.value);
  } catch {
    // API がない場合も、書き込みを拒否された場合も手でコピーできるようにする。
    area.focus();
    area.select();
    return;
  }

  button.textContent = "コピーしました";
  setTimeout(() => {
    button.textContent = "コピー";
  }, 1500);
}
