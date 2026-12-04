# -*- coding: utf-8 -*-
"""Sinh reports/docs/SD-30.md.
Phần cơ học (kiểu, NULL, mặc định, khoá, CHECK, chỉ mục, policy) đọc từ schema/schema-catalog.json;
phần nghĩa nghiệp vụ lấy từ meta_sd30_a.py và meta_sd30_b.py."""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from meta_sd30_a import META_A
from meta_sd30_b import META_B

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
CAT = {t['name']: t for t in json.load(open(f'{ROOT}/schema/schema-catalog.json', encoding='utf-8'))}
GRP = [g for g in json.load(open(f'{ROOT}/tools/groups.json', encoding='utf-8'))['groups'] if g['code'] == 'SD-30'][0]
META = {**META_A, **META_B}
ACT = {'a': 'NO ACTION', 'r': 'RESTRICT', 'c': 'CASCADE', 'n': 'SET NULL', 'd': 'SET DEFAULT', ' ': '-'}

def esc(s):
    return str(s).replace('|', '\\|').replace('\n', ' ')

def cons_of(t, col):
    out = []
    for k in t['constraints']:
        if col not in (k['cols'] or []):
            continue
        if k['type'] == 'p':
            out.append('PK')
        elif k['type'] == 'f':
            out.append(f"FK → `{k['ref_table']}.{k['ref_cols'][0]}`")
        elif k['type'] == 'u':
            out.append(f"UQ `{k['name']}`" + (' (cùng với cột khác)' if len(k['cols']) > 1 else ''))
        elif k['type'] == 'c':
            out.append(f"CHECK `{k['name']}`")
    for i in t['indexes']:
        d = i['def']
        if d.startswith('CREATE UNIQUE INDEX') and not any(k['name'] == i['name'] for k in t['constraints']):
            cols = [c.strip() for c in re.search(r'USING \w+ \(([^)]*)\)', d).group(1).split(',')]
            if col in cols:
                out.append(f"UQ một phần `{i['name']}`" if ' WHERE ' in d else f"UQ `{i['name']}`")
    return '<br>'.join(out) if out else '-'

def idx_kind(d):
    kind = re.search(r'USING (\w+)', d).group(1)
    u = d.startswith('CREATE UNIQUE')
    p = ' WHERE ' in d
    if u and p: return f'unique + partial ({kind})'
    if u: return f'unique ({kind})'
    if p: return f'partial ({kind})'
    return kind

def idx_cols(d):
    c = re.search(r'USING \w+ \(([^)]*)\)', d).group(1)
    w = re.search(r' WHERE (.*)$', d)
    return f'`{c}`' + (f' WHERE `{w.group(1)}`' if w else '')

def check_text(k):
    d = re.sub(r'^CHECK \(\((.*)\)\)$', r'\1', k['def'])
    d = d.replace('::text', '')
    return d

