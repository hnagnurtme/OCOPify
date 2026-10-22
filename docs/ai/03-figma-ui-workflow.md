---
title: Quy trình Figma → component
description: Bảy bước từ một node Figma tới component đạt lint-ui, và bảng quy đổi token
status: stable
updated: 2026-10-22
owner: Solution Architecture
---

# Quy trình Figma → component

> Figma là nguồn **hình thức và logic tương tác**. Không phải nguồn nghiệp vụ (rule 12 §B1).
>
> File design system: `sLdzayGzNkNAJdylyXy7o6`. Brand primary `#168a5b`. Font `Be Vietnam Pro` (web tự host Inter variable — xem §4).

---

## 1. Bảy bước

### Bước 1 — Nạp skill trước khi gọi tool

Nạp `figma-design-to-code` **trước** `get_design_context`. Bắt buộc, không phải khuyến nghị: skill mang theo quy trình thích nghi reference về project và thứ tự ưu tiên hint trong response.

### Bước 2 — Lấy context đúng node

`get_design_context` với `nodeId` + `fileKey`. Node của luồng này:

| Section            | Node        |
| :----------------- | :---------- |
| Đăng ký HTX        | `222:8979`  |
| Wizard 4 bước      | `222:8999`  |
| PendingDashboard   | `222:11134` |
| Xét duyệt HTX      | `222:11156` |
| Sidebar Compliance | `181:1395`  |
| Hồ sơ quá hạn SLA  | `504:50363` |
| RejectModal        | `226:13721` |
| RevisionModal      | `226:15400` |
| Toast phê duyệt    | `226:15451` |
| Design System      | `61:4207`   |
| auth               | `264:9634`  |

Section `Vendor` là `61:4211`. Bảng node đầy đủ 28 màn — 14 desktop, 14 mobile — nằm ở
[DR-0027](decisions/0027-node-id-vendor-va-nguyen-nhan-lech-figma.md), kèm khung dùng chung
(`Vendor navigation` 256px, `Page header` 76px có breadcrumb, `Page content` padding 24 gap 20).
Năm màn hay dùng nhất:

| Màn                        | Node        |
| :------------------------- | :---------- |
| Tổng quan doanh nghiệp     | `13:2058`   |
| Hồ sơ pháp lý, OCOP & ATTP | `200:15169` |
| Quản lý tồn kho nhanh      | `497:41783` |
| Tạo sản phẩm               | `497:41555` |
| Quản lý chứng nhận OCOP    | `497:42506` |

**Sửa một câu sai của bản trước (2026-10-22).** Bản trước ghi rằng node id của sáu màn desktop
"chưa xác định" vì `get_figma_data` đặt tên phần tử con bằng id tổng hợp dạng `EL-39018b3f`. Sai.
`EL-xxxxxxxx` là khoá **khử trùng lặp** cho subtree lặp lại — sidebar, footer, header — mà response
gom vào khối `ELEMENTS` để khỏi in lại chín lần; mọi frame cấp màn hình vẫn mang node id thật dạng
`200:15169`. `get_figma_data` trên `61:4211` với `depth` 4 trả ~123 KB và liệt kê đủ 28 id. Gọi lại
từng node con với `depth` 2–3 là ra text, padding, fill, stroke.

Hệ quả của câu sai đó: `plan/06` và `plan/07` neo vào Figma bằng chuỗi văn bản (`TRASUOI15`,
`Vé hoàn & RTO`, `Nộp hồ sơ gia hạn`), và đợt bốn dựng năm màn `vendor-ops` từ văn bản plan chứ
không từ node — nên bố cục lệch Figma mà bảng "Lệch Figma" của DR-0026 không bắt được dòng nào.
Bảng lệch đã đo ở DR-0027. Từ nay neo bằng node id, không bằng chuỗi văn bản: chuỗi đổi theo bản
nháp design, node id thì không.

Hai màn của đợt ba **không có** trong file design: quản gian hàng trên bề mặt admin, và quản lý người dùng. Dựng từ primitive đã có, không bịa ra là Figma có (DR-0011, DR-0013).

`get_screenshot` khi cần đối chiếu mắt thường; `get_metadata` khi chỉ cần cấu trúc, rẻ hơn. Cần
node id của từng màn trong một section thì `get_figma_data` với `depth` 4 là đủ (DR-0027).

Ba điều đã kiểm thật (2026-10-16) để không mất lượt gọi:

- Cả file nằm trên **một** page, `0:1`. `get_metadata` ở `0:1` trả 1,9 triệu ký tự và bị chặn vì quá giới hạn token. Luôn truyền `nodeId` của section hoặc frame cụ thể, không bao giờ của page.
- Node `226:15451` (toast phê duyệt, plan §5.5) **không còn tồn tại** trong file. Lane `admin` lấy nội dung toast từ plan §5.5 và locale, không chờ node này; muốn bản thiết kế thì tìm lại node mới trong section `Xét duyệt HTX` (`222:11156`).
- Tài khoản Figma đang ở tier `student`/`starter` với `code_layers_enabled: false` và `specs_enabled: false`. Code Connect và Figma specs **không dùng được**; `search_design_system`, `get_design_context`, `get_metadata`, `get_screenshot` dùng được bình thường.

