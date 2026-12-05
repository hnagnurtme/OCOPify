import json,re
d=json.load(open('/Users/anhnon/OCOPify/reports/schema/schema-catalog.json'))
CL=[('P','Công khai (public-read)','#16A34A'),('C','Chủ sở hữu (user_id / buyer_id)','#2563EB'),('V','Theo HTX (vendor_id)','#F59E0B'),('M','Đa vai trò (HTX + chủ sở hữu)','#9333EA'),('A','Chỉ admin / hệ thống','#64748B')]
def classify(t):
    u=t['policies'][0]['using']
    pub="'public'" in u
    ven="'vendor'" in u
    cus="'customer'" in u or "'visitor'" in u
    if pub: return 'P'
    if ven and cus: return 'M'
    if ven: return 'V'
    if cus: return 'C'
    if "EXISTS" in u and "vendor_collections" in u: return 'P'
    return 'A'
cls={t['name']:classify(t) for t in d}
