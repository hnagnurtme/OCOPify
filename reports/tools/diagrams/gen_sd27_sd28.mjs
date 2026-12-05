import { writeFileSync } from 'node:fs';
const C = {
  blue:['#DAE8FC','#6C8EBF'], green:['#D5E8D4','#82B366'], dgreen:['#A5D6A7','#1B5E20'],
  red:['#F8CECC','#B85450'], amber:['#FFE6CC','#D79B00'], yellow:['#FFF2CC','#D6B656'], grey:['#F5F5F5','#999999'], purple:['#E1D5E7','#9673A6'],
};
const esc = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
class D {
  constructor(){ this.cells=[]; this.n=2; this.ids={}; }
  id(){ return 'c'+(this.n++); }
  text(x,y,w,h,html,style=''){ const id=this.id(); this.cells.push(`<mxCell id="${id}" value="${esc(html)}" style="text;html=1;whiteSpace=wrap;align=left;verticalAlign=top;${style}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`); return id; }
  panel(x,y,w,h,title,color='#94A3B8'){ const id=this.id(); this.cells.push(`<mxCell id="${id}" value="${esc(title)}" style="rounded=1;arcSize=2;html=1;whiteSpace=wrap;fillColor=none;strokeColor=${color};dashed=1;dashPattern=6 4;align=left;verticalAlign=top;spacingLeft=10;spacingTop=4;fontStyle=1;fontSize=12;fontColor=#334155;" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`); return id; }
  state(key,x,y,code,sub,col,w=170,h=54,extra=''){
    const id=this.id(); this.ids[key]=id; const [f,s]=C[col];
    const v=`<b>${code}</b>`+(sub?`<br><font style="font-size:9px" color="#666666">${sub}</font>`:'');
    this.cells.push(`<mxCell id="${id}" value="${esc(v)}" style="rounded=1;arcSize=40;whiteSpace=wrap;html=1;fillColor=${f};strokeColor=${s};fontSize=12;fontColor=#222222;${extra}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`);
    this.geo = this.geo||{}; this.geo[key]={x,y,w,h}; return id; }
  init(key,x,y){ const id=this.id(); this.ids[key]=id; this.cells.push(`<mxCell id="${id}" value="" style="ellipse;html=1;fillColor=#000000;strokeColor=#000000;" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="20" height="20" as="geometry"/></mxCell>`); this.geo=this.geo||{}; this.geo[key]={x,y,w:20,h:20}; }
  fin(key,x,y){ const id=this.id(); this.ids[key]=id; this.cells.push(`<mxCell id="${id}" value="" style="ellipse;html=1;shape=endState;fillColor=#000000;strokeColor=#000000;" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="26" height="26" as="geometry"/></mxCell>`); this.geo[key]={x,y,w:26,h:26}; }
  edge(a,b,label,o={}){
    const id=this.id(); let st='edgeStyle=orthogonalEdgeStyle;rounded=1;orthogonalLoop=1;html=1;endArrow=block;endFill=1;fontSize=10;labelBackgroundColor=#ffffff;strokeColor=#333333;';
    if(o.exit) st+=`exitX=${o.exit[0]};exitY=${o.exit[1]};exitDx=0;exitDy=0;`;
    if(o.entry) st+=`entryX=${o.entry[0]};entryY=${o.entry[1]};entryDx=0;entryDy=0;`;
    if(o.dashed) st+='dashed=1;strokeColor=#B85450;fontColor=#B85450;';
    if(o.lab==='left') st+='labelPosition=left;verticalLabelPosition=middle;align=right;verticalAlign=middle;';
    if(o.lab==='right') st+='labelPosition=right;verticalLabelPosition=middle;align=left;verticalAlign=middle;';
    if(o.lab==='above') st+='verticalLabelPosition=top;verticalAlign=bottom;';
    if(o.lab==='below') st+='verticalLabelPosition=bottom;verticalAlign=top;';
    const pts=(o.pts||[]).map(p=>`<mxPoint x="${p[0]}" y="${p[1]}"/>`).join('');
    const tgt = this.ids[b]??b, src=this.ids[a]??a;
    this.cells.push(`<mxCell id="${id}" value="${esc(label||'')}" style="${st}" edge="1" parent="1" source="${src}" target="${tgt}"><mxGeometry relative="1" as="geometry">${pts?`<Array as="points">${pts}</Array>`:''}</mxGeometry></mxCell>`); }
  xml(name,w,h){ return `<?xml version="1.0" encoding="UTF-8"?>
<mxfile host="app.diagrams.net" version="24.7.17" type="device"><diagram id="${name}" name="${name}"><mxGraphModel dx="1400" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${w}" pageHeight="${h}" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>${this.cells.join('\n')}</root></mxGraphModel></diagram></mxfile>`; }
  legend(x,y,items){
    this.panel(x,y,1000,70,'Chú giải');
    this.init('lg0',x+14,y+34); this.text(x+40,y+34,90,20,'trạng thái đầu','fontSize=10;');
    this.fin('lg1',x+130,y+31); this.text(x+162,y+34,90,20,'trạng thái cuối','fontSize=10;');
    let cx=x+270; for(const [col,t] of items){ const [f,s]=C[col]; const id=this.id(); this.cells.push(`<mxCell id="${id}" value="" style="rounded=1;arcSize=40;html=1;fillColor=${f};strokeColor=${s};" vertex="1" parent="1"><mxGeometry x="${cx}" y="${y+34}" width="28" height="16" as="geometry"/></mxCell>`); this.text(cx+32,y+34,100,20,t,'fontSize=10;'); cx+=Math.max(100,t.length*6.5+45); }
  }
}
export { D };

