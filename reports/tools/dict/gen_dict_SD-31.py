#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Sinh reports/docs/SD-31.md: phần cơ học đọc từ schema-catalog.json, phần ý nghĩa từ gen_dict_SD31_data.py."""
import json, re, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import gen_dict_SD31_data as D

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
cat = {t['name']: t for t in json.load(open(os.path.join(ROOT, 'schema/schema-catalog.json'), encoding='utf-8'))}
grp = [g for g in json.load(open(os.path.join(ROOT, 'tools/groups.json'), encoding='utf-8'))['groups'] if g['code'] == 'SD-31'][0]
TABLES = grp['tables']
ACT = {'a': 'NO ACTION', 'r': 'RESTRICT', 'c': 'CASCADE', 'n': 'SET NULL', 'd': 'SET DEFAULT'}
missing = []

def esc(s):
    return str(s).replace('|', '\\|').replace('\n', ' ')

def need(d, key, what):
    if key not in d:
        missing.append((what, key))
        return 'chưa rõ trong mã nguồn'
    return d[key]

def idx_cols(df):
    m = re.search(r'USING \w+ \((.*?)\)(?: WHERE|$)', df)
    return m.group(1) if m else ''

out = []
w = out.append

w(f"# SD-31: {grp['title']}\n")
w("- **Mã sơ đồ:** SD-31")
w("- **Nhóm:** Cơ sở dữ liệu & ERD (Database) — ERD 2")
w(f"- **Số lượng bảng:** {len(TABLES)} bảng ({', '.join('`'+t+'`' for t in TABLES)})")
w("- **Nguồn đối chiếu:** `reports/schema/schema-catalog.json` (trích từ PostgreSQL đã chạy toàn bộ migration, nguồn của kiểu dữ liệu, giá trị mặc định, ràng buộc, chỉ mục, RLS, trigger); các file Drizzle `apps/api/src/core/database/schema/*.ts`; mã module `apps/api/src/modules/{catalog,products,media,contents,vendors}`; migration `apps/api/drizzle/*.sql`; `docs/feature/homepage-backend.md`, `docs/glossary.md`, `docs/ai/decisions` (DR-0001, 0002, 0004, 0005, 0012, 0025, 0042, 0044, 0055, 0056).")
w("")
w("---\n")
w("## 1. Sơ đồ\n")
w("![SD-31: " + grp['title'] + "](../image/SD-31.png)\n")
w("*Hình SD-31. Sơ đồ thực thể kết hợp (ERD 2) — Địa lý, Danh mục, Sản phẩm, Media và Nội dung trang chủ (15 bảng).*  ")
w("*Nguồn: sinh tự động từ schema-catalog.json; bản có thể chỉnh sửa: [SD-31.drawio](../drawio/SD-31.drawio).*\n")
w("**Cách đọc sơ đồ.**\n")
w("- Mỗi hộp là một bảng; cột được đánh dấu `PK` (khoá chính), `FK` (khoá ngoại), `UQ` (có ràng buộc duy nhất); dấu `?` sau tên cột nghĩa là cột cho phép NULL.")
w("- Đường nối dùng ký hiệu chân chim: `─<` là khoá ngoại bắt buộc (NOT NULL, mỗi bản ghi con có đúng một cha); `─o<` là khoá ngoại tuỳ chọn (cho phép NULL, bản ghi con có thể không có cha).")
w("- Hộp nét đứt màu xám là bảng thuộc sơ đồ khác (ví dụ `vendors`, `users`) chỉ được vẽ để thể hiện đầu kia của khoá ngoại.")
w("- Khoá ngoại phức hợp (`product_variants`, `product_certifications`) đi qua cặp `(product_id, vendor_id)`; sơ đồ vẽ một đường nối tới `products`.\n")
w("---\n")

