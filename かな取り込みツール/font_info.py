"""ffpython で実行。asteain フォントのメタデータ (版・制作者・URL・説明など) を設定し、
sfd を保存して ttf / woff を書き出す。

usage: ffpython font_info.py <in.sfd> <版 (例 2.9.6)>

版の上げ方と過去の版の表は、リポジトリ直下の フォントの版.md にある。
kana_import.py も、取り込みの最後に sfd の今の版のままでこの書き出しを通す。
FontForge は、取り込んだ直後の sfd と開き直して保存した sfd とで書き方が違い
(Flags の H と点の番号)、3 万行ほどの差分が行き来するので、保存はいつもここを通す。
版の数字は 4 か所に、次の規則で書く。
- name の 5 番と WOFF の XML: そのまま「2.9.6」
- head の fontRevision (16.16 の固定小数): 大 + 中/100 + 小/10000 → 2.0906
- WOFF の版 (整数 2 つ): 大 と 中×100+小 → 2 と 906
"""
import os
import sys

import fontforge

import unicode_ranges

制作者 = "asteain-ninia"
サイト = "https://asteain-ninia.github.io/asteain_keyboard/"
初版の年 = 2024
最新の年 = 2026
説明_日本語 = (
    "asteain式人工言語統一フォント。"
    "人工言語の文字 (新体アソーグ文字・新笈霜語の文字・ザイロ文字・デーレ文字・幻字) と、"
    "ひらがな・カタカナ・ラテン文字・漢字の一部を収める。"
)
説明_英語 = (
    "asteain unified constructed-language font. "
    "Contains several constructed scripts, plus hiragana, katakana, Latin letters and some kanji."
)
ライセンスのURL = "https://opensource.org/license/mit"
# MIT の本文。著作権の行は「Copyright (c) 年, 制作者」を前に付けて name の 13 番に入れる。
MITの本文 = (
    "Permission is hereby granted, free of charge, to any person obtaining a copy "
    "of this software and associated documentation files (the \"Software\"), to deal "
    "in the Software without restriction, including without limitation the rights "
    "to use, copy, modify, merge, publish, distribute, sublicense, and/or sell "
    "copies of the Software, and to permit persons to whom the Software is "
    "furnished to do so, subject to the following conditions:\n\n"
    "The above copyright notice and this permission notice shall be included in all "
    "copies or substantial portions of the Software.\n\n"
    "THE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR "
    "IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, "
    "FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE "
    "AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER "
    "LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, "
    "OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE "
    "SOFTWARE."
)
日本語の名前 = "asteain式人工言語統一フォント"
# 見本の文は、トップページ (index.html) の ASCII とかなの区分の例文
見本_英語 = "THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG. the quick brown fox jumps over the lazy dog."
見本_日本語 = (
    "かなくみあわせ　ほねおれそ　もしやちえに　ひらけぬゆめへ　つまり　このいろは　うたをよむ　さんぷるてきすと\n"
    "カナクミアワセ　ホネオレソ　モシヤチエニ　ヒラケヌユメヘ　ツマリ　コノイロハ　ウタヲヨム　サンプルテキスト"
)
# 文字コードの宣言 (OS/2 の ulCodePageRange1) は、ラテン1 (0 番) と日本語 (17 番)
コードページ = ((1 << 0) | (1 << 17), 0)
英語 = "English (US)"
日本語 = "Japanese"


