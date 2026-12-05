#!/usr/bin/env python3
"""Generate draw.io ERD diagrams from reports/schema/schema-catalog.json.

The catalog is dumped from a Postgres that ran every Drizzle migration, so the
diagram shows the database as it is, not as a document claims it is.

Notation: draw.io "Entity Relation" tables, crow's foot edges.
  PK side  : ERmandOne
  FK side  : ERmany (FK NOT NULL) or ERzeroToMany (FK nullable)

Usage: python3 reports/tools/gen_erd.py   (writes reports/drawio/SD-30..35.drawio)
"""
import json
import html
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CAT = {t["name"]: t for t in json.loads((ROOT / "schema/schema-catalog.json").read_text())}
GROUPS = json.loads((ROOT / "tools/groups.json").read_text())

TYPE_SHORT = {
    "timestamp with time zone": "timestamptz",
    "timestamp without time zone": "timestamp",
    "character varying": "varchar",
    "character": "char",
    "boolean": "bool",
    "integer": "int",
    "double precision": "float8",
}


def short_type(t: str) -> str:
    for k, v in TYPE_SHORT.items():
        if t.startswith(k):
            return v + t[len(k):]
    return t


def fks(t):
    return [c for c in (t["constraints"] or []) if c["type"] == "f"]


def pk_cols(t):
    for c in t["constraints"] or []:
        if c["type"] == "p":
            return set(c["cols"])
    return set()


def uq_cols(t):
    s = set()
    for c in t["constraints"] or []:
        if c["type"] == "u" and len(c["cols"]) == 1:
            s.add(c["cols"][0])
    for i in t["indexes"] or []:
        d = i["def"]
        if d.startswith("CREATE UNIQUE INDEX") and " WHERE " not in d:
            inner = d[d.rfind("(") + 1:d.rfind(")")]
            if "," not in inner and "(" not in inner:
                s.add(inner.strip())
    return s - pk_cols(t)


# ---------- draw.io emit ----------
ROW_H = 22
HEAD_H = 30
KEY_W = 34


class Doc:
    def __init__(self):
        self.cells = []
        self.n = 2

    def nid(self):
        self.n += 1
        return f"c{self.n}"

    def add(self, s):
        self.cells.append(s)


def esc(s):
    return html.escape(s, quote=True)


THEME = {
    "head": "#232F3E", "headFont": "#FFFFFF", "pk": "#FFF4E5", "fk": "#EAF2FF",
    "ext": "#F2F3F3", "extStroke": "#8D99A8", "stroke": "#5A6B7B",
}


