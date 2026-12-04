#!/usr/bin/env python3
"""Remove the "Điều chỉnh so với bản cũ" section from report docs.

The report has a single version, so a section comparing it with an earlier
draft has no reader. Items that say something is still unclear in the code are
kept, under "Điểm chưa rõ trong mã nguồn".

Also adds the ERD reading note about hidden columns.

Usage: python3 reports/tools/strip_history.py reports/docs/SD-30.md [...]
The dict generators call this on their own output, so a rerun stays clean.
"""
import re
import sys

HEAD = re.compile(r'^## (\d+)\. Điều chỉnh so với bản cũ\n', re.M)
MARKERS = ('**Các điểm mã nguồn chưa làm rõ được**', '**Những điểm chưa rõ trong mã nguồn**',
           '**Chưa rõ.**', 'Chưa kiểm chứng:', 'Điểm còn chưa rõ trong mã nguồn:')


def unclear(sec):
    out, take = [], False
    for line in sec.splitlines():
        s = re.sub(r'^\d+\.\s+', '', line.strip())
        hit = next((m for m in MARKERS if s.startswith(m)), None)
        if hit:
            take = True
            rest = re.sub(r'^\([^)]*\)\s*:?\s*', '', s[len(hit):].strip(' :'))
            if rest:
                out.append(rest[0].upper() + rest[1:])
            continue
        if take and line.strip().startswith(('-', '*')) and not line.strip().startswith('**'):
            out.append(line.strip().lstrip('-* ').strip())
        elif take and line.strip():
            take = False
    return out


def strip(text):
    m = HEAD.search(text)
    if not m:
        return text
    nxt = re.search(r'^## ', text[m.end():], re.M)
    end = m.end() + nxt.start() if nxt else len(text)
    items = unclear(text[m.end():end])
    before = text[:m.start()]
    after = text[end:]
    if items:
        body = f'## {m.group(1)}. Điểm chưa rõ trong mã nguồn\n\n' + '\n'.join(f'- {i}' for i in items) + '\n\n'
        return before + body + after
    before = re.sub(r'\n---\s*\n*$', '\n', before.rstrip('\n') + '\n')
    return before.rstrip('\n') + '\n' + ('\n' + after if after else '')


NOTE = ("- Để hình gọn, mỗi bảng chỉ hiện cột khoá (`PK`, `FK`, `UQ`) và cột trạng thái/phân loại có ràng buộc "
        "`CHECK`. Dòng xám nghiêng \"+ N cột khác\" cuối bảng là số cột bị ẩn; đủ mọi cột xem ở mục 3.\n")


def add_erd_note(text):
    """ERD images (gen_erd.py) hide non-key columns; say so in the reading guide."""
    if '+ N cột khác' in text:
        return text
    m = re.search(r'^- H[ộo]p (màu xám|nét đứt).*\n', text, re.M)
    return text[:m.end()] + NOTE + text[m.end():] if m else text


if __name__ == '__main__':
    for p in sys.argv[1:]:
        t = open(p, encoding='utf-8').read()
        open(p, 'w', encoding='utf-8').write(add_erd_note(strip(t)))
