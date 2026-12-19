---
name: kanji-import
description: Figma で描いた漢字を asteain フォントに取り込み、版を上げてコミットし、漢字作りを始めてからと、フォントを作り始めてからの 1 日あたりの平均作字数を報告する。「漢字が 1 行できた」「漢字のグリフができました」「漢字を取り込んで」「漢字をフォントに入れて」「描き直した漢字を反映して」で使う。「漢字のペースは?」のように平均だけを聞かれたときも使う。
---

# 漢字の取り込み

Figma の漢字のページから、描き終わった段を切り出してフォントに入れる。
道具の詳しい説明と罠は `かな取り込みツール/README.md` の「漢字のページの取り込み」にある。

平均だけを聞かれたら、手順 6 の `kanji_progress.py` だけを動かして答える。

コマンドは Bash ツールで、`かな取り込みツール` フォルダの中で動かす。`$S` は scratchpad のパス (`C:/…` の形)。

## 1. 図面を取る

`node ../figma代行/send.mjs status` で代行プラグインがつながっているか見る。

- サーバーが動いていなければ、`node ../figma代行/server.mjs` を裏で立てる。
- `connected` が false なら、Figma の「フォント作成」で Plugins → Development →「代行の橋渡し」を
  実行してもらうよう USER に頼む。頼んだら `node ../figma代行/send.mjs wait` を裏で回して待つ。

ページの ID は `{"page":"漢字"}` を書いた JSON を `send.mjs inspect` に渡して読む。
特別枠 (表題・サイト) は「漢字」ページ、その先は「漢字・1年」のような組ごとのページにある。

```sh
node ../figma代行/send.mjs snapshot "<ページの ID>" $S/kanji.svg
cp ../asteain.sfd $S/before.sfd
```

## 2. 試し切りをして、描いてある段を確かめる

```sh
~/.claude/bin/py8 latin_group_route.py $S/kanji.svg $S/trial | grep -v 未描画
~/.claude/bin/py8 kanji_progress.py $S/trial
```

- `そろった` の段だけを取り込む。`切り出す字 [組]` の行が、次の手順に渡す字の並びになる。
- `描きかけ` の段は取り込まず、報告に書く。USER がその段を「できた」と言っていたら、足りない字を挙げて聞く。
- `!!` の行が出たら、先に原因を調べる。

## 3. 切り出す

`切り出す字` の行が出た組を、すべて切り出す (描き直しを拾うため、新しい字が無い組も出す)。

```sh
~/.claude/bin/py8 latin_group_route.py $S/kanji.svg "../グリフsvg/漢字/<組>" <切り出す字の並び>
git -c core.quotepath=false status --short ../グリフsvg/漢字
```

`M` の付いた SVG が、描き直した字である。

## 4. フォントに入れて、版を上げる

```sh
FF="/c/Program Files/FontForgeBuilds/bin/ffpython.exe"
PYTHONIOENCODING=utf-8 "$FF" kana_import.py ../asteain.sfd "../グリフsvg/かなもじ" .. asteain family "../グリフsvg/ラテン文字/ASCII" "../グリフsvg/ラテン文字/ラテン1補助" ../グリフsvg/漢字/*/
PYTHONIOENCODING=utf-8 "$FF" font_info.py ../asteain.sfd <新しい版>
```

版の決め方は `フォントの版.md` にある。漢字を足したときと描き直したときは、小の数を 1 つ上げる。
`フォントの版.md` の表に今回の版の行を足し、コミットの欄は `(この版)` と書く。
前の行の `(この版)` は、その版のコミットのハッシュに書き換える (コミットの前に `git log -1 --format=%h -- ../asteain.woff` で分かる)。

## 5. 確かめて、コミットする

```sh
~/.claude/bin/py8 compare_sfd.py $S/before.sfd ../asteain.sfd
PYTHONIOENCODING=utf-8 "$FF" verify_font.py ../asteain.ttf
```

`追加` が新しい字と、`変更` が手順 3 の `M` の字と一致し、`削除` が 0 であることを見る。

コミットは main に直接積む。入れるのは asteain.sfd / .ttf / .woff、font_coverage.js、グリフsvg/漢字、フォントの版.md。
題名は「サイトの組の「ほか」の 2 段目の漢字 20 字 (作〜感) を収録する」の形にする。

## 6. 報告する

```sh
~/.claude/bin/py8 kanji_progress.py
```

- **1 日あたりの平均作字数** (毎回必ず出す)。漢字 (2026-11-28 から) とフォント全体 (2024-03-02 から) の 2 つを、字数と日数を添えて出す。
- 新しく入れた字と、描き直しを反映した字。
- 描きかけの段があれば、まだの字。
- フォントの版。次に描く段の、頭の 3 字。

終わったら、自分で立てた橋渡しサーバーを止める。