w("## 2. Tổng quan quan hệ\n")
w("""Nhóm này gồm bốn cụm bảng cùng phục vụ gian hàng công khai (storefront). **Cụm địa lý** là chuỗi tham chiếu `regions` 1–n `provinces` 1–n `wards`: sáu vùng sinh thái chứa 34 tỉnh/thành, mỗi tỉnh chứa các phường/xã (không còn cấp quận/huyện). Tỉnh là nơi xuất xứ của sản phẩm (`products.origin_province_id`, n–1) và là nơi gắn tuỳ chọn của câu chuyện (`stories.province_id`, n–0..1). `categories` là cây danh mục tự tham chiếu (`parent_id`) và mỗi sản phẩm thuộc đúng một danh mục (`categories` 1–n `products`).

**Cụm sản phẩm** xoay quanh `products`. Một sản phẩm thuộc một gian hàng (`vendors`, ngoài nhóm) và có nhiều `product_variants` (giá, tồn kho, quy cách), nhiều `product_images` (nối tới ảnh trong `media_assets`) và nhiều `product_certifications` (chứng nhận OCOP 3–5 sao kèm tài liệu scan). Ba bảng con của sản phẩm đều có quan hệ 1–n; `product_variants` và `product_certifications` dùng khoá ngoại phức hợp `(product_id, vendor_id)` tới `products(id, vendor_id)` để bảo đảm bản ghi con luôn cùng chủ gian hàng với sản phẩm. `product_certifications` còn tự tham chiếu (`renews_certification_id`) để biểu diễn chuỗi gia hạn chứng nhận. Một sản phẩm chỉ được công khai khi hội đủ: trạng thái `PUBLISHED`, danh mục và tỉnh đang hoạt động, một biến thể mặc định giá > 0, ít nhất một ảnh công khai và một chứng nhận hiện hành đã xác minh còn hạn.

**Cụm media** có `media_assets` ở trung tâm: mọi ảnh/tài liệu của nhóm (ảnh danh mục, ảnh sản phẩm, tài liệu chứng nhận, ảnh bìa bộ sưu tập, banner, ảnh bìa câu chuyện) đều tham chiếu về bảng này theo quan hệ n–1 và đều dùng `ON DELETE RESTRICT`, nên một tệp còn được dùng thì không thể bị xoá. Bản thân `media_assets` thuộc về một gian hàng (tuỳ chọn) và một người tạo (`users`, ngoài nhóm).

**Cụm nội dung** gồm `vendor_collections` (n–1 tới `vendors`, xoá gian hàng thì xoá theo) và bảng nối `vendor_collection_products` (n–n giữa bộ sưu tập và sản phẩm); `home_sections` với bảng nối `home_section_products` (n–n giữa khối trang chủ và sản phẩm, khoá chính phức hợp); và hai bảng biên tập độc lập `banners` (ảnh desktop bắt buộc, ảnh mobile tuỳ chọn) và `stories` (ảnh bìa bắt buộc, gian hàng và tỉnh tuỳ chọn). Hai bảng nối dùng `ON DELETE CASCADE` ở cả hai đầu.

**Luồng nghiệp vụ chính.** (1) Hợp tác xã tải ảnh/tài liệu lên (`media_assets` ở `PENDING`), tạo sản phẩm `DRAFT` cùng biến thể, ảnh và hồ sơ chứng nhận `PENDING`, rồi gửi duyệt. (2) Sàn xác minh chứng nhận, duyệt ảnh và xuất bản sản phẩm (hoặc trả về với lý do từ chối). (3) Sản phẩm đủ điều kiện xuất hiện trên danh mục, tìm kiếm và bản đồ nông sản; admin tuyển chọn sản phẩm vào khối carousel (`home_sections`), đăng banner và câu chuyện lên trang chủ. (4) Quyền xem do RLS và các hàm `catalog_product_is_public`, `catalog_category_is_public`, `banner_is_public`, `story_is_public` quyết định, nên dữ liệu chưa đủ điều kiện không bao giờ lộ ra chế độ `public`.
""")
w("---\n")
w("## 3. Từ điển dữ liệu\n")
w("Quy ước đọc: cột **Kiểu** là kiểu PostgreSQL đúng như catalog; **Mặc định** để `—` khi cột không có giá trị mặc định; \"chưa rõ trong mã nguồn\" nghĩa là mã nguồn không cho phép kết luận ý nghĩa.\n")