def table_md(idx, name):
    t, m = CAT[name], META[name]
    L = [f"### 3.{idx} `{name}` — {m['vi']}", '']
    L += [f"**Mục đích.** {m['purpose']}", '', f"**Module sở hữu.** {m['module']}", '', f"**Vòng đời bản ghi.** {m['life']}", '']
    L += [f"**Các cột ({len(t['columns'])} cột).**", '',
          '| # | Cột | Kiểu | NULL | Mặc định | Ràng buộc (PK/FK/UQ/CHECK) | Ý nghĩa |', '|---|---|---|---|---|---|---|']
    for n, c in enumerate(t['columns'], 1):
        assert c['name'] in m['cols'], (name, c['name'])
        df = f"`{c['default']}`" if c['default'] else '-'
        L.append(f"| {n} | `{c['name']}` | `{c['type']}` | {'NOT NULL' if c['not_null'] else 'NULL'} | {esc(df)} | {cons_of(t, c['name'])} | {esc(m['cols'][c['name']])} |")
    extra = set(m['cols']) - {c['name'] for c in t['columns']}
    assert not extra, (name, extra)
    L.append('')
    fks = [k for k in t['constraints'] if k['type'] == 'f']
    L += ['**Khoá ngoại.**', '']
    if fks:
        L += ['| Cột | Tham chiếu | Bắt buộc? | ON DELETE | ON UPDATE | Bản số | Giải thích |', '|---|---|---|---|---|---|---|']
        notnull = {c['name']: c['not_null'] for c in t['columns']}
        for k in sorted(fks, key=lambda k: [c['name'] for c in t['columns']].index(k['cols'][0])):
            col = k['cols'][0]
            req = 'Bắt buộc' if notnull[col] else 'Tuỳ chọn'
            card = '1–n' if notnull[col] else '0..1–n'
            expl = m['fk'].get(col)
            assert expl, (name, col)
            L.append(f"| `{col}` | `{k['ref_table']}.{k['ref_cols'][0]}` | {req} | {ACT[k['on_delete']]} | {ACT[k['on_update']]} | {card} | {esc(expl)} |")
    else:
        L.append('Bảng không có khoá ngoại.')
    L.append('')
    checks = [k for k in t['constraints'] if k['type'] == 'c']
    L += ['**Ràng buộc CHECK.**', '']
    if checks:
        L += ['| Tên | Điều kiện | Ý nghĩa |', '|---|---|---|']
        for k in checks:
            assert k['name'] in m['check'], (name, k['name'])
            L.append(f"| `{k['name']}` | `{esc(check_text(k))}` | {esc(m['check'][k['name']])} |")
        assert set(m['check']) <= {k['name'] for k in checks}, (name, set(m['check']) - {k['name'] for k in checks})
    else:
        L.append('Bảng không có ràng buộc CHECK (giá trị hợp lệ do ứng dụng kiểm soát).')
    L.append('')
    L += ['**Chỉ mục và UNIQUE.**', '', '| Tên | Cột | Loại | Mục đích |', '|---|---|---|---|']
    for i in t['indexes']:
        assert i['name'] in m['idx'], (name, i['name'])
        L.append(f"| `{i['name']}` | {esc(idx_cols(i['def']))} | {idx_kind(i['def'])} | {esc(m['idx'][i['name']])} |")
    L.append('')
    L += ['**RLS.**', '', f"- ENABLE ROW LEVEL SECURITY: {'có' if t['rls'] else 'không'}; FORCE ROW LEVEL SECURITY: {'có' if t['force_rls'] else 'không'}.",
          '| Policy | Lệnh | Vai trò | Quy tắc |', '|---|---|---|---|']
    pol = t['policies'] or []
    for p in pol:
        L.append(f"| `{p['name']}` | {p['cmd']} | {', '.join(p['roles'])} | {esc(m['rls'])} |")
    L.append('')
    L += ['**Triggers.**', '', m['trg'], '']
    if t['triggers']:
        for tr in t['triggers']:
            assert tr['name'] in m['trg'], (name, tr['name'])
    return '\n'.join(L)

TITLE = GRP['title']
tables = GRP['tables']
total_cols = sum(len(CAT[n]['columns']) for n in tables)

