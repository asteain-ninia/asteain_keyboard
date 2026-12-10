// コピーボタン。入力欄の中身をそのままクリップボードへ写す。
// basic.js が上の階層に const textarea を置くので、ここでは同じ名前を上の階層に作らない
// (同じ名前を 2 つの script で宣言すると、後から読んだほうが丸ごと動かなくなる)。
function copyAll(button) {
  const area = document.getElementById("textarea");
  navigator.clipboard
    .writeText(area.value)
    .then(() => {
      button.textContent = "コピーしました";
      setTimeout(() => {
        button.textContent = "コピー";
      }, 1500);
    })
    .catch(() => {
      // クリップボードを使えない環境では、全体を選んで手でコピーしてもらう
      area.select();
    });
}
