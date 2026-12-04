import sys
from xml.sax.saxutils import escape
class D:
    def __init__(s,name,w,h):
        s.n=name;s.w=w;s.h=h;s.cells=[];s.i=2
    def nid(s):
        s.i+=1;return f"c{s.i}"
    def add(s,xml): s.cells.append(xml)
    def val(s,a): return escape(a,{'"':'&quot;'})
    def text(s,x,y,w,h,html,style=""):
        i=s.nid()
        s.add(f'<mxCell id="{i}" value="{s.val(html)}" style="text;html=1;strokeColor=none;fillColor=none;whiteSpace=wrap;{style}" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>');return i
    def group(s,x,y,w,h,label,kind="plain",color="#7D8998"):
        i=s.nid()
        if kind=="cloud":
            st="points=[[0,0],[0.25,0],[0.5,0],[0.75,0],[1,0],[1,0.25],[1,0.5],[1,0.75],[1,1],[0.75,1],[0.5,1],[0.25,1],[0,1],[0,0.75],[0,0.5],[0,0.25]];outlineConnect=0;gradientColor=none;html=1;whiteSpace=wrap;fontSize=13;fontStyle=0;container=1;pointerEvents=0;collapsible=0;recursiveResize=0;shape=mxgraph.aws4.group;grIcon=mxgraph.aws4.group_aws_cloud_alt;strokeColor=#232F3E;fillColor=none;verticalAlign=top;align=left;spacingLeft=30;fontColor=#232F3E;dashed=0;"
        else:
            st=f"points=[[0,0],[0.25,0],[0.5,0],[0.75,0],[1,0],[1,0.25],[1,0.5],[1,0.75],[1,1],[0.75,1],[0.5,1],[0.25,1],[0,1],[0,0.75],[0,0.5],[0,0.25]];outlineConnect=0;gradientColor=none;html=1;whiteSpace=wrap;fontSize=13;fontStyle=0;container=1;pointerEvents=0;collapsible=0;recursiveResize=0;shape=mxgraph.aws4.group;grIcon=mxgraph.aws4.group;strokeColor={color};fillColor=none;verticalAlign=top;align=left;spacingLeft=30;fontColor={color};dashed=1;"
        s.add(f'<mxCell id="{i}" value="{s.val(label)}" style="{st}" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>');return i
    def icon(s,cx,cy,res,color,name,sub=None,size=56,pos="bottom"):
        i=s.nid()
        lab=name+(f'<br><font style="font-size:10px;color:#666666">{sub}</font>' if sub else '')
        vp="verticalLabelPosition=bottom;verticalAlign=top;"
        if pos=="top": vp="verticalLabelPosition=top;verticalAlign=bottom;"
        if pos=="right":
            s.text(cx+size//2+8,cy+4,110,40,lab,"fontSize=12;fontColor=#232F3E;align=left;verticalAlign=top;")
            lab=""
        st=f"sketch=0;outlineConnect=0;fontColor=#232F3E;fillColor={color};strokeColor=#ffffff;dashed=0;{vp}align=center;html=1;fontSize=12;fontStyle=0;aspect=fixed;shape=mxgraph.aws4.resourceIcon;resIcon={res};"
        s.add(f'<mxCell id="{i}" value="{s.val(lab)}" style="{st}" vertex="1" parent="1"><mxGeometry x="{cx-size//2}" y="{cy-size//2}" width="{size}" height="{size}" as="geometry"/></mxCell>');return i
    def box(s,cx,cy,name,sub=None,color="#545B64",w=120,h=52,fill="#ffffff"):
        i=s.nid()
        lab=f'<b>{name}</b>'+(f'<br><font style="font-size:10px;color:#666666">{sub}</font>' if sub else '')
        st=f"rounded=1;arcSize=18;whiteSpace=wrap;html=1;fontSize=12;fontColor=#232F3E;strokeColor={color};strokeWidth=2;fillColor={fill};"
        s.add(f'<mxCell id="{i}" value="{s.val(lab)}" style="{st}" vertex="1" parent="1"><mxGeometry x="{cx-w//2}" y="{cy-h//2}" width="{w}" height="{h}" as="geometry"/></mxCell>');return i
    def edge(s,a,b,label="",dashed=False,ex=None,en=None,pts=None,lx=None,color="#232F3E",both=False):
        i=s.nid()
        st="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;html=1;endArrow=block;endFill=1;strokeWidth=1.5;fontSize=11;fontColor=#232F3E;labelBackgroundColor=#ffffff;strokeColor="+color+";"
        if both: st+="startArrow=block;startFill=1;"
        if dashed: st+="dashed=1;"
        if ex: st+=f"exitX={ex[0]};exitY={ex[1]};exitDx=0;exitDy=0;"
        if en: st+=f"entryX={en[0]};entryY={en[1]};entryDx=0;entryDy=0;"
        g='<mxGeometry relative="1" as="geometry">'
        if lx is not None: g=f'<mxGeometry x="{lx}" relative="1" as="geometry">'
        if pts: g+='<Array as="points">'+''.join(f'<mxPoint x="{x}" y="{y}"/>' for x,y in pts)+'</Array>'
        g+='</mxGeometry>'
        s.add(f'<mxCell id="{i}" value="{s.val(label)}" style="{st}" edge="1" parent="1" source="{a}" target="{b}">{g}</mxCell>')
    def legend(s,y,items,x=30):
        s.text(x,y,80,20,"<b>Chú giải</b>","fontSize=12;fontColor=#232F3E;")
        cx=x+90
        for kind,col,label in items:
            i=s.nid()
            if kind=="sq":
                s.add(f'<mxCell id="{i}" value="" style="rounded=0;fillColor={col};strokeColor=none;" vertex="1" parent="1"><mxGeometry x="{cx}" y="{y+3}" width="14" height="14" as="geometry"/></mxCell>');w=18
            elif kind=="box":
                s.add(f'<mxCell id="{i}" value="" style="rounded=1;fillColor=#ffffff;strokeColor={col};strokeWidth=2;" vertex="1" parent="1"><mxGeometry x="{cx}" y="{y+3}" width="22" height="14" as="geometry"/></mxCell>');w=28
            else:
                d="dashed=1;" if kind=="dash" else ""
                s.add(f'<mxCell id="{i}" value="" style="endArrow=block;endFill=1;strokeWidth=1.5;strokeColor=#232F3E;{d}" edge="1" parent="1"><mxGeometry width="50" relative="1" as="geometry"><mxPoint x="{cx}" y="{y+10}" as="sourcePoint"/><mxPoint x="{cx+34}" y="{y+10}" as="targetPoint"/></mxGeometry></mxCell>');w=40
            tw=len(label)*7+10
            s.text(cx+w,y,tw,20,label,"fontSize=11;fontColor=#232F3E;align=left;")
            cx+=w+tw+14
    def save(s,path):
        x=f'<mxfile host="app.diagrams.net"><diagram id="{s.n}" name="{s.n}"><mxGraphModel dx="1422" dy="820" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{s.w}" pageHeight="{s.h}" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>'+''.join(s.cells)+'</root></mxGraphModel></diagram></mxfile>'
        open(path,'w').write(x)

C="#ED7100";DB="#C925D1";ST="#7AA116";SEC="#DD344C";NET="#8C4FFF";MG="#E7157B";GEN="#232F3E"
CF="#F6821F"
R="/Users/anhnon/OCOPify/reports/drawio/"

# ---------- SD-02
d=D("SD-02",1440,900)
d.text(30,16,900,30,"<b>SD-02  Kiến trúc tổng thể hệ thống (C4 mức 2)</b>","fontSize=20;fontColor=#232F3E;")
d.group(30,90,170,680,"Clients",color="#7D8998")
d.group(240,90,170,680,"External · Cloudflare",color=CF)
d.group(470,90,550,680,"AWS Cloud · Lightsail",kind="cloud")
d.group(1090,90,300,500,"External services",color="#7D8998")
d.group(1090,610,300,160,"External · Monitoring",color="#7D8998")
web=d.icon(115,190,"mxgraph.aws4.client",GEN,"Web app","React")
mob=d.icon(115,340,"mxgraph.aws4.mobile_client",GEN,"Mobile app","Expo")
pages=d.box(325,190,"Pages","web hosting",CF)
tun=d.box(325,340,"Tunnel","TLS",CF)
r2m=d.box(325,490,"R2 media","ảnh, tài liệu",CF)
r2b=d.box(325,680,"R2 backup","14 ngày",CF)
ai=d.icon(700,190,"mxgraph.aws4.ec2",C,"AI worker",":8000",pos="top")
redis=d.icon(560,190,"mxgraph.aws4.elasticache",DB,"Redis",":6379",pos="top")
api=d.icon(700,340,"mxgraph.aws4.ec2",C,"NestJS API",":3000",pos="right")
pg=d.icon(700,500,"mxgraph.aws4.rds",DB,"PostgreSQL",":5432",pos="right")
bk=d.icon(700,680,"mxgraph.aws4.backup",ST,"Backup job","hằng ngày")
al=d.icon(900,680,"mxgraph.aws4.cloudwatch",MG,"Grafana Alloy","agent")
llm=d.box(1240,190,"Gemini · Groq","LLM",GEN,w=140)
pay=d.box(1240,290,"Payment","PayOS, VNPay, ZaloPay",GEN,w=170)
goo=d.box(1240,390,"Google","đăng nhập",GEN,w=140)
sm=d.box(1240,490,"SMTP","email",GEN,w=140)
gr=d.box(1240,680,"Grafana Cloud","metrics, logs, traces",GEN,w=170)
d.edge(web,pages,"1 static",ex=(1,0.5),en=(0,0.5))
d.edge(web,tun,"",ex=(1,0.85),en=(0,0.5),pts=[(215,210),(215,340)])
d.edge(mob,tun,"2 HTTPS",ex=(1,0.5),en=(0,0.5),lx=-0.3)
d.edge(mob,r2m,"",ex=(0,0.5),en=(0,0.5),pts=[(60,340),(60,490)])
d.edge(web,r2m,"3 presigned URL",ex=(0,0.5),en=(0,0.5),pts=[(60,190),(60,490)],lx=0.7)
d.edge(tun,api,"4 HTTPS",ex=(1,0.5),en=(0,0.5),lx=-0.3)
d.edge(api,pg,"5 SQL",ex=(0.5,1),en=(0.5,0))
d.edge(api,redis,"6 cache",ex=(0.2,0),en=(0.5,1),pts=[(689,270),(560,270)],lx=0.3)
d.edge(api,ai,"7 HMAC",ex=(0.8,0),en=(0.8,1))
d.edge(ai,redis,"8 nonce",ex=(0,0.5),en=(1,0.5))
d.edge(ai,llm,"9 HTTPS",ex=(1,0.5),en=(0,0.5),lx=0.4)
d.edge(api,pay,"10 REST",ex=(1,0.5),en=(0,0.5),lx=0.6)
d.edge(api,goo,"11 OIDC",ex=(1,0.5),en=(0,0.5),lx=0.6)
d.edge(api,sm,"12 SMTP",ex=(1,0.5),en=(0,0.5),lx=0.6)
d.edge(bk,pg,"13 pg_dump",dashed=True,ex=(0.5,0),en=(0.5,1))
d.edge(bk,r2b,"14 upload",dashed=True,ex=(0,0.5),en=(1,0.5))
d.edge(al,gr,"15 telemetry",dashed=True,ex=(1,0.5),en=(0,0.5))
d.legend(810,[("sq",C,"Compute"),("sq",DB,"Database / cache"),("sq",ST,"Storage"),("sq",MG,"Giám sát"),("box",CF,"Cloudflare"),("box",GEN,"Dịch vụ ngoài"),("arrow",None,"Yêu cầu"),("dash",None,"Giám sát, backup")])
d.save(R+"SD-02.drawio")

# ---------- SD-01
d=D("SD-01",1300,720)
d.text(30,16,900,30,"<b>SD-01  Ngữ cảnh hệ thống OCOPify (C4 mức 1)</b>","fontSize=20;fontColor=#232F3E;")
d.group(30,90,200,490,"Người dùng",color="#7D8998")
d.group(860,90,300,490,"External services",color="#7D8998")
bu=d.icon(130,250,"mxgraph.aws4.user",GEN,"Buyer","khách mua")
ve=d.icon(130,370,"mxgraph.aws4.user",GEN,"Vendor","chủ thể OCOP")
ad=d.icon(130,490,"mxgraph.aws4.user",GEN,"Admin","vận hành")
sysid=d.nid()
d.add(f'<mxCell id="{sysid}" value="{d.val("<b>OCOPify</b><br><font style=\"font-size:11px\">Chợ OCOP đa gian hàng</font>")}" style="rounded=1;arcSize=6;whiteSpace=wrap;html=1;fontSize=18;fontColor=#ffffff;strokeColor=#232F3E;fillColor=#232F3E;" vertex="1" parent="1"><mxGeometry x="430" y="210" width="240" height="320" as="geometry"/></mxCell>')
g=d.box(1010,230,"Google","đăng nhập",GEN,w=150)
p=d.box(1010,300,"Payment","PayOS, VNPay, ZaloPay",GEN,w=190)
m=d.box(1010,370,"SMTP","email OTP, thông báo",GEN,w=190)
a=d.box(1010,440,"Gemini · Groq","LLM",GEN,w=150)
r=d.box(1010,510,"Cloudflare R2","ảnh, tài liệu",CF,w=150)
d.edge(bu,sysid,"1 Web, Mobile",ex=(1,0.5),en=(0,0.125))
d.edge(ve,sysid,"2 Web",ex=(1,0.5),en=(0,0.5))
d.edge(ad,sysid,"3 Web",ex=(1,0.5),en=(0,0.875))
for k,(t,l,fy,b) in enumerate([(g,"4 OIDC",0.0625,False),(p,"5 REST, webhook",0.28125,True),(m,"6 SMTP",0.5,False),(a,"7 HTTPS",0.71875,False),(r,"8 presigned URL",0.9375,False)]):
    d.edge(sysid,t,l,ex=(1,fy),en=(0,0.5),both=b)
d.legend(640,[("box",GEN,"Dịch vụ ngoài"),("box",CF,"Cloudflare"),("arrow",None,"Luồng dữ liệu")])
d.save(R+"SD-01.drawio")
