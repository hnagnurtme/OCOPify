import sys,json,collections
sys.path.insert(0,'.')
from rls import *
G=json.load(open('/Users/anhnon/OCOPify/reports/tools/groups.json'))['groups']
dom={t:i for i,x in enumerate(G) for t in x['tables']}
T={t['name']:t for t in d}
M=collections.Counter()
for t in d:
    for c in t['constraints']:
        if c['type']=='f': M[(dom[t['name']],dom[c['ref_table']])]+=1
roles=['Tài khoản, phiên đăng nhập, OAuth2, sổ địa chỉ/ngân hàng/thẻ của người dùng, pháp nhân HTX, thành viên, hồ sơ đăng ký HTX, chứng nhận OCOP, tài khoản nhận tiền, chế tài đình chỉ.',
'Danh mục địa giới (vùng, tỉnh, phường/xã), danh mục sản phẩm, sản phẩm và biến thể, hình ảnh/media, chứng nhận sản phẩm, bộ sưu tập của HTX, nội dung trang chủ (banner, story, section).',
'Đơn hàng, đơn con theo HTX, dòng hàng, lịch sử trạng thái, giữ kho, thanh toán, hoàn tiền, webhook, sổ cái tài chính và sổ cái HTX, đối soát vận chuyển, đợt chi trả (payout), thuế.',
'Vận đơn, nhật ký gọi hãng vận chuyển, đánh giá RTO, tranh chấp và bằng chứng, hội thoại chat, phiếu hỗ trợ, thông báo, outbox sự kiện, hạn mức và lượt mua AI của HTX.',
'Giỏ hàng, voucher sàn và voucher HTX, ngân sách khuyến mãi, Flash Sale, đánh giá sản phẩm, hành vi duyệt web, nhật ký kiểm toán (audit log).']
dn=['Định danh, OAuth2, HTX, Hồ sơ OCOP, Chế tài','Địa lý, Danh mục, Sản phẩm, Media, Trang chủ','Đơn hàng, Kho, Thanh toán, Sổ cái, Đối soát, Payout, Thuế','Vận đơn, Tranh chấp, RTO, Chat, Thông báo, Hạn mức AI','Giỏ hàng, Khuyến mãi, Flash Sale, Đánh giá, Kiểm toán']
cnt=collections.Counter(cls.values())
o=[]
w=o.append
w('''# SD-29: Bản đồ miền dữ liệu (73 bảng, 5 miền, phạm vi RLS)

- **Mã sơ đồ:** SD-29
- **Nhóm:** Cơ sở dữ liệu và ERD
- **Tệp nguồn thiết kế:** [SD-29.drawio](../drawio/SD-29.drawio)
- **Nguồn đối chiếu:** lược đồ PostgreSQL sau khi chạy đủ 53 migration Drizzle (`apps/api/drizzle/`), `apps/api/src/core/database/sql/00-roles.sql`, `99-grants.sql`, `request-context.ts`, `transaction.manager.ts`, `docs/adr/0003-rls-thay-vi-loc-o-tang-ung-dung.md`

---

## 1. Hình ảnh sơ đồ

![SD-29 Bản đồ miền dữ liệu, 73 bảng](../image/SD-29.png)

*Hình 6.1. Bản đồ miền dữ liệu: 5 miền, mỗi bảng là một ô nhỏ kèm chấm màu thể hiện lớp RLS; mũi tên dày là số khoá ngoại (FK) giữa các miền.*

---

## 2. Tổng quan

Cơ sở dữ liệu OCOPify gồm **73 bảng, 1017 cột, 178 khoá ngoại**, được chia thành **5 miền** theo ranh giới nghiệp vụ của Modular Monolith. Việc chia miền chỉ phục vụ đọc hiểu và tách các sơ đồ ERD (SD-30 đến SD-34); trong PostgreSQL tất cả bảng nằm chung schema `public`.

Cả 73 bảng đều bật `ENABLE` và `FORCE ROW LEVEL SECURITY`, mỗi bảng có đúng **một policy** `<bảng>_access_policy` áp cho mọi lệnh (`ALL`). Quy tắc truy cập dựa trên các biến phiên `app.access_mode`, `app.vendor_id`, `app.user_id`, `app.visitor_id` do `TransactionManager` đặt bằng `set_config(..., true)` ở đầu mỗi giao dịch (ADR-0003). Nếu một truy vấn chạy ngoài `TransactionManager` thì `app.access_mode` không được đặt và mọi nhánh policy đều sai, tức là không đọc được dòng nào.

Hai vai trò kết nối liên quan: `boilerplate_app` (DML, `NOBYPASSRLS`, dùng khi API chạy) và `boilerplate_owner` (DDL, chạy migration). Nhiều policy có nhánh mở đầu `CASE WHEN CURRENT_USER = 'boilerplate_owner' THEN true`, để migration và job bảo trì không bị chính RLS chặn.

---

## 3. Năm miền dữ liệu

| Miền | Số bảng | Bảng | Vai trò |
| :-- | :-: | :-- | :-- |''')
for i,g in enumerate(G):
    w(f"| **{i+1}. {dn[i]}** ({g['code']}) | {len(g['tables'])} | {', '.join('`'+t+'`' for t in g['tables'])} | {roles[i]} |")
