// お手本付きガイドの字の組。1 行が 1 段で、段は 128 刻みで下へ積む。
// 升の名前は `字 U+XXXX` になり、取り込み (latin_group_route.py) がこの名前で字を同定する。
const range = (first, count) => Array.from({ length: count }, (_, i) => String.fromCodePoint(first + i));
const latin1Caps = range(0xC0, 31).filter(ch => ch !== '×');
const latin1Lower = range(0xDF, 33).filter(ch => ch !== '÷');

export const SETS = {
  'ラテン1補助': [
    { name: 'ラテン1・大文字1', chars: latin1Caps.slice(0, 26) },
    { name: 'ラテン1・大文字2', chars: latin1Caps.slice(26) },
    { name: 'ラテン1・小文字1', chars: latin1Lower.slice(0, 26) },
    { name: 'ラテン1・小文字2', chars: latin1Lower.slice(26) },
  ],
  // サイトの表題「asteain式人工言語統一フォント入力機」に出る漢字
  '漢字・表題': [
    { name: '漢字・表題', chars: [...'式人工言語統一入力機'] },
  ],
};

export const groupNames = setName => ({
  guide: `追加ガイド（${setName}）`,
  samples: `お手本文字（${setName}）`,
});