HEAD = f"""# SD-30: {TITLE}

- **Mã sơ đồ:** SD-30
- **Nhóm:** Cơ sở dữ liệu và ERD (Database)
- **Số lượng bảng:** {len(tables)} bảng, tổng {total_cols} cột
- **Nguồn đối chiếu:** `reports/schema/schema-catalog.json` (trích từ PostgreSQL đã chạy toàn bộ migration), các file Drizzle `apps/api/src/core/database/schema/*.ts` ({', '.join('`' + n.replace('_', '-') + '.ts`' for n in tables)}), migration `apps/api/drizzle/` (0025, 0039, 0046), mã dịch vụ trong `apps/api/src/modules/` và các Decision Record trong `docs/ai/decisions/`.

---

## 1. Sơ đồ

![SD-30: {TITLE}](../image/SD-30.png)

*Hình SD-30. Sơ đồ thực thể kết hợp (ERD 1): định danh, OAuth2, chủ thể HTX, hồ sơ OCOP và chế tài ({len(tables)} bảng).*  
*Nguồn: nhóm sinh tự động từ schema PostgreSQL thực tế. Tệp nguồn chỉnh sửa được: [SD-30.drawio](../drawio/SD-30.drawio).*

Cách đọc sơ đồ:

- Mỗi hộp là một bảng; dòng có nhãn **PK** là khoá chính, **FK** là khoá ngoại, **UQ** là cột có ràng buộc duy nhất. Dấu `?` sau tên cột nghĩa là cột cho phép NULL.
- Đường nối kiểu chân chim `─<` thể hiện khoá ngoại **NOT NULL** (bản ghi con luôn có cha); đường `─o<` thể hiện khoá ngoại **nullable** (bản ghi con có thể không có cha).
- Hộp nét đứt màu xám là bảng thuộc sơ đồ khác (ví dụ `provinces`, `banks`, `media_assets`), chỉ vẽ để thể hiện điểm tham chiếu.
- Mô tả chi tiết từng cột, ràng buộc và ý nghĩa nghiệp vụ nằm ở mục 3.

---

## 2. Tổng quan quan hệ

Nhóm này gồm hai cụm gắn với nhau qua bảng `users` và `vendors`.

**Cụm định danh và hồ sơ cá nhân.** `users` là gốc: một người dùng có nhiều phiên đăng nhập `sessions` (1–n, một dòng mỗi refresh token, các dòng nối nhau bằng `parent_id`), tối đa một liên kết Google cho mỗi nhà cung cấp trong `user_oauth_accounts` (1–n về mặt khoá, nhưng ràng buộc UNIQUE `(user_id, provider)` đưa về 1–1 theo từng nhà cung cấp), và các sổ cá nhân của khách: `user_addresses` (địa chỉ giao hàng, mỗi địa chỉ trỏ một tỉnh), `user_bank_accounts` (tài khoản ngân hàng) và `user_payment_cards` (thẻ), đều 1–n. Cả năm bảng con này xoá theo người dùng (CASCADE).

**Cụm chủ thể HTX.** `vendors` là gian hàng. Người dùng liên kết với gian hàng theo hai đường: cột `users.vendor_id` (n–1, dành cho nhân sự có vai trò gian hàng, bị CHECK ràng buộc với `role`) và bảng nối `vendor_memberships` (n–n giữa `users` và `vendors`, duy nhất theo cặp). Gian hàng ra đời từ hồ sơ đăng ký: `vendor_applications` thuộc một người nộp (`applicant_user_id`, n–1), có ba bảng vệ tinh 1–n gồm `vendor_application_documents` (tệp đính kèm), `vendor_application_products` (sản phẩm OCOP khai báo, tuỳ chọn trỏ về một tài liệu) và `vendor_application_events` (nhật ký). Khi hồ sơ được duyệt, `vendor_applications.approved_vendor_id` trỏ sang gian hàng vừa tạo (n–1 về khoá, thực tế 1–1). Sau khi gian hàng tồn tại, nó có nhiều `vendor_certifications` (giấy chứng nhận cơ sở), nhiều phiên bản `vendor_payout_accounts` (trong đó tối đa một ACTIVE và một PENDING_OTP) và nhiều `vendor_suspensions` (lịch sử chế tài, tối đa một đình chỉ đang mở).

**Luồng nghiệp vụ chính.** Một người đăng ký tài khoản (email hoặc Google) rồi nộp hồ sơ mở gian hàng kèm tài liệu và sản phẩm OCOP; chuyên viên sàn thẩm định qua các trạng thái hồ sơ, mọi bước được ghi vào `vendor_application_events`. Khi duyệt, một transaction tạo `vendors`, gán người nộp làm OWNER trong `vendor_memberships`, tạo dòng ACTIVE đầu tiên trong `vendor_payout_accounts` từ thông tin ngân hàng đã khai, và sinh sản phẩm nháp cùng chứng nhận từ danh sách sản phẩm khai báo. Sau đó gian hàng tự bổ sung `vendor_certifications` chờ sàn xác minh, đổi tài khoản nhận tiền qua OTP, còn sàn có thể đình chỉ gian hàng bằng `vendor_suspensions`, khi đó gian hàng bị chuyển OFFLINE cho đến khi được gỡ.

Các bảng ngoài nhóm được tham chiếu: `provinces` (từ `user_addresses`, `vendors`), `media_assets` (logo, ảnh bìa, tệp giấy chứng nhận), `banks` (từ `vendor_payout_accounts`).

---

## 3. Từ điển dữ liệu

Thông tin kiểu, NULL, mặc định và khoá được trích trực tiếp từ schema-catalog.json nên đúng với cơ sở dữ liệu thực. Cột "Ý nghĩa" được viết từ mã nguồn; phần nào mã nguồn không nói rõ được ghi "chưa rõ trong mã nguồn".

| STT | Bảng | Tên tiếng Việt | Số cột |
|---|---|---|---|
""" + '\n'.join(f"| {i} | `{n}` | {META[n]['vi']} | {len(CAT[n]['columns'])} |" for i, n in enumerate(tables, 1)) + """

"""