w(f"| **Tổng** | **{len(dom)}** | | |")
w('''
### 3.1. Ma trận khoá ngoại giữa các miền

Mỗi ô là số FK có bảng con thuộc miền ở **hàng** và bảng cha thuộc miền ở **cột**. Đường chéo là FK nội bộ miền. Tổng toàn ma trận là 178.

| Từ \\ Đến | 1 | 2 | 3 | 4 | 5 | Tổng đi |
| :-- | :-: | :-: | :-: | :-: | :-: | :-: |''')
for a in range(5):
    w(f"| **{a+1}** | "+' | '.join(str(M[(a,b)]) if M[(a,b)] else '·' for b in range(5))+f" | {sum(M[(a,b)] for b in range(5))} |")
w("| **Tổng đến** | "+' | '.join(str(sum(M[(a,b)] for a in range(5))) for b in range(5))+f" | {sum(M.values())} |")
inter=sum(v for (a,b),v in M.items() if a!=b)
w(f'''
Nhận xét: {sum(v for (a,b),v in M.items() if a==b)} FK nằm trong nội bộ miền và {inter} FK đi giữa các miền. Miền 1 (định danh, HTX) là miền được tham chiếu nhiều nhất ({sum(M[(a,0)] for a in range(5) if a!=0)} FK từ các miền khác), vì hầu hết dữ liệu nghiệp vụ gắn với `users` hoặc `vendors`. Miền 3 (đơn hàng) gửi nhiều FK nhất sang miền 1 ({M[(2,0)]} FK). Trên hình chỉ vẽ các cặp có từ 5 FK trở lên; các cặp nhỏ hơn (miền 3 đến 2: {M[(2,1)]} FK, miền 3 đến 5: {M[(2,4)]}, miền 4 đến 2: {M[(3,1)]}, miền 1 đến 3: {M[(0,2)]}, miền 3 đến 4: {M[(2,3)]}) chỉ xuất hiện trong ma trận.

---

## 4. Các lớp phạm vi RLS

Mỗi bảng được xếp vào đúng một trong 5 lớp, suy ra từ biểu thức `USING` của policy theo thứ tự ưu tiên: có nhánh `public` thì là lớp công khai; nếu không, có đồng thời nhánh `vendor` và `customer`/`visitor` thì là đa vai trò; chỉ có `vendor` thì theo HTX; chỉ có `customer`/`visitor` thì chủ sở hữu; còn lại chỉ admin. Nhánh `admin` luôn có mặt ở cả 73 policy, nên mọi lớp đều cho admin toàn quyền.

| Lớp (chấm màu) | Số bảng | Ý nghĩa | Ví dụ biểu thức USING (rút gọn) |
| :-- | :-: | :-- | :-- |
| Công khai, public-read (xanh lá) | {cnt['P']} | Khách chưa đăng nhập (`public`) đọc được các dòng đã công bố và còn hiệu lực; HTX thấy thêm dòng của mình. | `products`: `admin OR (vendor AND vendor_id = app.vendor_id) OR (public AND catalog_product_is_public(id))` |
| Chủ sở hữu (xanh dương) | {cnt['C']} | Người mua chỉ thấy dòng thuộc về mình qua `user_id` hoặc `buyer_id`; khách vãng lai qua `browsing_session_id` (`visitor`). | `orders`: `admin OR (customer AND buyer_id = app.user_id)` |
| Theo HTX (cam) | {cnt['V']} | HTX chỉ thấy dòng có `vendor_id` bằng HTX hiện hành; người mua không truy cập trực tiếp. | `payout_items`: `admin OR (vendor AND vendor_id = app.vendor_id)` |
| Đa vai trò (tím) | {cnt['M']} | Cả HTX (`vendor_id`) và người mua (`buyer_id`/`customer_id`, hoặc qua bảng cha bằng `EXISTS`) cùng thấy phần của mình. | `disputes`: `admin OR (vendor AND vendor_id = app.vendor_id) OR (customer AND buyer_id = app.user_id)` |
| Chỉ admin / hệ thống (xám) | {cnt['A']} | Chỉ chế độ `admin` (back-office, job nền, webhook) đọc và ghi; HTX và người mua không có nhánh nào. | `sessions`: `app.access_mode = 'admin'` |

Một số điểm cần lưu ý khi đọc phân lớp:

- `users` có cột `vendor_id` nên policy chỉ có nhánh `admin` và `vendor`; việc người dùng đọc hồ sơ của chính mình đi qua luồng xác thực, không qua nhánh `customer` của bảng này.
- `outbox_events` cho phép cả ba chế độ `admin`, `customer`, `vendor` mà không lọc dòng (bảng là hàng đợi sự kiện, ghi trong giao dịch nghiệp vụ), nên được xếp vào lớp đa vai trò.
- `vendor_collection_products` chỉ có nhánh `EXISTS` trên `vendor_collections`, tức thừa hưởng RLS của bảng cha (có nhánh công khai), nên xếp vào lớp công khai.
- Các bảng con như `cart_items`, `chat_messages`, `dispute_evidence`, `support_ticket_messages`, `product_images` lọc bằng `EXISTS` trên bảng cha để không cần lặp lại cột chủ sở hữu.
- `99-grants.sql` bổ sung lớp bảo vệ thứ hai: thu hồi `DELETE` của `boilerplate_app` trên các bảng danh mục/sản phẩm (xoá mềm bằng `deleted_at`), và thu hồi `UPDATE`, `DELETE` trên `product_interactions` (chỉ ghi thêm).

---

## 5. Chi tiết RLS từng bảng

Cột policy ghi: tên policy, lệnh áp dụng (`ALL`), và vai trò DB được gán (`app` = `boilerplate_app`, `owner` = `boilerplate_owner`). Bảng được nhóm theo miền, thứ tự như trong `groups.json`.

| Bảng | Lớp RLS | Policy (tên, lệnh, vai trò) |
| :-- | :-- | :-- |''')
short={'P':'Công khai','C':'Chủ sở hữu','V':'Theo HTX','M':'Đa vai trò','A':'Chỉ admin'}
dot={k:c for k,_,c in CL}
for i,g in enumerate(G):
    w(f"| **Miền {i+1}: {dn[i]}** | | |")
    for t in g['tables']:
        p=T[t]['policies'][0]
        r=', '.join(x.replace('boilerplate_','') for x in p['roles'])
        w(f"| `{t}` | {short[cls[t]]} | `{p['name']}`, {p['cmd']}, {r} |")
open('/Users/anhnon/OCOPify/reports/docs/SD-29.md','w').write('\n'.join(o).replace("{cnt","{cnt")+'\n')
print(dict(cnt),dict(M))
