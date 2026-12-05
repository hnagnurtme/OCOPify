#!/usr/bin/env python3
"""Sinh các bảng cơ học cho SD-35 (thống kê + danh mục FK) từ schema-catalog.json.
Dùng:  python3 reports/tools/gen_sd35_tables.py  -> in markdown ra stdout (hoặc --out file)."""
import json, collections, sys, pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
cat = json.load(open(R/'schema/schema-catalog.json'))
groups = json.load(open(R/'tools/groups.json'))['groups']
dom = {t: i for i, g in enumerate(groups) for t in g['tables']}
DEL = {'a': 'NO ACTION', 'r': 'RESTRICT', 'c': 'CASCADE', 'n': 'SET NULL', 'd': 'SET DEFAULT'}
T = {t['name']: t for t in cat}
order = [t for g in groups for t in g['tables']]

def unique_cols(t):
    """Tập cột đơn lẻ có UNIQUE/PK (constraint u/p 1 cột hoặc unique index 1 cột không partial)."""
    s = set()
    for c in t['constraints']:
        if c['type'] in 'pu' and len(c['cols']) == 1: s.add(c['cols'][0])
    for ix in t['indexes']:  # UNIQUE INDEX 1 cột, không partial (WHERE)
        m = re.search(r'CREATE UNIQUE INDEX \S+ ON \S+ USING btree \((\w+)\)$', ix['def'])
        if m: s.add(m.group(1))
    return s

def partial_unique_cols(t):
    """Cột đơn lẻ có UNIQUE INDEX partial (WHERE ...): 1-1 có điều kiện."""
    s = set()
    for ix in t['indexes']:
        m = re.search(r'CREATE UNIQUE INDEX \S+ ON \S+ USING btree \((\w+)\) WHERE', ix['def'])
        if m: s.add(m.group(1))
    return s

def coltuple(cs): return cs[0] if len(cs) == 1 else '(' + ', '.join(cs) + ')'

fks = []
for name in order:
    t = T[name]; nn = {c['name']: c['not_null'] for c in t['columns']}
    uq = unique_cols(t); pq = partial_unique_cols(t)
    for c in t['constraints']:
        if c['type'] != 'f': continue
        null = 'NOT NULL' if all(nn[x] for x in c['cols']) else 'NULL'
        rel = '1-n'
        if len(c['cols']) == 1 and c['cols'][0] in uq: rel = '1-1'
        elif len(c['cols']) == 1 and c['cols'][0] in pq: rel = '1-1*'
        fks.append(dict(child=name, cols=c['cols'], parent=c['ref_table'], pcols=c['ref_cols'],
                        null=null, od=DEL[c['on_delete']], ou=DEL[c['on_update']], rel=rel))

out = []
w = out.append
# thống kê miền
fk_by_dom = collections.Counter(dom[f['child']] for f in fks)
w('| # | Miền | Số bảng | Số cột | FK xuất phát | Hình | Màu |')
w('| :-: | :-- | :-: | :-: | :-: | :-- | :-: |')
for i, g in enumerate(groups):
    nc = sum(len(T[t]['columns']) for t in g['tables'])
    w(f"| {i+1} | {g['title'].split(' — ',1)[1]} | {len(g['tables'])} | {nc} | {fk_by_dom[i]} | {g['code']} | `{g['color']}` |")
w(f"| | **Tổng** | **{len(order)}** | **{sum(len(t['columns']) for t in cat)}** | **{len(fks)}** | SD-35 | |")
out.append('\n<!--SPLIT-->\n')
od = collections.Counter(f['od'] for f in fks)
w('| ON DELETE | Số FK | Tỷ lệ |'); w('| :-- | :-: | :-: |')
for k in ['CASCADE', 'RESTRICT', 'SET NULL', 'NO ACTION', 'SET DEFAULT']:
    if od[k]: w(f'| {k} | {od[k]} | {od[k]*100/len(fks):.1f}% |')
w(f'| **Tổng** | **{len(fks)}** | 100% |')
out.append('\n<!--SPLIT-->\n')
ou = collections.Counter(f['ou'] for f in fks)
w('| ON UPDATE | Số FK |'); w('| :-- | :-: |')
for k, v in ou.items(): w(f'| {k} | {v} |')
out.append('\n<!--SPLIT-->\n')
rel = collections.Counter(f['rel'] for f in fks); nl = collections.Counter(f['null'] for f in fks)
w('| Thuộc tính | Giá trị | Số FK |'); w('| :-- | :-- | :-: |')
for k, v in rel.items(): w(f'| Quan hệ | {k} | {v} |')
for k, v in nl.items(): w(f'| Tính chất cột FK | {k} | {v} |')
out.append('\n<!--SPLIT-->\n')
# ON DELETE x miền con
w('| Miền (bảng con) | CASCADE | RESTRICT | SET NULL | NO ACTION | Tổng |'); w('| :-- | :-: | :-: | :-: | :-: | :-: |')
for i, g in enumerate(groups):
    c = collections.Counter(f['od'] for f in fks if dom[f['child']] == i)
    w(f"| {i+1}. {g['code']} | {c['CASCADE']} | {c['RESTRICT']} | {c['SET NULL']} | {c['NO ACTION']} | {sum(c.values())} |")
out.append('\n<!--SPLIT-->\n')
# danh mục FK
w('| # | Bảng con.cột | → Bảng cha.cột | NULL? | ON DELETE | ON UPDATE | Quan hệ |')
w('| :-: | :-- | :-- | :-: | :-: | :-: | :-: |')
cur = None
for n, f in enumerate(fks, 1):
    w(f"| {n} | `{f['child']}.{coltuple(f['cols'])}` | `{f['parent']}.{coltuple(f['pcols'])}` | {f['null']} | {f['od']} | {f['ou']} | {f['rel']} |")
text = '\n'.join(out)
if '--out' in sys.argv: pathlib.Path(sys.argv[sys.argv.index('--out')+1]).write_text(text)
else: print(text)
