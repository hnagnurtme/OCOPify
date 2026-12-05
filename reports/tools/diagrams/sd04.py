from lib import *
d=D()
OR,PU,GR,RD,PK,NV,NW="#ED7100","#C925D1","#7AA116","#DD344C","#E7157B","#232F3E","#8C4FFF"
d.text("SD-04  Monorepo, phân tầng frontend và hợp đồng API",40,16,1000,34,fs=22,bold=True)
d.text("pnpm workspace + Turborepo: kiểu dữ liệu đi một chiều từ backend sang web và mobile",40,50,1000,22,fs=13,color="#5A6B86")
Y=100;H=250
bg=d.group("Backend (apps)",OR,40,Y,260,H,icon="group_ec2_instance_contents")
api=d.tile("api",OR,70,Y+50,200,44,fs=12)
aiw=d.tile("ai-worker",OR,70,Y+150,200,44,fs=12)
pk=d.group("Hợp đồng dùng chung (packages)",PU,420,Y,300,H,icon="group_ec2_instance_contents")
ct=d.tile("api-contract",PU,450,Y+50,240,44,fs=12)
st=d.tile("shared-types",PU,450,Y+176,240,44,fs=12)
fg=d.group("Frontend (apps)",NW,840,Y,260,H,icon="group_ec2_instance_contents")
web=d.tile("web",NW,870,Y+50,200,44,fs=12)
mob=d.tile("mobile",NW,870,Y+150,200,44,fs=12)
# CI drift
ci=d.tile("CI: OpenAPI drift",PK,450,Y+114,240,40,fs=12)
# layering
lg=d.group("Phân tầng web và mobile",GR,1180,Y,220,380,icon="group_ec2_instance_contents")
names=["app","features","entities","shared","lib","config"]
for k,n in enumerate(names):
    d.tile(n,GR,1230,Y+44+k*54,150,36,fs=12)
d.raw_edge(1205,Y+50,1205,Y+44+5*54+36,"",style=f"strokeColor={GR};strokeWidth=5;endArrow=block;endSize=2;")
# config group
cg=d.group("Cấu hình dùng chung (packages)",NV,40,Y+H+120,1060,100,icon="group_corporate_data_center",dashed=True,bold=False)
d.tile("tsconfig",NV,200,Y+H+160,240,40,fs=12)
d.tile("eslint-config",NV,700,Y+H+160,240,40,fs=12)
# edges
d.edge(api,ct,"OpenAPI","exitX=1;exitY=0.5;entryX=0;entryY=0.5;")
d.edge(ct,fg,"Kiểu API",f"exitX=1;exitY=0.5;entryX=0;entryY={72/H};")
d.edge(st,bg,"Zod, CASL",f"exitX=0;exitY=0.5;entryX=1;entryY={198/H};")
d.edge(st,fg,"Zod, CASL",f"exitX=1;exitY=0.5;entryX=0;entryY={198/H};")
d.edge(ci,ct,"kiểm tra","exitX=0.5;exitY=0;entryX=0.5;entryY=1;strokeColor=#E7157B;dashed=1;")
d.edge(fg,lg,"áp dụng",f"exitX=1;exitY=0.9;entryX=0;entryY={0.9*H/380};")
d.edge(cg,bg,"extends","exitX=0.12;exitY=0;entryX=0.5;entryY=1;dashed=1;")
d.edge(cg,fg,"extends","exitX=0.88;exitY=0;entryX=0.5;entryY=1;dashed=1;")
ly=Y+H+120+100+40
legend(d,[("Backend",OR,100),("Hợp đồng / types",PU,150),("Frontend",NW,100),("Phân tầng",GR,100),("Cấu hình",NV,100),("CI",PK,60)],40,ly)
d.save("/Users/anhnon/OCOPify/reports/drawio/SD-04.drawio",1440,ly+60)
