# Danh mục sơ đồ và tài liệu báo cáo — OCOPify

Bộ sơ đồ vẽ bằng **draw.io** (`drawio/*.drawio`, mở và sửa được), xuất PNG 2x (`image/*.png`). Mỗi sơ đồ có một tài liệu giải thích (`docs/*.md`).

Quy ước chung:

- **Hình ít chữ.** Hình chỉ có tên thành phần, nhãn ngắn trên đường nối. Mọi chi tiết (phiên bản, cấu hình, điều kiện, kiểu dữ liệu) nằm trong tài liệu `.md`.
- **Sơ đồ kiến trúc** (SD-01 → SD-04) theo AWS Architecture Icons: nhóm `mxgraph.aws4.group`, icon AWS, bảng màu theo nhóm dịch vụ.
- **ERD, state machine, bản đồ miền** (SD-27 → SD-35) theo ký hiệu chuẩn draw.io: bảng Entity Relation với chân chim, UML state machine.
- **Nguồn sự thật cho cơ sở dữ liệu** là `schema/`, lấy từ một Postgres đã chạy đủ 53 migration Drizzle: 73 bảng, 1017 cột, 178 khoá ngoại, 73/73 bảng FORCE RLS. Không lấy từ tài liệu cũ.

## Danh sách

| Mã    | Tên sơ đồ                                                                  | Nhóm          | Hình                   | Tài liệu                  |
| ----- | -------------------------------------------------------------------------- | ------------- | ---------------------- | ------------------------- |
| SD-01 | Ngữ cảnh hệ thống (C4 mức 1)                                               | Kiến trúc     | [PNG](image/SD-01.png) | [SD-01.md](docs/SD-01.md) |
| SD-02 | Kiến trúc tổng thể, container (C4 mức 2)                                   | Kiến trúc     | [PNG](image/SD-02.png) | [SD-02.md](docs/SD-02.md) |
| SD-03 | Kiến trúc nội bộ backend, 5 tầng, 24 module (C4 mức 3)                     | Kiến trúc     | [PNG](image/SD-03.png) | [SD-03.md](docs/SD-03.md) |
| SD-04 | Monorepo, frontend 6 tầng, contract-first                                  | Kiến trúc     | [PNG](image/SD-04.png) | [SD-04.md](docs/SD-04.md) |
| SD-27 | State machine: đơn hàng con, ký quỹ, chi trả, vận đơn                      | Trạng thái    | [PNG](image/SD-27.png) | [SD-27.md](docs/SD-27.md) |
| SD-28 | State machine: hồ sơ HTX và lượt thanh toán                                | Trạng thái    | [PNG](image/SD-28.png) | [SD-28.md](docs/SD-28.md) |
| SD-29 | Bản đồ miền dữ liệu, 73 bảng, phạm vi RLS                                  | Cơ sở dữ liệu | [PNG](image/SD-29.png) | [SD-29.md](docs/SD-29.md) |
| SD-30 | ERD 1: định danh, OAuth2, HTX, hồ sơ OCOP, chế tài (15 bảng)               | Cơ sở dữ liệu | [PNG](image/SD-30.png) | [SD-30.md](docs/SD-30.md) |
| SD-31 | ERD 2: địa lý, danh mục, sản phẩm, media, trang chủ (15 bảng)              | Cơ sở dữ liệu | [PNG](image/SD-31.png) | [SD-31.md](docs/SD-31.md) |
| SD-32 | ERD 3: đơn hàng, kho, thanh toán, sổ cái, đối soát, payout, thuế (18 bảng) | Cơ sở dữ liệu | [PNG](image/SD-32.png) | [SD-32.md](docs/SD-32.md) |
| SD-33 | ERD 4: vận đơn, tranh chấp, RTO, chat, thông báo, hạn mức AI (13 bảng)     | Cơ sở dữ liệu | [PNG](image/SD-33.png) | [SD-33.md](docs/SD-33.md) |
| SD-34 | ERD 5: giỏ hàng, khuyến mãi, flash sale, đánh giá, kiểm toán (12 bảng)     | Cơ sở dữ liệu | [PNG](image/SD-34.png) | [SD-34.md](docs/SD-34.md) |
| SD-35 | ERD toàn hệ thống, 73 bảng (chỉ cột khoá)                                  | Cơ sở dữ liệu | [PNG](image/SD-35.png) | [SD-35.md](docs/SD-35.md) |

SD-30 → SD-34 chứa **từ điển dữ liệu đầy đủ**: mọi cột với kiểu, NULL, mặc định, ràng buộc và ý nghĩa; mọi khoá ngoại với bảng đích, ON DELETE/ON UPDATE, bản số; CHECK và giá trị enum; chỉ mục; chính sách RLS; trigger. SD-35 có danh mục đủ 178 khoá ngoại.

## Sinh lại

Chạy từ gốc repo. Render cần mạng (tải draw.io viewer và elkjs vào Chromium headless).

```bash
# 1. Lấy lại schema: Postgres tạm (Docker), chạy mọi migration, dump catalog -> reports/schema/
bash reports/tools/schema/dump_schema.sh
# 2. ERD SD-30..35 từ catalog (bố cục ELK, đường nối trực giao)
python3 reports/tools/gen_erd.py
# 3. Render PNG một sơ đồ
node reports/tools/render.mjs reports/drawio/SD-30.drawio reports/image/SD-30.png
# 4. Từ điển dữ liệu
python3 reports/tools/dict/gen_dict_SD-30.py
```

| Thư mục                                    | Nội dung                                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `schema/`                                  | `schema-catalog.json` (cột, ràng buộc, chỉ mục, policy, trigger của 73 bảng) và `schema.sql` (pg_dump schema-only) |
| `tools/schema/`                            | `dump_schema.sh` dựng lại `schema/`; `catalog.sql` là câu truy vấn catalog                                         |
| `tools/gen_erd.py`, `tools/groups.json`    | Sinh ERD SD-30..35; `groups.json` chia 73 bảng vào 5 miền                                                          |
| `tools/elk_layout.mjs`, `tools/render.mjs` | Bố cục ELK và render drawio → PNG                                                                                  |
| `tools/dict/`                              | Sinh từ điển dữ liệu SD-30..34 (phần cơ học từ catalog, phần ý nghĩa viết tay đối chiếu mã nguồn)                  |
| `tools/diagrams/`                          | Script sinh SD-01..04, SD-27..29                                                                                   |
| `tools/gen_sd35_tables.py`                 | Sinh bảng thống kê và danh mục FK cho SD-35                                                                        |
