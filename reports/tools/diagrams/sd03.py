from lib import *
d=D()
OR,PU,GR,RD,PK,NV="#ED7100","#C925D1","#7AA116","#DD344C","#E7157B","#232F3E"
d.text("SD-03  Kiến trúc nội bộ Backend (C4 mức 3)",40,16,900,34,fs=22,bold=True)
d.text("NestJS modular monolith: 5 tầng và 24 module nghiệp vụ",40,50,900,22,fs=13,color="#5A6B86")
X=110;W=880;IX=X+16;IW=W-32
d.group("apps/api (NestJS)",NV,X,100,W,930,icon="group_corporate_data_center",)
T,G=108,6
def grid(parent_x,y,names,color,cols,w=T):
    for k,n in enumerate(names):
        r,c=divmod(k,cols); d.tile(n,color,parent_x+c*(w+G),y+r*(26+G),w)
# modules layer
my=140; mh=312
M=d.group("Tầng modules (24)",OR,IX,my,IW,mh,icon="group_ec2_instance_contents")
ctx=[("Định danh & Truy cập",["auth","users","user-profile"]),
("Danh mục & Khám phá",["catalog","products","promotions","browsing-sessions","recommendations"]),
("Thương mại & Đơn hàng",["cart","checkout","payments","logistics","disputes"]),
("Gian hàng & Tài chính",["vendors","vendor-applications","vendor-orders","vendor-finance","admin-finance","admin-insights"]),
("Nội dung, AI & Vận hành",["contents","media","chat","ai-assistant","health"])]
cw=(IW-24-12*2)//3
x0=IX+12
rowA=my+40
for i,(lab,names) in enumerate(ctx[:3]):
    gx=x0+i*(cw+12)
    d.group(lab,OR,gx,rowA,cw,136,icon="group_ec2_instance_contents",dashed=True,bold=False)
    grid(gx+(cw-(2*T+G))//2,rowA+30,names,OR,2)
rowB=rowA+136+14
cw2=(IW-24-14)//2
for i,(lab,names) in enumerate(ctx[3:]):
    gx=x0+i*(cw2+14)
    d.group(lab,OR,gx,rowB,cw2,104,icon="group_ec2_instance_contents",dashed=True,bold=False)
    grid(gx+(cw2-(3*T+2*G))//2,rowB+30,names,OR,3)
# integrations
iy=my+mh+20; ih=200
d.group("Tầng integrations",PK,IX,iy,IW,ih,icon="group_ec2_instance_contents")
INT=iy
for k,names in enumerate([["payos","vnpay","zalopay"],["ai-worker"],["storage"],["google-oauth"]]):
    for c,n in enumerate(names): d.tile(n,PK,IX+30+c*(T+G),iy+46+k*40,T)
# core
cy=iy+ih+20; ch=120
d.group("Tầng core",PU,IX,cy,IW,ch,icon="group_ec2_instance_contents")
core=["TransactionManager","Drizzle","AuthorizationContext","Guards","ExceptionFilter","Interceptor","CSRF","Cache","Redis","Mail","OTP","Telemetry","Logger","AppError"]
grid(IX+(IW-(7*T+6*G))//2,cy+40,core,PU,7)
# common, config
my2=cy+ch+20
d.group("Tầng common",GR,IX,my2,IW,80,icon="group_ec2_instance_contents")
grid(IX+(IW-(4*T+3*G))//2,my2+40,["decorators","constants","dto","utils"],GR,4)
cfy=my2+80+20
d.group("Tầng config",NV,IX,cfy,IW,80,icon="group_ec2_instance_contents")
grid(IX+(IW-(2*T+G))//2,cfy+40,["env.schema","app.config"],NV,2)
# direction arrow
ax=60
d.raw_edge(ax,my,ax,cfy+80,"",style=f"strokeColor={OR};strokeWidth=6;endArrow=block;endSize=3;")
d.text("Chiều phụ thuộc một chiều",ax-135+0,(my+cfy+80)//2-14,300,28,fs=13,bold=True,color=OR,align="center",rot=270)
d.text("",0,0,0,0) if False else None
# externals
EX=1070
d.group("Người dùng",NV,EX,my+10,200,90,icon="group_corporate_data_center",dashed=True,bold=False)
cl1=d.icon("Web SPA / Mobile","client","#232F3E",EX+16,my+50,32)
cl2=d.icon("Mobile app","mobile_client","#232F3E",EX+16,my+88,32) if False else None
d.group("Hệ thống ngoài",NV,EX,iy,200,200,icon="group_corporate_data_center",dashed=True,bold=False)
e=[("Cổng thanh toán","api_gateway",PK),("AI Worker","ec2",OR),("Cloudflare R2","s3",GR),("Google OAuth","cognito",RD)]
ids=[]
for k,(n,r,c) in enumerate(e):
    ids.append(d.icon(n,r,c,EX+16,iy+44+k*40,28))
d.group("Hạ tầng dữ liệu",PU,EX,cy+10,200,100,icon="group_corporate_data_center",dashed=True,bold=False)
pg=d.icon("PostgreSQL","rds",PU,EX+16,cy+40,28)
rd=d.icon("Redis","elasticache",PU,EX+16,cy+72,28)
# edges
d.edge(cl1,M,"HTTPS",f"exitX=0;exitY=0.5;entryX=1;entryY={66/mh};")
for i,(n,r,c) in zip(ids,e):
    pass
INTID=[c for c in d.cells if "Tầng integrations" in c][0].split('"')[1]
COREID=[c for c in d.cells if 'value="Tầng core"' in c][0].split('"')[1]
for k,i in enumerate(ids):
    d.edge(INTID,i,["HTTP","HMAC","S3 API","OAuth"][k],f"exitX=1;exitY={(58+k*40)/200};entryX=0;entryY=0.5;")
d.edge(COREID,pg,"SQL, RLS",f"exitX=1;exitY={54/120};entryX=0;entryY=0.5;")
d.edge(COREID,rd,"Cache",f"exitX=1;exitY={86/120};entryX=0;entryY=0.5;")
ly=cfy+80+30
legend(d,[("Modules",OR,110),("Integrations",PK,130),("Core",PU,90),("Common",GR,110),("Config",NV,100),("Hệ thống ngoài (icon)",NV,190)],X,ly)
d.save("/Users/anhnon/OCOPify/reports/drawio/SD-03.drawio",1400,ly+60)