### Bước 3 — Lọc: cái gì giữ, cái gì bỏ

Giữ: thứ tự bước, nhóm trường, nhãn tiếng Việt, placeholder, trạng thái rỗng, nội dung toast, điều kiện hiện/ẩn.

Bỏ ngay, không bàn: màu hex, radius, cỡ chữ, shadow, khoảng cách tuyệt đối, thanh trạng thái iOS trong frame mobile, footer lặp trong từng frame, icon vẽ rời bằng SVG inline.

Bảng đối chiếu đầy đủ 11 dòng: `plan/01-plan.md` §11.

### Bước 4 — Tìm primitive đã có trước khi viết mới

```
codegraph_explore "shared/ui input select file-input upload-progress"
```

`apps/web/src/shared/ui/` hiện có 61 primitive, 0 vi phạm `lint-ui`. Primitive còn chưa port ở `/Users/anhnon/Viot/rts/apps/web/src/shared/ui/`: `chart/`, `weekday-picker`, `time-field`, `reorder-list`, `tabs`, `side-panel`, `panel-form`, `data-list`, `disclosure-row`, `fact-strip`, `toggle-chip`, `collapsible`. Port cái nào thật dùng, không port cả bộ.

Chỉ viết mới khi cả hai nguồn trên đều không có.

### Bước 5 — Viết Decision Record

Trước khi code. Mọi lệch Figma vào bảng "Lệch Figma" của DR, mỗi lệch một dòng (rule 12 §D3).

### Bước 6 — Quy về token

Bảng quy đổi ở §2. Không hex, không palette Tailwind mặc định, không arbitrary px.

### Bước 7 — Kiểm trước khi commit

```bash
node scripts/check-ui-conventions.mjs   # hoặc: just lint-ui
just lint                               # jsx-a11y, --max-warnings=0
just typecheck
```

Thêm: thử ở bề rộng 390px (gutter 16px, không scroll ngang, control 44px), và đi hết màn hình bằng bàn phím.

---

## 2. Bảng quy đổi Figma → token

| Figma                                  | Dùng                                                                |
| :------------------------------------- | :------------------------------------------------------------------ |
| `#0F172A`                              | `text-foreground`                                                   |
| `#64748B`                              | `text-muted-foreground`                                             |
| `#E2E8F0`                              | `border-border`                                                     |
| `#F8FAFC`                              | `bg-background`                                                     |
| `#1E6915` (nhấn stepper)               | `bg-primary` — ramp `primary-700` = `#006a43`                       |
| `#F59E0B` (sao OCOP)                   | `text-ocop-star` / `bg-ocop-star-light`                             |
| `borderRadius: 3.4028234663852886e+38` | `rounded-pill`                                                      |
| `rounded-lg`, `rounded-2xl`            | `rounded-control` / `surface` / `overlay` / `inner` / `pill`        |
| `fontSize: 13`                         | `text-label` (0.8125rem)                                            |
| `fontSize: 16` cho label trường        | `text-body` (0.875rem), hoặc `text-heading` cho tiêu đề nhóm        |
| `text-sm`, `text-xl` …                 | `text-caption` / `body` / `label` / `heading` / `title` / `display` |
| `shadow-sm` …                          | `shadow-raised` / `floating` / `overlay`                            |
| `h-4 w-4` trên icon                    | `size-4`                                                            |
| `gap: -41px`                           | `justify-between`                                                   |
| Icon SVG inline                        | `lucide-react`                                                      |
| Ô vuông 20px có dấu check              | `CheckboxField`                                                     |
| Footer lặp trong frame                 | `StorefrontFooter` của `shared/ui`                                  |
| Emoji trên giao diện                   | icon `lucide-react` + token màu                                     |

Thang token đầy đủ: `docs/rules/11-ui-design-system.md`. Định nghĩa: `apps/web/src/app/styles/globals.css`.

Ba token là alias tạm, có `TODO(ui-tokens)` trong `globals.css`: `surface-subtlest`, `gold-*`, `text-2xs`. Không dùng cho code mới — thay call site rồi xoá block alias.

---

## 3. Biến thể khai bằng `cva`, không khai bằng prop `className`

Primitive nhận `size`/`tone`/`variant`, không nhận `h-*` hay `w-[88px]` từ call site (rule 11 §B3, §D4). Call site cần chiều cao khác thang: đó là một thang mới — thêm vào `cva` của primitive kèm DR, không truyền class vào.

---

## 4. Font

Figma ghi `Be Vietnam Pro`. Web tự host `@fontsource-variable/inter` (HANDOFF §2 bước 4). Lệch này **đã chốt**, không mở lại trong DR mới; cần đổi thì nâng thành một DR riêng có đo tải trang và kiểm dấu tiếng Việt.

---

## 5. Chiều ngược: code → Figma

1. `search_design_system` **trước** — tìm component/variable/style đã có.
2. Web page: gọi song song `generate_figma_design` (ảnh chụp pixel-perfect) và `use_figma` (dựng từ component design system đã import). Tinh chỉnh output `use_figma` theo ảnh, rồi xoá ảnh tham chiếu.
3. Nạp skill `figma-use` trước `use_figma` — bắt buộc.
4. Không sinh component mới khi design system đã có bản khớp (rule 12 §B3).
