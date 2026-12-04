import html
FONT="fontFamily=Amazon Ember,Helvetica Neue,Helvetica,Arial,sans-serif;"
class D:
    def __init__(s): s.cells=[]; s.n=1
    def nid(s): s.n+=1; return f"c{s.n}"
    def add(s,value,style,x,y,w,h,parent="1",edge=None):
        i=s.nid()
        s.cells.append(f'<mxCell id="{i}" value="{html.escape(value,quote=True)}" style="{FONT}{style}" vertex="1" parent="{parent}"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
        return i
    def edge(s,src,dst,label="",style="",pts=None):
        i=s.nid()
        g='<mxGeometry relative="1" as="geometry"/>'
        s.cells.append(f'<mxCell id="{i}" value="{html.escape(label,quote=True)}" style="{FONT}edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;strokeColor=#5A6B86;strokeWidth=1;endArrow=block;endFill=1;fontSize=10;fontColor=#232F3E;labelBackgroundColor=#FFFFFF;{style}" edge="1" parent="1" source="{src}" target="{dst}">{g}</mxCell>')
    def raw_edge(s,x1,y1,x2,y2,label="",style=""):
        i=s.nid()
        s.cells.append(f'<mxCell id="{i}" value="{html.escape(label,quote=True)}" style="{FONT}html=1;endArrow=block;endFill=1;rounded=0;fontSize=11;fontColor=#232F3E;{style}" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="{x1}" y="{y1}" as="sourcePoint"/><mxPoint x="{x2}" y="{y2}" as="targetPoint"/></mxGeometry></mxCell>')
    def group(s,label,color,x,y,w,h,icon="group_aws_cloud_alt",dashed=False,fill="none",parent="1",bold=True):
        st=(f"points=[[0,0],[0.25,0],[0.5,0],[0.75,0],[1,0],[1,0.25],[1,0.5],[1,0.75],[1,1],[0.75,1],[0.5,1],[0.25,1],[0,1],[0,0.75],[0,0.5],[0,0.25]];"
            f"outlineConnect=0;gradientColor=none;html=1;whiteSpace=wrap;fontSize=12;fontStyle={1 if bold else 0};container=1;pointerEvents=0;collapsible=0;recursiveResize=0;"
            f"shape=mxgraph.aws4.group;grIcon=mxgraph.aws4.{icon};strokeColor={color};fillColor={fill};verticalAlign=top;align=left;spacingLeft=30;fontColor={color};dashed={1 if dashed else 0};")
        return s.add(label,st,x,y,w,h,parent)
    def tile(s,label,color,x,y,w=116,h=26,fs=10,fill="#FFFFFF",parent="1"):
        st=f"rounded=1;arcSize=12;whiteSpace=wrap;html=1;strokeColor={color};strokeWidth=1;fillColor={fill};fontSize={fs};fontColor=#232F3E;"
        return s.add(label,st,x,y,w,h,parent)
    def icon(s,label,res,color,x,y,size=36,parent="1",w=None):
        st=(f"sketch=0;points=[[0,0,0],[0.25,0,0],[0.5,0,0],[0.75,0,0],[1,0,0],[0,1,0],[0.25,1,0],[0.5,1,0],[0.75,1,0],[1,1,0],[0,0.25,0],[0,0.5,0],[0,0.75,0],[1,0.25,0],[1,0.5,0],[1,0.75,0]];"
            f"outlineConnect=0;fontColor=#232F3E;gradientColor=none;fillColor={color};strokeColor=#ffffff;dashed=0;verticalLabelPosition=middle;verticalAlign=middle;align=left;labelPosition=right;spacingLeft=8;html=1;fontSize=11;fontStyle=0;aspect=fixed;shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.{res};")
        return s.add(label,st,x,y,size,size,parent)
    def text(s,label,x,y,w,h,fs=11,bold=False,color="#232F3E",align="left",rot=0):
        return s.add(label,f"text;html=1;strokeColor=none;fillColor=none;align={align};verticalAlign=middle;whiteSpace=wrap;fontSize={fs};fontStyle={1 if bold else 0};fontColor={color};rotation={rot};",x,y,w,h)
    def save(s,path,W,H):
        body="\n".join(s.cells)
        open(path,"w").write(f'<mxfile host="app.diagrams.net"><diagram name="page" id="d"><mxGraphModel dx="{W}" dy="{H}" grid="0" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{W}" pageHeight="{H}" math="0" shadow="0" background="#FFFFFF"><root><mxCell id="0"/><mxCell id="1" parent="0"/>\n{body}\n</root></mxGraphModel></diagram></mxfile>')
def legend(d,items,x,y):
    d.add("","rounded=0;html=1;strokeColor=#D5DBDB;fillColor=none;",x,y,sum(i[2] for i in items)+20,34)
    cx=x+14
    for lab,col,w in items:
        d.add("",f"rounded=1;html=1;strokeColor={col};fillColor=#FFFFFF;strokeWidth=2;",cx,y+11,14,12)
        d.text(lab,cx+18,y+6,w-22,22,fs=11)
        cx+=w