def 収録範囲を計算する(font):
    """収録している字から、OS/2 の Unicode 範囲の宣言 (32 ビットの数 4 つ) を計算する。"""
    符号位置 = set()
    for g in font.glyphs():
        if g.unicode >= 0:
            符号位置.add(g.unicode)
        for 別の符号位置, _, _ in g.altuni or ():
            符号位置.add(別の符号位置)
    区分 = set()
    for 始まり, 終わり, 番号 in unicode_ranges.区分の表:
        if any(始まり <= 位置 <= 終わり for 位置 in 符号位置):
            区分.add(番号)
    # 57 番は BMP の外の字を 1 つでも収録していることを表す
    if any(位置 >= 0x10000 for 位置 in 符号位置):
        区分.add(57)
    宣言 = [0, 0, 0, 0]
    for 番号 in 区分:
        宣言[番号 // 32] |= 1 << (番号 % 32)
    return tuple(宣言)


def 版を分ける(版):
    部分 = [int(数) for 数 in 版.split(".")]
    while len(部分) < 3:
        部分.append(0)
    return 部分


def woff_metadata(版, 著作権):
    return "\n".join([
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<metadata version="1.0">',
        '  <uniqueid id="io.github.asteain-ninia.asteain.%s"/>' % 版,
        '  <vendor name="%s" url="%s"/>' % (制作者, サイト),
        "  <credits>",
        '    <credit name="%s" url="%s" role="design"/>' % (制作者, サイト),
        "  </credits>",
        "  <description>",
        '    <text lang="ja">%s</text>' % 説明_日本語,
        '    <text lang="en">%s</text>' % 説明_英語,
        "  </description>",
        '  <license url="%s" id="MIT">' % ライセンスのURL,
        '    <text lang="en">MIT License</text>',
        "  </license>",
        "  <copyright>",
        '    <text lang="en">%s</text>' % 著作権,
        "  </copyright>",
        "</metadata>",
    ])


def メタデータを入れて書き出す(sfd, 版):
    """sfd を開き直してメタデータを入れ、sfd を保存して同じフォルダに ttf / woff を書き出す。"""
    大, 中, 小 = 版を分ける(版)
    著作権 = "Copyright (c) %d-%d, %s" % (初版の年, 最新の年, 制作者)

    font = fontforge.open(sfd)
    font.version = 版
    font.sfntRevision = 大 + 中 / 100 + 小 / 10000
    font.woffMajor = 大
    font.woffMinor = 中 * 100 + 小
    font.copyright = 著作権
    font.os2_vendor = "NONE"
    font.os2_unicoderanges = 収録範囲を計算する(font)
    font.os2_codepages = コードページ
    font.woffMetadata = woff_metadata(版, 著作権)

    # 以前の LangName (版が「Version 001.000」のまま固まっていた) を消してから書き直す
    for 言語, 項目, _ in font.sfnt_names:
        font.appendSFNTName(言語, 項目, "")
    font.appendSFNTName(英語, "Copyright", 著作権)
    font.appendSFNTName(英語, "Family", "asteain")
    font.appendSFNTName(英語, "SubFamily", "Regular")
    font.appendSFNTName(英語, "UniqueID", "%s: asteain: %s" % (制作者, 版))
    font.appendSFNTName(英語, "Fullname", "asteain")
    font.appendSFNTName(英語, "Version", "Version %s" % 版)
    font.appendSFNTName(英語, "PostScriptName", "asteain")
    font.appendSFNTName(英語, "Manufacturer", 制作者)
    font.appendSFNTName(英語, "Designer", 制作者)
    font.appendSFNTName(英語, "Descriptor", 説明_英語)
    font.appendSFNTName(英語, "Vendor URL", サイト)
    font.appendSFNTName(英語, "Designer URL", サイト)
    font.appendSFNTName(英語, "License", "MIT License\n\n%s\n\n%s" % (著作権, MITの本文))
    font.appendSFNTName(英語, "License URL", ライセンスのURL)
    font.appendSFNTName(英語, "Sample Text", 見本_英語)
    font.appendSFNTName(日本語, "Family", 日本語の名前)
    font.appendSFNTName(日本語, "SubFamily", "Regular")
    font.appendSFNTName(日本語, "Fullname", 日本語の名前)
    font.appendSFNTName(日本語, "Descriptor", 説明_日本語)
    font.appendSFNTName(日本語, "Sample Text", 見本_日本語)

    出力先 = os.path.dirname(sfd)
    名前 = os.path.splitext(os.path.basename(sfd))[0]
    font.save(sfd)
    font.generate(os.path.join(出力先, 名前 + ".ttf"))
    font.generate(os.path.join(出力先, 名前 + ".woff"))
    font.close()
    print("version=%s -> %s / .ttf / .woff" % (版, sfd))


def main():
    メタデータを入れて書き出す(os.path.abspath(sys.argv[1]), sys.argv[2])


if __name__ == "__main__":
    main()