counts = {}
for i, tname in enumerate(TABLES, 1):
    t = cat[tname]
    meta = D.T[tname]
    cols = t['columns']
    counts[tname] = len(cols)
    w(f"### 3.{i} `{tname}` — {meta['vi']}\n")
    w(f"**Mục đích.** {meta['purpose']}\n")
    w(f"**Module sở hữu.** {meta['module']}\n")
    w(f"**Vòng đời bản ghi.** {meta['lifecycle']}\n")

    cons = t['constraints']
    fks = [c for c in cons if c['type'] == 'f']
    cks = [c for c in cons if c['type'] == 'c']
    uqs = [c for c in cons if c['type'] == 'u']
    pk = [c for c in cons if c['type'] == 'p'][0]
    uidx = [x for x in t['indexes'] if x['def'].startswith('CREATE UNIQUE') and not any(x['name'] == c['name'] for c in cons)]

    w("**Các cột.**\n")
    w("| # | Cột | Kiểu | NULL | Mặc định | Ràng buộc (PK/FK/UQ/CHECK) | Ý nghĩa |")
    w("|---|-----|------|------|----------|-----------------------------|---------|")
    for n, c in enumerate(cols, 1):
        name = c['name']
        parts = []
        if name in pk['cols']:
            parts.append('PK' + (' (phức hợp)' if len(pk['cols']) > 1 else ''))
        for f in fks:
            if name in f['cols']:
                parts.append(f"FK → `{f['ref_table']}({', '.join(f['ref_cols'])})`" + (' [phức hợp]' if len(f['cols']) > 1 else ''))
        for u in uqs:
            if name in u['cols']:
                parts.append('UQ' + (f" `{u['name']}` (phức hợp)" if len(u['cols']) > 1 else f" `{u['name']}`"))
        for x in uidx:
            cs = [s.strip() for s in idx_cols(x['def']).split(',')]
            if name in cs:
                parts.append(f"UQ một phần `{x['name']}`" if 'WHERE' in x['def'] else f"UQ `{x['name']}`")
        for k in cks:
            if name in k['cols']:
                parts.append(f"CHECK `{k['name']}`")
        meaning = D.C.get((tname, name)) or D.COMMON.get(name)
        if not meaning:
            missing.append(('col', f'{tname}.{name}')); meaning = 'chưa rõ trong mã nguồn'
        dflt = f"`{c['default']}`" if c['default'] is not None else '—'
        w(f"| {n} | `{name}` | `{c['type']}` | {'NOT NULL' if c['not_null'] else 'NULL'} | {esc(dflt)} | {esc('; '.join(parts)) if parts else '—'} | {esc(meaning)} |")
    w("")

    w("**Khoá ngoại.**\n")
    if fks:
        w("| Cột | Tham chiếu | Bắt buộc? | ON DELETE | ON UPDATE | Bản số | Giải thích (khi bản ghi cha bị xoá) |")
        w("|-----|-----------|-----------|-----------|-----------|--------|--------------------------------------|")
        colmap = {c['name']: c for c in cols}
        for f in fks:
            req = all(colmap[x]['not_null'] for x in f['cols'])
            card = 'n–1' if req else 'n–0..1'
            if f['ref_table'] == tname:
                card += ' (tự tham chiếu)'
            expl = need(D.FK, f['name'], 'fk')
            w(f"| `{', '.join(f['cols'])}` | `{f['ref_table']}({', '.join(f['ref_cols'])})` — ràng buộc `{f['name']}` | {'Bắt buộc' if req else 'Tuỳ chọn'} | {ACT[f['on_delete'].strip() or 'a']} | {ACT[f['on_update'].strip() or 'a']} | {card} | {esc(expl)} |")
    else:
        w("Bảng không có khoá ngoại.")
    w("")

    w("**Ràng buộc CHECK.**\n")
    if cks:
        w("| Tên | Điều kiện | Ý nghĩa |")
        w("|-----|-----------|---------|")
        for k in cks:
            w(f"| `{k['name']}` | `{esc(k['def'])}` | {esc(need(D.CK, k['name'], 'ck'))} |")
    else:
        w("Không có ràng buộc CHECK.")
    w("")

    w("**Chỉ mục và UNIQUE.**\n")
    w("| Tên | Cột | Loại | Mục đích |")
    w("|-----|-----|------|----------|")
    for x in t['indexes']:
        df = x['def']
        kinds = []
        if x['name'].endswith('_pkey') or x['name'] == pk['name'] or x['name'] == 'pk_' + tname:
            kinds.append('khoá chính')
        elif df.startswith('CREATE UNIQUE'):
            kinds.append('unique')
        if 'WHERE' in df:
            kinds.append('partial')
        kinds.append(re.search(r'USING (\w+)', df).group(1))
        wm = re.search(r' WHERE \((.*)\)$', df)
        colstr = idx_cols(df) + (f" — WHERE {wm.group(1)}" if wm else '')
        if kinds[0] == 'khoá chính':
            purpose = 'Khoá chính của bảng.'
        else:
            purpose = need(D.IX, x['name'], 'idx')
        w(f"| `{x['name']}` | `{esc(colstr)}` | {', '.join(kinds)} | {esc(purpose)} |")
    w("")

    w("**RLS (Row-Level Security).**\n")
    w(f"- ENABLE ROW LEVEL SECURITY: {'có' if t['rls'] else 'không'}; FORCE ROW LEVEL SECURITY: {'có' if t['force_rls'] else 'không'} (áp dụng cả cho chủ bảng).")
    pols = t['policies'] or []
    if len(pols) != len(D.POL.get(tname, [])):
        missing.append(('pol', tname))
    for p, rule in zip(pols, D.POL.get(tname, [])):
        w(f"- Policy `{p['name']}` — lệnh `{p['cmd']}`, vai trò {', '.join('`'+r+'`' for r in p['roles'])}. {rule}")
    w("- Ghi chú chung: chế độ truy cập do `app.access_mode` (`admin`/`vendor`/`public`) và gian hàng do `app.vendor_id` quyết định, được đặt trong giao dịch bởi `TransactionManager`.")
    w("")

    trgs = t['triggers'] or []
    w("**Triggers.**\n")
    if trgs:
        w("| Tên | Thời điểm | Hàm | Ý nghĩa |")
        w("|-----|-----------|-----|---------|")
        for tr in trgs:
            m = re.search(r'CREATE TRIGGER \S+ (.*?) ON \S+ FOR EACH ROW EXECUTE FUNCTION (\w+)\(\)', tr['def'])
            w(f"| `{tr['name']}` | {m.group(1)} | `{m.group(2)}` | {esc(need(D.TRG, tr['name'], 'trg'))} |")
    else:
        w("Bảng không có trigger.")
    w("")