// ---------------- SD-27 ----------------
{
const d=new D();
d.text(30,10,1500,30,'<b>SD-27  Vòng đời đơn hàng con (sub_orders) và các trục ký quỹ, chi trả, vận đơn</b>','fontSize=18;');
d.text(30,38,1500,20,'Nhãn cạnh là tác nhân hoặc sự kiện kích hoạt; điều kiện và tác động phụ xem bảng chuyển trạng thái trong tài liệu.','fontSize=10;fontColor=#666666;');
d.panel(20,64,1980,560,'1. sub_orders.status');
const Y=140;
d.init('i1',185,78); d.init('i2',438,78);
d.state('PP',100,Y,'PENDING_PAYMENT','chờ thanh toán','blue');
d.state('AC',360,Y,'AWAITING_CONFIRMATION','chờ HTX xác nhận','green',190,54);
d.state('CF',650,Y,'CONFIRMED','đã xác nhận','green');
d.state('PK',910,Y,'PACKING','đang đóng gói','green');
d.state('SH',1170,Y,'SHIPPING','đang giao','green');
d.state('DV',1430,Y,'DELIVERED','đã giao','green');
d.state('CP',1690,Y,'COMPLETED','hoàn tất','dgreen',170,54,'strokeWidth=2;');
d.fin('f1',1910,Y+14);
d.edge('i1','PP','đặt online',{lab:'right',exit:[0.5,1],entry:[0.5,0]});
d.edge('i2','AC','đặt COD',{lab:'right',exit:[0.5,1],entry:[0.5,0]});
d.edge('PP','AC','IPN thành công');
d.edge('AC','CF','vendor xác nhận');
d.edge('CF','PK','vendor đóng gói');
d.edge('PK','SH','bàn giao ĐVVC');
d.edge('SH','DV','ĐVVC giao xong');
d.edge('DV','CP','khách xác nhận');
d.edge('CP','f1','');
// cancelled
d.state('CX',650,340,'CANCELLED','đã hủy','red');
d.edge('PP','CX','hết 15 phút / khách hủy',{exit:[0.5,1],entry:[0.5,1],pts:[[185,450],[735,450]]});
d.edge('AC','CX','khách hủy / vendor hủy',{exit:[0.8,1],entry:[0.2,0],pts:[[512,280],[684,280]]});
d.edge('CF','CX','vendor duyệt hủy',{exit:[0.5,1],entry:[0.5,0],lab:'left'});
d.edge('PK','CX','vendor duyệt hủy',{exit:[0.5,1],entry:[0.8,0],pts:[[995,280],[786,280]]});
d.edge('CX','AC','IPN muộn',{dashed:1,exit:[0,0.5],entry:[0.2,1],pts:[[398,367]],lab:'above'});
// disputed / returned
d.state('DS',1430,320,'DISPUTED','đang khiếu nại','amber');
d.state('RT',1690,500,'RETURNED','đã trả hàng','red');
d.fin('f2',1762,590);
d.edge('DV','DS','khiếu nại ≤72h',{exit:[0.25,1],entry:[0.25,0],lab:'left'});
d.edge('DS','DV','từ chối khiếu nại',{exit:[0.75,0],entry:[0.75,1],lab:'right'});
d.edge('DS','CP','hoàn tiền, giữ hàng',{exit:[1,0.5],entry:[0.5,1],pts:[[1775,347]]});
d.edge('DS','RT','nhận lại hàng trả',{exit:[0.5,1],entry:[0,0.3],pts:[[1515,515]]});
d.edge('SH','RT','HTX nhận hàng RTO',{exit:[0.5,1],entry:[0,0.7],pts:[[1255,538]]});
d.edge('DV','RT','hoàn tiền voucher',{exit:[0.5,0],entry:[1,0.5],pts:[[1515,90],[1960,90],[1960,527]],lab:'left'});
d.edge('RT','f2','');
// secondary axes
d.panel(20,650,640,340,'2. sub_orders.escrow_status');
d.init('ei',175,695);
d.state('EH',110,745,'HOLDING','tạm giữ','yellow',150,54);
d.state('EF',430,745,'FROZEN','đóng băng','amber',150,54);
d.state('ER',110,925,'RELEASED','đã giải ngân','dgreen',150,54,'strokeWidth=2;');
d.state('EX',430,925,'REFUNDED','đã hoàn khách','red',150,54);
d.fin('ef1',290,939); d.fin('ef2',610,939);
d.edge('ei','EH','tạo đơn',{lab:'right',exit:[0.5,1],entry:[0.5,0]});
d.edge('EH','EF','khiếu nại · RTO · phong tỏa',{exit:[1,0.3],entry:[0,0.3],lab:'above'});
d.edge('EF','EH','từ chối · mở phong tỏa',{exit:[0,0.7],entry:[1,0.7],lab:'below'});
d.edge('EH','ER','duyệt chi',{exit:[0.3,1],entry:[0.3,0],lab:'left'});
d.edge('EF','EX','hoàn tiền duyệt',{exit:[0.75,1],entry:[0.75,0],lab:'right'});
d.edge('EH','EX','hủy · voucher · IPN muộn',{exit:[0.8,1],entry:[0.25,0],pts:[[230,880],[467,880]]});
d.edge('ER','ef1','');
d.edge('EX','ef2','');

d.panel(680,650,1320,340,'3. sub_orders.payout_status');
d.init('pi',835,695);
d.state('PH',770,745,'HOLDING','chờ đủ điều kiện','yellow',150,54);
d.state('PE',1040,745,'ELIGIBLE','đủ điều kiện chi','blue',150,54);
d.state('PR',1310,745,'PROCESSING','trong kỳ chi trả','blue',150,54);
d.state('PD',1580,745,'PAID','đã chi trả','dgreen',150,54,'strokeWidth=2;');
d.fin('pf',1790,759);
d.state('POH',1040,900,'ON_HOLD','chưa có mã ghi','grey',150,54,'dashed=1;');
d.edge('pi','PH','tạo đơn',{lab:'right',exit:[0.5,1],entry:[0.5,0]});
d.edge('PH','PE','chạy chu kỳ 4 cổng');
d.edge('PE','PR','lập kỳ chi trả');
d.edge('PR','PD','duyệt chi');
d.edge('PD','pf','');
d.edge('PH','PR','lập kỳ chi trả',{exit:[0.7,1],entry:[0.3,1],pts:[[875,840],[1355,840]],lab:'above'});
d.edge('PR','PH','hủy kỳ',{exit:[0.7,1],entry:[0.3,1],pts:[[1415,865],[815,865]],lab:'below'});

d.panel(20,1010,1980,380,'4. shipments.shipping_status (vận đơn thuận)');
d.init('si',185,1068);
d.state('SR',110,1118,'READY_TO_PICK','chờ lấy hàng','green',170,54);
d.state('SP',410,1118,'PICKED','đã lấy hàng','green',170,54);
d.state('ST',710,1118,'IN_TRANSIT','đang trung chuyển','green',170,54);
d.state('SO',1010,1118,'OUT_FOR_DELIVERY','đang phát','green',190,54);
d.state('SD',1330,1118,'DELIVERED','đã giao','dgreen',170,54,'strokeWidth=2;');
d.fin('sf',1560,1132);
d.state('SF',1010,1270,'DELIVERY_FAILED','giao thất bại','amber',190,54);
d.state('SG',1330,1270,'RETURNING','đang chuyển hoàn','red',170,54);
d.state('SE',1630,1270,'RETURNED','đã về HTX','red',170,54);
d.fin('sf2',1700,1350);
d.state('SC',110,1270,'CANCELLED','đã hủy','red',170,54);
d.edge('si','SR','tạo vận đơn',{lab:'right',exit:[0.5,1],entry:[0.5,0]});
d.edge('SR','SP','vendor bàn giao');
d.edge('SP','ST','ĐVVC cập nhật');
d.edge('ST','SO','ĐVVC cập nhật');
d.edge('SO','SD','giao xong');
d.edge('SD','sf','');
d.edge('SO','SF','giao thất bại',{exit:[0.3,1],entry:[0.3,0],lab:'left'});
d.edge('SF','SO','giao lại',{exit:[0.7,0],entry:[0.7,1],lab:'right'});
d.edge('SF','SG','lần 3',{});
d.edge('SG','SE','về tới HTX');
d.edge('SE','sf2','');
d.edge('SR','SC','hủy trước khi lấy',{lab:'right'});
d.legend(20,1410,[['blue','giai đoạn thanh toán'],['green','giai đoạn thực hiện'],['amber','ngoại lệ'],['red','kết thúc tiêu cực'],['dgreen','kết thúc tích cực']]);
writeFileSync('reports/drawio/SD-27.drawio',d.xml('SD-27',2040,1520));
}
// ---------------- SD-28 ----------------
{
const d=new D();
d.text(30,10,1200,30,'<b>SD-28  Vòng đời hồ sơ HTX và lượt thanh toán</b>','fontSize=18;');
d.text(30,38,1200,20,'Nhãn cạnh là tác nhân hoặc sự kiện kích hoạt; điều kiện và tác động phụ xem bảng chuyển trạng thái trong tài liệu.','fontSize=10;fontColor=#666666;');
d.panel(20,64,1140,520,'1. vendor_applications.status');
const cont=d.panel(40,100,650,360,'hồ sơ đang mở','#9E9E9E');
d.init('i',60,167);
d.state('D',160,150,'DRAFT','bản nháp','blue');
d.state('S',480,150,'SUBMITTED','đã nộp, chờ duyệt','green');
d.state('N',160,360,'NEED_INFO','cần bổ sung','amber');
d.state('R',480,360,'RESUBMITTED','nộp lại, chờ duyệt','green');
d.state('A',860,150,'ACCEPTED','đã duyệt','dgreen',170,54,'strokeWidth=2;');
d.state('J',860,360,'REJECTED','bị từ chối','red');
d.state('W',280,510,'WITHDRAWN','đã rút hồ sơ','red');
d.fin('fa',1070,164); d.fin('fj',1070,374); d.fin('fw',490,524);
d.edge('i','D','người dùng tạo',{lab:'above'});
d.edge('D','S','chủ hồ sơ nộp');
d.edge('S','A','admin duyệt');
d.edge('S','N','admin yêu cầu bổ sung',{exit:[0.2,1],entry:[0.5,0],pts:[[514,270],[245,270]]});
d.edge('N','R','chủ hồ sơ nộp lại',{exit:[1,0.3],entry:[0,0.3],lab:'above'});
d.edge('R','N','admin yêu cầu bổ sung',{exit:[0,0.7],entry:[1,0.7],lab:'below'});
d.edge('S','J','admin từ chối',{exit:[1,0.85],entry:[0,0.3],pts:[[760,196],[760,376]],lab:'left'});
d.edge('R','J','admin từ chối',{exit:[1,0.7],entry:[0,0.7],lab:'below'});
d.edge('R','A','admin duyệt',{exit:[0.85,0],entry:[0.5,1],pts:[[625,310],[945,310]],lab:'above'});
d.edge(cont,'W','chủ hồ sơ rút',{exit:[0.5,1],entry:[0.5,0],lab:'right'});
d.edge('A','fa',''); d.edge('J','fj',''); d.edge('W','fw','');

d.panel(20,640,1140,390,'2. payments.status');
d.init('pi',325,675);
d.state('P',240,720,'PENDING','chờ thanh toán','blue');
d.state('SU',600,720,'SUCCEEDED','đã nhận tiền','dgreen',170,54,'strokeWidth=2;');
d.fin('psf',850,734);
d.state('F',40,890,'FAILED','cổng báo lỗi','red');
d.state('E',240,890,'EXPIRED','hết hạn','red');
d.state('C',440,890,'CANCELLED','đã hủy','red');
d.fin('pff',112,980);
d.edge('pi','P','khởi tạo QR/link',{lab:'right',exit:[0.5,1],entry:[0.5,0]});
d.edge('P','SU','IPN thành công');
d.edge('SU','psf','');
d.edge('P','F','cổng báo lỗi',{exit:[0.15,1],entry:[0.5,0],pts:[[266,830],[125,830]]});
d.edge('P','E','hết 15 phút',{exit:[0.5,1],entry:[0.5,0],lab:'right'});
d.edge('P','C','khách đổi phương thức / hủy',{exit:[0.85,1],entry:[0.5,0],pts:[[384,830],[525,830]]});
d.edge('F','pff','');
d.edge('C','SU','IPN muộn',{dashed:1,exit:[1,0.5],entry:[0.5,1],pts:[[690,917]],lab:'above'});
d.edge('E','SU','IPN muộn',{dashed:1,exit:[0.5,1],entry:[0.85,1],pts:[[325,990],[745,990]],lab:'below'});
d.legend(20,1050,[['blue','giai đoạn thanh toán'],['green','giai đoạn xét duyệt'],['amber','ngoại lệ'],['red','kết thúc tiêu cực'],['dgreen','kết thúc tích cực']]);
writeFileSync('reports/drawio/SD-28.drawio',d.xml('SD-28',1200,1160));
}
