# -*- coding: utf-8 -*-
"""漢字の収録の進み具合を出す。

  python kanji_progress.py                       … 漢字とフォント全体の、1 日あたりの平均作字数
  python kanji_progress.py <試し切りのフォルダ>  … 描いてある字を段と突き合わせ、切り出す字の並びを出す

収録した漢字は グリフsvg/漢字/<組>/manifest.json から、組と段の並びは ../kanji_sets.js から読む。
フォント全体の字数は ../asteain.ttf の、文字コードが付いていて輪郭のある字形の数。
試し切りのフォルダは、latin_group_route.py に字を挙げずに出したもの。

平均は「字数 ÷ 開始日からの経過日数」。経過日数に開始日は数えない (2026-12-11 なら 13 日)。
漢字の開始日は Figma に漢字のガイドを置いた日。フォントの開始日は、紋章のために Figma で
デーレ文字を描き、最初の asteain.sfd を作った日。どれもユーザーが決めた数え方。
"""
import datetime
import json
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

漢字の開始日 = datetime.date(2026, 11, 28)
フォントの開始日 = datetime.date(2024, 3, 2)
ROOT = Path(__file__).resolve().parent.parent
図面 = ROOT / "グリフsvg" / "漢字"


def 組の一覧():
    """kanji_sets.js → [(組の名前, [段の字の並び, …])]"""
    text = (ROOT / "kanji_sets.js").read_text(encoding="utf-8")
    rows = [line.strip().rstrip(",") for line in text.splitlines() if line.startswith("  {")]
    return [(row["名前"], row["段"]) for row in map(json.loads, rows)]


def フォルダの字(folder):
    manifest = folder / "manifest.json"
    if not manifest.exists():
        return set()
    return {chr(entry["cp"]) for entry in json.loads(manifest.read_text(encoding="utf-8"))}


def フォントの字数():
    font = TTFont(ROOT / "asteain.ttf")
    glyf = font["glyf"]
    return sum(1 for name in font.getBestCmap().values() if glyf[name].numberOfContours != 0)


def 平均の行(名前, 字数, 開始日):
    日数 = (datetime.date.today() - 開始日).days
    print(f"{名前} {字数} 字 / {開始日} から {日数} 日 / 1 日あたり {字数 / 日数:.1f} 字")


def 平均を出す():
    平均の行("収録した漢字", sum(len(フォルダの字(folder)) for folder in 図面.iterdir()), 漢字の開始日)
    平均の行("フォント全体", フォントの字数(), フォントの開始日)


def 段と突き合わせる(試し切り):
    描いた字 = フォルダの字(試し切り)
    for 名前, 段の一覧 in 組の一覧():
        収録済み = フォルダの字(図面 / 名前)
        切り出す字 = []
        新しい段がある = False
        for 番号, 段 in enumerate(段の一覧, 1):
            新しい字 = [字 for 字 in 段 if 字 in 描いた字 and 字 not in 収録済み]
            まだの字 = [字 for 字 in 段 if 字 not in 描いた字 and 字 not in 収録済み]
            切り出す字 += [字 for 字 in 段 if 字 in 収録済み]
            if not 新しい字:
                continue
            if まだの字:
                print(f"{名前} {番号} 段: 描きかけ {''.join(新しい字)} (まだ {''.join(まだの字)})")
                continue
            print(f"{名前} {番号} 段: そろった {''.join(新しい字)} ({len(新しい字)} 字)")
            切り出す字 += 新しい字
            新しい段がある = True
        消えた字 = 収録済み - 描いた字
        if 収録済み & 描いた字 and 消えた字:
            print(f"!! {名前}: 収録済みなのに図面に無い字 {''.join(sorted(消えた字))}")
        if 新しい段がある or 収録済み & 描いた字:
            print(f"切り出す字 [{名前}] {' '.join(切り出す字)}")


if len(sys.argv) > 1:
    段と突き合わせる(Path(sys.argv[1]))
else:
    平均を出す()
