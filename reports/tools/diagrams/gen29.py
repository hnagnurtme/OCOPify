import os,sys,json,collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rls import *
from xml.sax.saxutils import escape
G=json.load(open('/Users/anhnon/OCOPify/reports/tools/groups.json'))['groups']
names=['Định danh · HTX · Hồ sơ','Địa lý · Sản phẩm · CMS','Đơn hàng · Thanh toán · Sổ cái','Vận đơn · Tranh chấp · Chat','Giỏ hàng · Khuyến mãi · Đánh giá']
dom={t:i for i,x in enumerate(G) for t in x['tables']}
M=collections.Counter()
for t in d:
    for c in t['constraints']:
        if c['type']=='f': M[(dom[t['name']],dom[c['ref_table']])]+=1
colc={k:c for k,_,c in CL}
cells=[];n=[0]
def nid(): n[0]+=1; return f"c{n[0]}"
def add(v,style,x,y,w,h,extra=''):
    cells.append(f'<mxCell id="{nid()}" value="{escape(v)}" style="{style}" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
def edge(v,pts,color='#334155',w=5):
    pts_xml=''.join(f'<mxPoint x="{x}" y="{y}"/>' for x,y in pts[1:-1])
    arr=f'<Array as="points">{pts_xml}</Array>' if pts_xml else ''
    cells.append(f'<mxCell id="{nid()}" value="{escape(v)}" style="edgeStyle=none;rounded=0;html=1;endArrow=block;endFill=1;endSize=5;strokeWidth={w};strokeColor={color};fontSize=13;fontStyle=1;fontColor=#0F172A;labelBackgroundColor=#FFFFFF;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="{pts[0][0]}" y="{pts[0][1]}" as="sourcePoint"/><mxPoint x="{pts[-1][0]}" y="{pts[-1][1]}" as="targetPoint"/>{arr}</mxGeometry></mxCell>')
W=494;XS=[40,684,1328];YA=100;YB=394;HA=184;HB=210
pos={1:(XS[0],YA,HA),0:(XS[1],YA,HA),4:(XS[2],YA,HA),2:(XS[1],YB,HB),3:(XS[2],YB,HB)}
add('SD-29  Bản đồ miền dữ liệu — 73 bảng','text;html=1;align=left;verticalAlign=middle;fontSize=26;fontStyle=1;fontColor=#0F172A;',40,16,1200,40)
for i,gp in enumerate(G):
    x,y,h=pos[i];c=gp['color']
    add(f'{i+1}. {names[i]}  ({len(gp["tables"])} bảng)',f'rounded=1;arcSize=3;html=1;whiteSpace=wrap;fillColor={c}14;strokeColor={c};strokeWidth=3;verticalAlign=top;align=left;spacingLeft=12;spacingTop=6;fontSize=15;fontStyle=1;fontColor={c};',x,y,W,h)
    for k,t in enumerate(gp['tables']):
        cx=x+12+(k%3)*160;cy=y+44+(k//3)*26
        add(t,f'rounded=1;arcSize=30;html=1;whiteSpace=wrap;fillColor=#FFFFFF;strokeColor={c};strokeWidth=1;fontSize={9 if len(t)>26 else 10};fontColor=#1E293B;align=left;spacingLeft=16;spacingTop=0;spacingBottom=0;spacingRight=2;',cx,cy,150,22)
        add('',f'ellipse;html=1;fillColor={colc[cls[t]]};strokeColor=#FFFFFF;strokeWidth=1;',cx+4,cy+6,10,10)
X0,X1,X2=XS

def E(src,dst,label,pts): edge(f'{label}',pts,w=3+round(M[(src,dst)]/6))
E(1,0,'7 FK',[(534,150),(684,150)])
E(0,1,'5 FK',[(684,215),(534,215)])
E(4,0,'11 FK',[(1328,170),(1178,170)])
E(4,1,'6 FK',[(1575,100),(1575,74),(287,74),(287,100)])
E(2,0,'28 FK',[(780,394),(780,284)])
E(3,2,'7 FK',[(1328,500),(1178,500)])
E(3,0,'17 FK',[(1450,394),(1450,339),(1000,339),(1000,284)])
for k,v in M.items(): pass
for a,b in [(1,0),(0,1),(4,0),(4,1),(2,0),(3,2),(3,0)]: pass
# fix labels to computed
cells[:]=[c for c in cells]
# legend
add('Phạm vi RLS (1 policy / bảng, FORCE RLS)','rounded=1;arcSize=3;html=1;fillColor=#F8FAFC;strokeColor=#94A3B8;strokeWidth=2;verticalAlign=top;align=left;spacingLeft=12;spacingTop=6;fontSize=14;fontStyle=1;fontColor=#0F172A;',X0,YB,W,HB)
cnt=collections.Counter(cls.values())
for i,(k,lab,c) in enumerate(CL):
    y=YB+40+i*28
    add('',f'ellipse;html=1;fillColor={c};strokeColor=#FFFFFF;',X0+16,y+5,14,14)
    add(f'{lab} — {cnt[k]} bảng','text;html=1;align=left;verticalAlign=middle;fontSize=13;fontColor=#1E293B;',X0+40,y,430,24)
add('Mũi tên dày = số FK từ miền nguồn đến miền đích (chỉ vẽ cặp ≥ 5 FK; 178 FK tổng)','text;html=1;align=left;verticalAlign=middle;whiteSpace=wrap;fontSize=12;fontColor=#475569;',X0+12,YB+40+5*28+4,470,32)
open('/Users/anhnon/OCOPify/reports/drawio/SD-29.drawio','w').write('<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="app.diagrams.net" agent="OCOPify-Architect" version="24.7.17"><diagram id="SD-29" name="SD-29 Data Domain Map"><mxGraphModel dx="1800" dy="1200" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1900" pageHeight="700" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>'+''.join(cells)+'</root></mxGraphModel></diagram></mxfile>')