def table(doc, t, x, y, w, cols, hidden, accent):
    pk = pk_cols(t)
    fkcols = {c for f in fks(t) for c in f["cols"]}
    uq = uq_cols(t)
    tid = doc.nid()
    nrows = len(cols) + (1 if hidden else 0)
    h = HEAD_H + ROW_H * nrows
    doc.add(
        f'<mxCell id="{tid}" value="{esc(t["name"])}" style="shape=table;startSize={HEAD_H};container=1;'
        f'collapsible=0;childLayout=tableLayout;fixedRows=1;rowLines=0;fontStyle=1;align=center;resizeLast=1;'
        f'html=1;fillColor={accent};fontColor=#FFFFFF;strokeColor={THEME["stroke"]};fontSize=13;'
        f'swimlaneFillColor=#FFFFFF;arcSize=4;rounded=1;" vertex="1" parent="1">'
        f'<mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
    rows = {}
    for i, c in enumerate(cols):
        name = c["name"]
        key = "PK" if name in pk else ("FK" if name in fkcols else ("UQ" if name in uq else ""))
        if name in pk and name in fkcols:
            key = "PF"
        fill = THEME["pk"] if key in ("PK", "PF") else (THEME["fk"] if key == "FK" else "none")
        rid = doc.nid()
        rows[name] = rid
        ry = HEAD_H + i * ROW_H
        doc.add(
            f'<mxCell id="{rid}" value="" style="shape=tableRow;horizontal=0;startSize=0;swimlaneHead=0;'
            f'swimlaneBody=0;fillColor={fill};collapsible=0;dropTarget=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;'
            f'top=0;left=0;right=0;bottom=0;strokeColor=none;" vertex="1" parent="{tid}">'
            f'<mxGeometry y="{ry}" width="{w}" height="{ROW_H}" as="geometry"/></mxCell>')
        kid = doc.nid()
        kstyle = "fontStyle=1;fontColor=#B45309;" if key in ("PK", "PF") else (
            "fontStyle=1;fontColor=#1D4ED8;" if key == "FK" else "fontColor=#6B7280;")
        doc.add(
            f'<mxCell id="{kid}" value="{key}" style="shape=partialRectangle;connectable=0;fillColor=none;top=0;left=0;'
            f'bottom=0;right=0;fontSize=10;overflow=hidden;html=1;{kstyle}" vertex="1" parent="{rid}">'
            f'<mxGeometry width="{KEY_W}" height="{ROW_H}" as="geometry"/></mxCell>')
        nid = doc.nid()
        nn = "" if c["not_null"] or key in ("PK", "PF") else "?"
        label = (f'<span style="color:#111827">{esc(name)}</span>'
                 f'<span style="color:#9CA3AF">{nn}</span>&nbsp;&nbsp;'
                 f'<span style="color:#6B7280;font-size:10px">{esc(short_type(c["type"]))}</span>')
        under = "fontStyle=4;" if key in ("PK", "PF") else ""
        doc.add(
            f'<mxCell id="{nid}" value="{esc(label)}" style="shape=partialRectangle;connectable=0;fillColor=none;top=0;'
            f'left=0;bottom=0;right=0;align=left;spacingLeft=6;fontSize=11;overflow=hidden;html=1;{under}" '
            f'vertex="1" parent="{rid}"><mxGeometry x="{KEY_W}" width="{w - KEY_W}" height="{ROW_H}" as="geometry"/></mxCell>')
    if hidden:
        rid = doc.nid()
        doc.add(f'<mxCell id="{rid}" value="+ {hidden} cột khác (xem từ điển dữ liệu)" style="text;html=1;align=left;'
                f'spacingLeft={KEY_W + 6};fontSize=10;fontStyle=2;fontColor=#9CA3AF;" vertex="1" parent="{tid}">'
                f'<mxGeometry y="{HEAD_H + len(cols) * ROW_H}" width="{w}" height="{ROW_H}" as="geometry"/></mxCell>')
    return tid, rows, h


def ext_table(doc, name, x, y, w):
    tid = doc.nid()
    doc.add(
        f'<mxCell id="{tid}" value="{esc(name)}" style="rounded=1;arcSize=12;whiteSpace=wrap;html=1;'
        f'fillColor={THEME["ext"]};strokeColor={THEME["extStroke"]};dashed=1;fontColor=#374151;fontSize=12;fontStyle=2;'
        f'points=[[0,0.5],[1,0.5]];" vertex="1" parent="1">'
        f'<mxGeometry x="{x}" y="{y}" width="{w}" height="30" as="geometry"/></mxCell>')
    return tid


def edge(doc, child, parent, nullable, pts, exit_x, entry_x):
    """Edge drawn parent -> child: one (parent) at start, many at the child row."""
    end = "ERzeroToMany" if nullable else "ERmany"
    eid = doc.nid()
    style = (f"edgeStyle=none;html=1;endArrow={end};startArrow=ERmandOne;endFill=0;startFill=0;"
             f"strokeColor=#64748B;strokeWidth=1.1;rounded=1;arcSize=8;endSize=10;startSize=10;"
             f"exitX={exit_x};exitY=0.5;exitDx=0;exitDy=0;entryX={entry_x};entryY=0.5;entryDx=0;entryDy=0;")
    arr = "".join(f'<mxPoint x="{x:.1f}" y="{y:.1f}"/>' for x, y in pts)
    doc.add(f'<mxCell id="{eid}" style="{style}" edge="1" parent="1" source="{parent}" target="{child}">'
            f'<mxGeometry relative="1" as="geometry"><Array as="points">{arr}</Array></mxGeometry></mxCell>')


ACTOR_COLS = {"actor_id", "assigned_reviewer_id", "escalated_to", "author_user_id", "sender_user_id"}


def is_actor_fk(col, ref):
    return ref == "users" and (col.endswith("_by_user_id") or col in ACTOR_COLS)


def shown_columns(t, mode):
    """'full': every column. 'domain': keys + enum/CHECK columns. 'keys': PK/FK/UQ only."""
    pk = pk_cols(t)
    fkc = {c for f in fks(t) for c in f["cols"]}
    uq = uq_cols(t)
    if mode == "full":
        return t["columns"]
    keep = pk | fkc | uq
    if mode == "domain":
        for c in t["constraints"] or []:
            if c["type"] == "c" and c["cols"] and len(c["cols"]) == 1:
                keep.add(c["cols"][0])
    return [c for c in t["columns"] if c["name"] in keep]


def text(doc, value, x, y, w, h, style):
    doc.add(f'<mxCell id="{doc.nid()}" value="{esc(value)}" style="text;html=1;{style}" vertex="1" parent="1">'
            f'<mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')


def run_elk(graph):
    import subprocess, tempfile, os
    d = tempfile.mkdtemp()
    gi, go = os.path.join(d, "g.json"), os.path.join(d, "o.json")
    Path(gi).write_text(json.dumps(graph))
    subprocess.run(["node", str(ROOT / "tools/elk_layout.mjs"), gi, go], check=True, cwd=ROOT.parent)
    return json.loads(Path(go).read_text())


def build(code, title, tables, mode, accent_of, col_w=270, show_ext=True, direction="RIGHT", domains=None, hide_actor=False):
    doc = Doc()
    text(doc, f"<b>{code}</b>&nbsp;&nbsp;{title}", 30, 16, 1800, 34,
         "fontSize=22;fontColor=#232F3E;align=left;verticalAlign=middle;")
    tset = set(tables)
    ext_names = sorted({f["ref_table"] for n in tables for f in fks(CAT[n])} - tset) if show_ext else []
    shown = {n: shown_columns(CAT[n], mode) for n in tables}
    hidden = {n: len(CAT[n]["columns"]) - len(shown[n]) for n in tables}

    def height(n):
        return HEAD_H + ROW_H * (len(shown[n]) + (1 if hidden[n] else 0))

    # ---- ELK graph: one node per table, one port per row on each side
    children, edges = [], []
    for n in tables:
        ports = []
        for i, c in enumerate(shown[n]):
            y = HEAD_H + i * ROW_H + ROW_H / 2
            ports.append({"id": f"{n}.{c['name']}.W", "x": -1, "y": y, "width": 1, "height": 1,
                          "layoutOptions": {"elk.port.side": "WEST"}})
            ports.append({"id": f"{n}.{c['name']}.E", "x": col_w, "y": y, "width": 1, "height": 1,
                          "layoutOptions": {"elk.port.side": "EAST"}})
        children.append({"id": n, "width": col_w, "height": height(n), "ports": ports,
                         "layoutOptions": {"elk.portConstraints": "FIXED_POS"}})
    for e in ext_names:
        children.append({"id": "ext:" + e, "width": 190, "height": 30,
                         "ports": [{"id": f"ext:{e}.W", "x": -1, "y": 15, "width": 1, "height": 1,
                                    "layoutOptions": {"elk.port.side": "WEST"}},
                                   {"id": f"ext:{e}.E", "x": 190, "y": 15, "width": 1, "height": 1,
                                    "layoutOptions": {"elk.port.side": "EAST"}}],
                         "layoutOptions": {"elk.portConstraints": "FIXED_POS"}})
    if domains:
        byid = {c["id"]: c for c in children}
        children = [{"id": "dom:" + d["code"], "children": [byid[t] for t in d["tables"]],
                     "layoutOptions": {"elk.padding": "[top=46,left=24,bottom=24,right=24]",
                                       "elk.algorithm": "layered", "elk.direction": direction}}
                    for d in domains]
    meta = {}
    k = 0
    for n in tables:
        cmap = {c["name"]: c for c in CAT[n]["columns"]}
        for f in fks(CAT[n]):
            ref, col = f["ref_table"], f["cols"][0]
            if ref not in tset and ref not in ext_names:
                continue
            if hide_actor and is_actor_fk(col, ref):
                continue
            k += 1
            eid = f"e{k}"
            refcol = f["ref_cols"][0]
            if ref == n:
                src, tgt = f"{n}.{col}.E", f"{n}.{refcol}.E"
            elif ref in tset:
                # parent (referenced) on the left: edge parent.PK.E -> child.FK.W
                src, tgt = f"{ref}.{refcol}.E", f"{n}.{col}.W"
            else:
                src, tgt = f"ext:{ref}.E", f"{n}.{col}.W"
            edges.append({"id": eid, "sources": [src], "targets": [tgt]})
            meta[eid] = (n, col, ref, refcol, not cmap[col]["not_null"])
    graph = {"id": "root", "children": children, "edges": edges, "layoutOptions": {
        "elk.algorithm": "layered", "elk.direction": direction, "elk.edgeRouting": "ORTHOGONAL",
        "elk.layered.spacing.nodeNodeBetweenLayers": "90", "elk.spacing.nodeNode": "40",
        "elk.layered.spacing.edgeNodeBetweenLayers": "24", "elk.spacing.edgeEdge": "10",
        "elk.layered.spacing.edgeEdgeBetweenLayers": "10",
        "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
        "elk.layered.crossingMinimization.semiInteractive": "false",
        "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
        "elk.aspectRatio": "1.6", "elk.layered.wrapping.strategy": "OFF",
        "elk.separateConnectedComponents": "true", "elk.padding": "[top=0,left=0,bottom=0,right=0]"}}
    edge_dom = {}
    if domains:
        dom_of = {t: d["code"] for d in domains for t in d["tables"]}
        keep = []
        for e in edges:
            a = e["sources"][0].split(".")[0]
            b = e["targets"][0].split(".")[0]
            if dom_of.get(a) and dom_of.get(a) == dom_of.get(b):
                for c in graph["children"]:
                    if c["id"] == "dom:" + dom_of[a]:
                        c.setdefault("edges", []).append(e)
                edge_dom[e["id"]] = "dom:" + dom_of[a]
            else:
                keep.append(e)
        graph["edges"] = keep
        graph["layoutOptions"]["elk.hierarchyHandling"] = "INCLUDE_CHILDREN"
        graph["layoutOptions"]["elk.spacing.nodeNode"] = "60"
    lay = run_elk(graph)
    X0, Y0 = 40, 80
    pos, sizes = {}, {}
    for c in lay["children"]:
        pos[c["id"]] = (X0 + c["x"], Y0 + c["y"])
        sizes[c["id"]] = (c["width"], c["height"])
        for cc in c.get("children", []):
            pos[cc["id"]] = (X0 + c["x"] + cc["x"], Y0 + c["y"] + cc["y"])
            sizes[cc["id"]] = (cc["width"], cc["height"])
    if domains:
        for d in domains:
            x, y = pos["dom:" + d["code"]]
            w, h = sizes["dom:" + d["code"]]
            doc.add(f'<mxCell id="{doc.nid()}" value="{esc(d["code"] + " · " + d["short"])}" style="rounded=1;arcSize=2;'
                    f'whiteSpace=wrap;html=1;fillColor={d["color"]}0F;strokeColor={d["color"]};strokeWidth=2;dashed=0;'
                    f'verticalAlign=top;align=left;spacingLeft=14;spacingTop=8;fontSize=18;fontStyle=1;fontColor={d["color"]};" '
                    f'vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
    placed, rowid = {}, {}
    for n in tables:
        x, y = pos[n]
        tid, rows, h = table(doc, CAT[n], x, y, col_w, shown[n], hidden[n], accent_of(n))
        placed[n] = tid
        for cname, rid in rows.items():
            rowid[(n, cname)] = rid
    for e in ext_names:
        x, y = pos["ext:" + e]
        placed["ext:" + e] = ext_table(doc, e, x, y, 190)
    all_edges = list(lay.get("edges", []))
    for c in lay["children"]:
        all_edges += c.get("edges", [])
    for le in all_edges:
        n, col, ref, refcol, nullable = meta[le["id"]]
        pts = []
        cont = le.get("container")
        ox, oy = (0, 0)
        if cont and cont != "root" and cont in pos:
            ox, oy = pos[cont][0] - X0, pos[cont][1] - Y0
        for sec in le.get("sections", []):
            pts += [(b["x"] + ox, b["y"] + oy) for b in sec.get("bendPoints", [])]
        child = rowid[(n, col)]
        parent = rowid.get((ref, refcol)) or placed.get("ext:" + ref) or placed[ref]
        if ref == n:
            ex, nx = 1, 1
        elif ref in tset:
            ex, nx = 1, 0
        else:
            ex, nx = 1, 0
        if ref == n:
            tx, ty = pos[n]
            yi = [i for i, c in enumerate(shown[n]) if c["name"] in (col, refcol)]
            ys = [ty + HEAD_H + i * ROW_H + ROW_H / 2 for i in yi]
            gx = tx + col_w + 36
            edge(doc, child, parent, nullable, [(gx, max(ys)), (gx, min(ys))][::-1], ex, nx)
            continue
        edge(doc, child, parent, nullable, [(X0 + a, Y0 + b) for a, b in pts], ex, nx)
    W = max(pos[i][0] + sizes[i][0] for i in pos) + 40
    H = max(pos[i][1] + sizes[i][1] for i in pos)
    note = ("PK khoá chính · FK khoá ngoại · UQ duy nhất · <i>?</i> cho phép NULL · "
            "─┼──< bắt buộc · ─┼──o< tuỳ chọn")
    note += (" · FK người thao tác (*_by_user_id, actor_id, …) → users.id: không vẽ đường" if hide_actor
             else " · khung xám nét đứt: bảng thuộc sơ đồ khác")
    text(doc, note, 40, H + 30, 1800, 22, "fontSize=13;fontColor=#4B5563;align=left;")
    body = "\n".join(doc.cells)
    return (f'<mxfile host="app.diagrams.net" agent="reports/tools/gen_erd.py" type="device">\n'
            f'<diagram id="{code}" name="{code}"><mxGraphModel dx="1400" dy="900" grid="1" gridSize="10" guides="1" '
            f'tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="{int(W)}" '
            f'pageHeight="{int(H + 80)}" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>\n{body}\n'
            f'</root></mxGraphModel></diagram></mxfile>\n')


def main():
    group_of = {}
    for g in GROUPS["groups"]:
        for t in g["tables"]:
            group_of[t] = g
    missing = set(CAT) - set(group_of)
    assert not missing, f"tables without a group: {missing}"
    for g in GROUPS["groups"]:
        xml = build(g["code"], g["title"], g["tables"], "domain", lambda n, g=g: g["color"])
        (ROOT / f"drawio/{g['code']}.drawio").write_text(xml)
        print(g["code"], len(g["tables"]), "tables")
    allt = [t for g in GROUPS["groups"] for t in g["tables"]]
    xml = build(GROUPS["full"]["code"], GROUPS["full"]["title"], allt, "keys",
                lambda n: group_of[n]["color"], col_w=240, show_ext=False,
                domains=GROUPS["groups"], hide_actor=True)
    (ROOT / f"drawio/{GROUPS['full']['code']}.drawio").write_text(xml)
    print(GROUPS["full"]["code"], len(allt), "tables")


if __name__ == "__main__":
    main()