TAIL = """
---

## 4. Quy ước chung

- **Khoá chính `uuid`.** Hầu hết bảng dùng `uuid` với mặc định `gen_random_uuid()`, sinh ngẫu nhiên ở phía CSDL. Ngoại lệ trong nhóm: `vendor_application_events.id` là `bigint` tự tăng (bigserial) để giữ thứ tự nhật ký.
- **Thời gian `timestamp with time zone` (timestamptz).** Mọi cột thời điểm đều có múi giờ và lưu UTC; mặc định `now()` cho `created_at`, `updated_at`. `updated_at` hoặc do trigger (`vendors`, `vendor_payout_accounts`) hoặc do ứng dụng gán khi sửa.
- **Tiền tệ `bigint *_minor`.** Quy ước của dự án là số tiền lưu dạng số nguyên theo đơn vị nhỏ nhất (cột `*_minor`). Nhóm SD-30 không có cột tiền; chỉ có `file_size_bytes` (`bigint`, byte) là số nguyên lớn.
- **Enum bằng `text` + CHECK.** Không dùng pgEnum (thêm giá trị vào enum Postgres là thao tác không hoàn tác được); thay vào đó cột `text` kèm ràng buộc `CHECK (col IN (...))` mà danh sách giá trị nằm trong mục "Ràng buộc CHECK" của từng bảng. Một số cột trạng thái như `vendor_application_events.event_type` là text tự do không có CHECK.
- **`jsonb`.** Dùng cho dữ liệu linh hoạt: `vendor_applications.requested_changes` (danh sách trường/tài liệu cần bổ sung) và `vendor_application_events.payload` (chi tiết sự kiện, mặc định `{}`).
- **Xoá mềm `deleted_at`.** Bảng có `deleted_at` (`users`, `user_addresses`, `user_bank_accounts`, `user_payment_cards`, `vendors`, `vendor_certifications`): dòng chưa xoá có `deleted_at IS NULL`, truy vấn nghiệp vụ luôn lọc điều kiện này và các unique một phần loại trừ dòng đã xoá. Các bảng còn lại không xoá mềm: xoá cascade theo cha, hoặc bị chặn xoá (RESTRICT) để giữ bằng chứng.
- **Khoá ngoại.** `ON DELETE CASCADE` cho dữ liệu phụ thuộc hoàn toàn vào cha (sổ cá nhân, tài liệu hồ sơ); `RESTRICT` cho dữ liệu cần giữ làm bằng chứng nghiệp vụ (hồ sơ, tài khoản nhận tiền, đình chỉ); `SET NULL` cho tham chiếu tuỳ chọn mang tính ghi nhận (người xác minh, người được giao). Hầu hết `ON UPDATE` là NO ACTION vì khoá là uuid bất biến.
- **Che dữ liệu nhạy cảm.** Số tài khoản, số thẻ chỉ lưu dạng che và 4 số cuối (`user_bank_accounts`, `user_payment_cards`); mật khẩu lưu băm Argon2id; refresh token lưu băm SHA-256; CCCD che khi trả qua API.
- **Row-Level Security.** Cả 15 bảng bật ENABLE và FORCE RLS; chính sách dựa trên biến phiên `app.access_mode` (`admin`, `vendor`, `customer`, `public`), `app.user_id` và `app.vendor_id`. Vai trò `boilerplate_owner` (migration/seed) được bỏ qua ở các policy có nhánh dành riêng cho nó.

---

## 5. Điều chỉnh so với bản cũ

Bản cũ của tài liệu này (mã Mermaid kèm vài dòng giải thích) được viết tay, không có từ điển cột, và lệch schema thật ở các điểm sau.

**Tên cột sai hoặc không tồn tại trong sơ đồ cũ**

| Bảng | Bản cũ ghi | Thực tế |
|---|---|---|
| `sessions` | `refresh_token_hash` | `token_hash` (ngoài ra thiếu `family_id`, `parent_id`, `used_at`, `revoked_at`, `user_agent`, `ip_address`, `created_at`, `updated_at`) |
| `user_oauth_accounts` | `provider_user_id` | `provider_account_id` (thiếu `provider_email`, `linked_at`, `last_used_at`...) |
| `user_addresses` | `province_code` (text FK) | `province_id uuid` FK tới `provinces.id`; có thêm `province_name`, `district_name`, `ward_name`, `street_address`, `address_type`, `recipient_*`, `deleted_at` |
| `user_bank_accounts` | `account_number` | `account_number_masked` và `last4`; không lưu số đầy đủ. Thiếu `bank_name`, `account_holder_name`, `branch_name`, `deleted_at`... |
| `vendors` | `province_code` (FK), `status` | `province_id uuid` FK; trạng thái là `operational_status` (ONBOARDING/READY_FOR_SALE/OFFLINE) cùng `is_active`. Thiếu hơn 20 cột (tên hiển thị, thông tin pháp lý, địa chỉ, logo/bìa, chỉ số, cờ tiêu biểu, `deleted_at`) |
| `vendor_application_documents` | `file_url` | `storage_key` (khoá lưu trữ), cộng `file_name`, `mime_type`, `file_size_bytes`, `uploaded_at` |
| `vendor_application_products` | `document_id` | `document_file_id` |
| `vendor_application_events` | `actor_user_id` | `actor_id` |
| `vendor_certifications` | `media_asset_id`, `cert_type` | `document_asset_id`, `certification_type` |
| `vendor_payout_accounts` | `application_id` | `source_application_id` (thiếu `requested_by_user_id`, `expires_at`, `otp_send_count`, các mốc `*_at`) |
| `vendor_suspensions` | `issued_by` | `created_by_user_id`; thiếu `reason`, `starts_at`, `min_lifted_at`, `lifted_by_user_id`, `lift_note` |

**Số cột.** Bản cũ chỉ liệt kê 4 đến 6 cột mỗi bảng; thực tế các bảng có 7 đến 38 cột (xem bảng ở đầu mục 3).

**Quan hệ.**
- `users ||--o{ vendor_memberships` và `vendors ||--o{ users : primary_vendor` được giữ, nhưng `users.vendor_id` có ON DELETE RESTRICT còn `vendor_memberships` CASCADE; bản cũ không nêu.
- `vendors ||--o| vendor_applications` mô tả đúng chiều khoá (`vendor_applications.approved_vendor_id`), nhưng ON DELETE là NO ACTION.
- Bản cũ thiếu ba khoá ngoại về `users` của `vendor_applications` (`reviewed_by_user_id`, `assigned_reviewer_id`, `escalated_to`) và các khoá ngoại tới bảng ngoài nhóm (`vendors.logo_asset_id`, `vendors.cover_asset_id`, `vendor_payout_accounts.bank_code`).
- `vendor_payout_accounts` cũ ghi quan hệ "proposes" với hồ sơ; thực tế là khoá `source_application_id` tuỳ chọn, chỉ có với dòng sinh từ bước duyệt hồ sơ.
- Bảng thiếu hoàn toàn khái niệm trạng thái `vendor_payout_accounts` (PENDING_OTP/ACTIVE/SUPERSEDED/CANCELLED/EXPIRED) và quy tắc "tối đa một ACTIVE, một PENDING_OTP".

**Mô tả sai nghiệp vụ.**
- `vendor_suspensions` cũ nói gồm "tạm đình chỉ hoặc treo chi trả, tự động do vượt ngưỡng SLA/huỷ đơn hoặc thủ công". Thực tế `source` chỉ có `MANUAL` (CHECK), đình chỉ tự động chưa được triển khai, và bảng không treo chi trả: nó đặt gian hàng OFFLINE và chặn READY_FOR_SALE.
- `platform_desk` cũ mô tả "chuyên viên thẩm định/tranh chấp"; thực tế là COMPLIANCE (thẩm định), FINANCE (kế toán), DISPUTE (tranh chấp), và NULL là quản trị viên toàn quyền.
- `vendor_certifications` cũ nói "OCOP/VietGAP/ISO"; thực tế loại giấy là FOOD_SAFETY, ORGANIC, VIETGAP, HACCP, ISO, OTHER; chứng nhận sao OCOP của từng sản phẩm nằm ở `product_certifications`, không thuộc nhóm này.
- `user_addresses` cũ nói "2 cấp (tỉnh/xã)"; thực tế bảng vẫn có cột `district_name` (tuỳ chọn) cho dữ liệu cũ, còn cấp bắt buộc là tỉnh và phường/xã.
- `user_bank_accounts` cũ nói "nhận hoàn tiền"; mã nguồn chỉ cho thấy đây là sổ tài khoản trong hồ sơ cá nhân, chưa rõ luồng hoàn tiền có đọc bảng này không.

**Các điểm mã nguồn chưa làm rõ được** (đã ghi "chưa rõ" trong cột Ý nghĩa): nguồn cập nhật `vendors.follower_count`, `chat_response_rate`, `farmer_count`, `total_sold_count`; cột `vendor_applications.previous_application_id` (không có khoá ngoại, không thấy nơi ghi); quy ước `users.avatar_url`; định dạng `users.date_of_birth` và `user_payment_cards.expiry_date`; chưa thấy luồng mời thêm hoặc thu hồi thành viên ngoài OWNER trong `vendor_memberships`.
"""

out = HEAD + '\n\n'.join(table_md(i, n) for i, n in enumerate(tables, 1)) + '\n' + TAIL
open(f'{ROOT}/docs/SD-30.md', 'w', encoding='utf-8').write(out)
print('ok', len(tables), 'tables', total_cols, 'cols')
for n in tables:
    print(n, len(CAT[n]['columns']))


# The report has one version: drop any "so với bản cũ" section.
import subprocess as _sp, sys as _sys, os as _os
_sp.run([_sys.executable, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "strip_history.py"),
         _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "docs", "SD-30.md")], check=True)
