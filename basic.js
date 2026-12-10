const textarea = document.getElementById("textarea");
const buttons = document.querySelectorAll(".button");

// 画面上のキーボードだけで入力するモード（スマホ表示など）かどうか。
// このモードではOSのソフトウェアキーボードを出さずにフォーカスを戻す必要があり、
// その手当てはページ側が window.kbFocusTextarea として差し込む。
function isCustomInputMode() {
  return document.documentElement.dataset.kbInput === "custom";
}

function refocusTextarea() {
  if (isCustomInputMode() && typeof window.kbFocusTextarea === "function") {
    window.kbFocusTextarea();
    return;
  }
  textarea.focus();
}

// ボタンを押してもフォーカスを入力欄に残す。mousedown の既定動作（ボタンへのフォーカス移動）を止める。
// 入力欄の blur でフォーカスを奪い返す方式は採らない。Tab でリンクやボタンへ移れなくなるため。
// カスタム入力モードは、ページ側の kbFocusTextarea がフォーカスの当て方を受け持つので触らない。
document.addEventListener("mousedown", (event) => {
  if (isCustomInputMode()) {
    return;
  }
  if (event.target.closest("button")) {
    event.preventDefault();
  }
});

buttons.forEach((button) => {
  button.addEventListener("click", () => {
    // 入力文字はキーの刻印 (textContent) そのもの。刻印と入力文字が違うキー
    // (space・Enter・Tab) だけ value 属性に入力文字を持つ。
    // ここで読んだ文字を insertLogic に渡す。insertLogic の中で刻印を読み直さないこと
    // (かな文字の space は insertLogic 中の Shift 消費で value が描き直されるため)。
    let insertChar = button.textContent;
    if (button.value) {
      insertChar = button.value;
    }
    const hadSelection = textarea.selectionStart !== textarea.selectionEnd;
    const value1 = textarea.value.substr(0, textarea.selectionStart);
    const value2 = textarea.value.substr(textarea.selectionEnd);

    // insertLogic はページ側が必ず定義する契約 (value1 + 挿入文字列を返す)。
    const firstHalf = insertLogic(value1, insertChar, button);

    // 上書き (Insert) モードを持つページ (keyboard_controls.js) は overtypeRemainder を定義し、
    // 今回確定した文字数ぶんキャレット後ろを消した value2 を返す。無いページはそのまま挿入。
    let secondHalf = value2;
    if (typeof overtypeRemainder === "function") {
      secondHalf = overtypeRemainder(value1, firstHalf, value2, hadSelection);
    }
    textarea.value = firstHalf + secondHalf;

    textarea.selectionStart = textarea.selectionEnd = firstHalf.length;
    refocusTextarea(); // テキストエリアにフォーカスを当てる
  });
});

function toggleTextOrientation() {
  const textArea = document.getElementById("textarea");
  const vertical = textArea.classList.toggle("vertical-text");
  const button = document.getElementById("toggleVrtAndHoriz");
  if (vertical) {
    button.textContent = "横書き切り替え";
  } else {
    button.textContent = "縦書き切り替え";
  }
}

// キャレット位置に文字列を挿入する (ボタン経由でない挿入用。かな文字の単独濁点など)。
function insertTextAtCaret(text) {
  const value1 = textarea.value.substr(0, textarea.selectionStart);
  const value2 = textarea.value.substr(textarea.selectionEnd);
  textarea.value = value1 + text + value2;
  textarea.selectionStart = textarea.selectionEnd = value1.length + text.length;
  refocusTextarea();
}

function backspace() {
  const value1 = textarea.value.substr(0, textarea.selectionStart);
  const value2 = textarea.value.substr(textarea.selectionEnd);

  // 範囲選択中は選択範囲だけを消し、キャレットを選択の先頭に置く。
  if (textarea.selectionStart !== textarea.selectionEnd) {
    textarea.value = value1 + value2;
    textarea.selectionStart = textarea.selectionEnd = value1.length;
    refocusTextarea();
    return;
  }

  // 先頭では消す文字がない (キャレットを負の位置に置くと末尾へ飛んでしまう)。
  if (value1.length === 0) {
    refocusTextarea();
    return;
  }

  // 末尾がサロゲートペアを使う文字なら2単位まとめて消す。
  const code = value1.charCodeAt(value1.length - 1);
  let dropLength = 1;
  if (code >= 0xd800 && code <= 0xdfff) {
    dropLength = 2;
  }

  textarea.value = value1.slice(0, -dropLength) + value2;
  textarea.selectionStart = textarea.selectionEnd = value1.length - dropLength;
  refocusTextarea();
}
