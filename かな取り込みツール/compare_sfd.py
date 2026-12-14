# -*- coding: utf-8 -*-
"""取り込みの前後の sfd を比べ、増えた字・消えた字・形の変わった字を出す。

usage: python compare_sfd.py <前の.sfd> <後の.sfd>
"""
import re
import sys
from pathlib import Path


def glyphs(path):
    """グリフ名 → (表示する字, 中身)。符号位置の行にはグリフの通し番号が入っていてずれるので、中身から除く"""
    text = Path(path).read_text(encoding="utf-8", errors="replace")
    found = {}
    for name, body in re.findall(r"StartChar: (\S+)\n(.*?)EndChar", text, re.S):
        label = name
        encoding = re.search(r"^Encoding: \d+ (\d+)", body, re.M)
        if encoding:
            label = chr(int(encoding.group(1)))
        found[name] = (label, re.sub(r"^Encoding: .*\n", "", body, flags=re.M))
    return found


before, after = glyphs(sys.argv[1]), glyphs(sys.argv[2])
added = [after[n][0] for n in after if n not in before]
removed = [before[n][0] for n in before if n not in after]
changed = [after[n][0] for n in after if n in before and after[n][1] != before[n][1]]
print(f"グリフ {len(before)} → {len(after)}")
print(f"追加 {len(added)}: {''.join(added)}")
print(f"削除 {len(removed)}: {' '.join(removed)}")
print(f"変更 {len(changed)}: {' '.join(changed)}")