w("---\n")
w("## 4. Quy ước chung\n")
w("""- **Khoá chính `uuid`.** Hầu hết bảng dùng cột `id uuid` mặc định `gen_random_uuid()`; ngoại lệ là `home_section_products` dùng khoá chính phức hợp `(section_id, product_id)`. API trả UUID dạng chuỗi.
- **Thời gian `timestamp with time zone` (`timestamptz`).** Mọi cột thời gian đều có múi giờ; API trả ISO 8601, ưu tiên UTC. `created_at`/`updated_at` mặc định `now()`; `updated_at` được trigger `set_homepage_updated_at` làm mới mỗi lần UPDATE (riêng `vendor_collections`, `vendor_collection_products`, `home_section_products` không có trigger này hoặc không có cột `updated_at`).
- **Tiền `bigint` hậu tố `_minor`.** Giá lưu ở đơn vị nhỏ nhất của tiền tệ bằng `bigint`, không dùng số thực; đi kèm `currency_code` (`character(3)`, hiện chỉ `VND` nên là số đồng nguyên). Giá bị chặn trên ở 2^53−1 = 9.007.199.254.740.991 để chuyển sang số JSON an toàn. Trong nhóm này chỉ có `product_variants.price_minor`.
- **Enum bằng `text` + CHECK.** Thay vì kiểu `ENUM` của PostgreSQL, các tập giá trị (`status`, `visibility`, `display_type`, `target_type`, `placement`, `selection_mode`, `star_rating`…) là cột `text`/`integer` có ràng buộc CHECK `IN (...)`; kiểu union tương ứng nằm trong Drizzle schema, nên thêm giá trị mới cần một migration.
- **`jsonb` có kiểu.** `products.specifications`, `product_variants.attributes`, `banners.target_value` là `jsonb`; cấu trúc được mô tả bằng interface TypeScript trong schema, không có CHECK cấu trúc (riêng `banners.target_value` bắt buộc là đối tượng JSON).
- **Xoá mềm bằng `deleted_at`.** Bản ghi còn hiệu lực có `deleted_at IS NULL`. Với `products`, `banners`, `stories` xoá mềm luôn đi cùng `status = ARCHIVED` (CHECK `ck_*_deleted_status`); với `product_variants` xoá mềm bắt buộc `is_active = false` và `is_default = false`. Các chỉ mục UNIQUE một phần (`WHERE deleted_at IS NULL`) cho phép dùng lại slug/ảnh/biến thể sau khi xoá mềm. Vai trò runtime `boilerplate_app` bị thu hồi quyền DELETE trên các bảng danh mục, sản phẩm, media, banner và story (`99-grants.sql`); các bảng `vendor_collections`, `vendor_collection_products`, `home_sections`, `home_section_products` không bị thu hồi nên có thể xoá cứng.
- **Slug.** Slug dạng URL: chữ thường, chữ số, nhóm cách nhau bằng đúng một dấu gạch ngang (`^[a-z0-9]+(-[a-z0-9]+)*$`); duy nhất theo loại tài nguyên và giữ ổn định sau khi xuất bản.
- **Thứ tự `sort_order`.** Số nguyên không âm, sắp tăng dần; ở bảng nối là thứ tự của phần tử trong tập.
- **Cờ `is_active` / `is_published`.** Mặc định `false` (phải bật chủ động) ở hầu hết bảng; ngoại lệ `vendor_collections.is_active` mặc định `true`.
- **Quy tắc ON DELETE.** Khoá ngoại tới danh mục, tỉnh, media, gian hàng, người dùng dùng `RESTRICT` (chặn xoá khi còn tham chiếu); `CASCADE` chỉ dùng cho bảng nối và bộ sưu tập của gian hàng; `SET NULL` chỉ ở `products.rejected_by_user_id`. Tất cả `ON UPDATE` là `NO ACTION` vì khoá chính là UUID bất biến.
- **Nhật ký kiểm toán.** Các thao tác quản trị (xuất bản, lưu kho, sắp xếp…) ghi vào bảng nhật ký kiểm toán chung (ngoài nhóm), không lưu trong bảng của nhóm này.
""")
w("---\n")
w("## 5. Điều chỉnh so với bản cũ\n")
w("Bản cũ của tài liệu này chỉ có mã Mermaid rút gọn và vài dòng giải thích. Đối chiếu với schema thật cho thấy các sai khác sau, đều đã được sửa trong tài liệu hiện tại:\n")
w("""1. **Khoá chính của ba bảng địa lý.** Bản cũ ghi `regions.code`, `provinces.code`, `wards.code` là PK kiểu `text`. Thực tế PK là `id uuid`; `code` chỉ là cột `text` có UNIQUE. Khoá ngoại là `provinces.region_id` và `wards.province_id` (kiểu `uuid`), không phải `region_code`/`province_code`. `regions` còn có thêm `slug`, `sort_order`, `is_active`, `created_at`, `updated_at`; `provinces` và `wards` thêm `is_active`, `created_at`, `updated_at`.
2. **`categories`.** Bản cũ ghi cột `icon_media_id`, thực tế là `image_asset_id`; `parent_id` bản cũ không có FK, thực tế là khoá ngoại tự tham chiếu `fk_categories_parent_id` (RESTRICT). Thiếu `name`, `sort_order`, `is_active`, `created_at`, `updated_at`, `deleted_at` (10 cột).
3. **`media_assets`.** Bản cũ ghi `object_key`, thực tế là `storage_key`; thiếu `original_file_name`, `mime_type`, `size_bytes`, `width`, `height`, `created_by_user_id`, `vendor_id` và các cột thời gian (14 cột). Thực tế `status` có 4 giá trị `PENDING`/`VERIFIED`/`PUBLISHED`/`REJECTED` và `visibility` là `PUBLIC`/`PRIVATE`, mỗi giá trị có CHECK riêng.
4. **`products`.** Bản cũ ghi `province_code` (FK) và `ocop_star`; thực tế FK là `origin_province_id` (uuid) và **không có cột sao trên `products`**: hạng sao nằm ở `product_certifications.star_rating`. Bảng thực có 20 cột, gồm khối từ chối sản phẩm (`rejection_reason_codes`, `rejection_note`, `rejected_at`, `rejected_by_user_id`), `specifications`, `is_featured`, `featured_sort_order`, `published_at`, `deleted_at`.
5. **`product_variants`.** Bản cũ ghi `stock_qty` và `weight_grams`; thực tế là `stock_quantity` và bộ quy cách `net_weight_grams`, `gross_weight_grams`, `length_cm`, `width_cm`, `height_cm`, `shelf_life_days`, `packaging_spec`, cùng `attributes jsonb`, `sku`, `name`, `currency_code`, `is_default`, `is_active`, `vendor_id`. Khoá ngoại tới sản phẩm là khoá phức hợp `(product_id, vendor_id)`; bản cũ không đánh dấu FK cho `product_id` và chỉ vẽ một quan hệ đơn. Bảng có 21 cột.
6. **`product_images`.** Bản cũ ghi `media_asset_id`, thực tế là `asset_id`; thiếu `alt_text`, `created_at`, `updated_at`, `deleted_at`.
7. **`product_certifications`.** Bản cũ ghi `media_asset_id` và `status`; thực tế là `document_asset_id`, và bảng có 18 cột gồm `star_rating`, `certificate_number`, `issuing_authority`, `issued_at`, `expires_at`, `is_current`, `verified_by_user_id`, `verified_at`, `renews_certification_id`, `review_note`. `status` có 4 giá trị (`PENDING`, `NEED_INFO`, `VERIFIED`, `REVOKED`). Bản cũ không đánh dấu FK cho `product_id` và không thể hiện khoá ngoại phức hợp tới `products` cũng như khoá tự tham chiếu của chuỗi gia hạn.
8. **`vendor_collections`.** Bản cũ ghi `cover_media_id`, thực tế là `cover_asset_id`; thiếu `slug`, `description`, `sort_order`, `is_active`, các cột thời gian (11 cột). Thực tế **`vendor_collection_products`** có khoá chính riêng `id` và UNIQUE `(collection_id, product_id)`.
9. **`home_sections`.** Bản cũ nói khối hỗ trợ "chế độ chọn thủ công hoặc tự động"; thực tế `selection_mode` chỉ nhận `MANUAL`. `display_type` có 3 giá trị `CAROUSEL`/`FLASH_SALE`/`BRAND_LIST`, và chỉ `CAROUSEL` có danh sách sản phẩm. Thực tế **`home_section_products`** có khoá chính phức hợp `(section_id, product_id)` và không có cột `id`.
10. **`banners`, `stories`.** Bản cũ chỉ nhắc `banners`/`stories` qua các liên kết tới `media_assets` và `provinces` trong sơ đồ quan hệ cùng một dòng giải thích; thực tế `banners` (17 cột) có ảnh desktop bắt buộc và ảnh mobile tuỳ chọn, CTA gồm `cta_label`/`target_type`/`target_value`, lịch `starts_at`/`ends_at`, vòng đời `DRAFT`/`PUBLISHED`/`ARCHIVED`; `stories` (15 cột) có thêm `vendor_id` (FK tuỳ chọn tới `vendors`), `province_id`, `excerpt`, `body`, cờ nổi bật và vòng đời tương tự.
11. **Thiếu hẳn phần dữ liệu cốt lõi.** Bản cũ không có đầy đủ kiểu dữ liệu, NULL/NOT NULL, giá trị mặc định, ràng buộc CHECK, ON DELETE/ON UPDATE, chỉ mục, RLS (tất cả 15 bảng đều ENABLE và FORCE RLS) và trigger. Nay đã đầy đủ ở mục 3.
12. **Chưa rõ.** Hai bảng `vendor_collections` và `vendor_collection_products` hiện chưa có mã nguồn nào ghi dữ liệu (chỉ có đường đọc công khai); nguồn dữ liệu của hai bảng này được ghi là chưa rõ trong mã nguồn.
""")

open(os.path.join(ROOT, 'docs/SD-31.md'), 'w', encoding='utf-8').write('\n'.join(out))
print('columns:', counts, 'total', sum(counts.values()))
for t in TABLES:
    assert counts[t] == len(cat[t]['columns'])
print('missing:', missing)


# The report has one version: drop any "so với bản cũ" section.
import subprocess as _sp, sys as _sys, os as _os
_sp.run([_sys.executable, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "strip_history.py"),
         _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "docs", "SD-31.md")], check=True)
