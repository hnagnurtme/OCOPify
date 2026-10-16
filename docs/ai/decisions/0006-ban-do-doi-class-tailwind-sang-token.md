---
id: DR-0006
title: Bản đồ đổi 864 vi phạm `lint-ui` sang token, theo nhóm, mỗi nhóm một commit
status: Đã chốt
date: 2026-10-17
lane: ui-foundation
author: Solution Architecture / Opus 5
scope: apps/web/src/**/*.tsx, apps/web/src/app/styles/globals.css, apps/web/src/lib/i18n/locales/{vi,en}/*.json
---

## Bối cảnh

`node scripts/check-ui-conventions.mjs` báo 864 vi phạm trên 64 file (con số cơ sở đã chốt,
`docs/ai/LANES.md` §1). Lane `ui-foundation` dọn chúng. Việc này cơ học nhưng không trung
tính: mỗi lần đổi một class Tailwind mặc định sang token là một lần chọn **token nào**, và
chọn sai thì màn hình đổi hình chứ không chỉ đổi tên class.

Kiểm kê giá trị thật trước khi sửa, đếm theo số lần xuất hiện:

| Nhóm                      | Giá trị hay gặp nhất                                                     |
| :------------------------ | :----------------------------------------------------------------------- |
| B2 cỡ chữ (305)           | `text-xs` 124, `text-sm` 99, `text-base` 20, `text-xl` 19, `text-2xl` 17 |
| A4 palette mặc định (202) | `text-gray-900` 14, `text-emerald-600` 13, `bg-slate-100` 12, …          |
| A2 radius (179)           | `rounded-xl` 64, `rounded-2xl` 31, `rounded-lg` 30, `rounded-full` 25    |
| B4 icon `h-N w-N` (177)   | `h-4 w-4` 81, `h-3.5 w-3.5` 19, `h-5 w-5` 16                             |
| A4 màu hard-code (88)     | `[#15803D]` 39, `[#1E4D2B]` 13, `[#E8F5E9]` 9                            |
| A5 arbitrary length (35)  | `-[1400px]` 12, `-[10px]` 4, `-[11px]` 4                                 |
| A2 shadow (26)            | `shadow-md` 9, `shadow-2xl` 5, `shadow-lg` 5                             |
| C4 emoji (10)             | `★` 5, `🎖` 4, `☆` 1                                                      |

## Quyết định

Dọn theo thứ tự dưới, **mỗi nhóm một commit**, và chạy `just test` cộng `just lint` sau mỗi
nhóm. Hai nhóm đầu không đổi hình chút nào; các nhóm sau đổi, nên đi sau và đi riêng.

### 1. B4 — `h-N w-N` → `size-N`

Đổi máy móc, cùng N. Không có trường hợp nào N khác nhau giữa `h-` và `w-` (chính biểu thức
của script đòi hai số bằng nhau mới báo).

### 2. A2 radius — theo bán kính thật, không theo tên

| Class cũ                     | Thay bằng         | Bán kính                   |
| :--------------------------- | :---------------- | :------------------------- |
| `rounded-sm`, `rounded`      | `rounded-inner`   | 0.125/0.25rem → 0.25rem    |
| `rounded-md`                 | `rounded-control` | 0.375rem → 0.375rem (khớp) |
| `rounded-lg`                 | `rounded-surface` | 0.5rem → 0.5rem (khớp)     |
| `rounded-xl`                 | `rounded-overlay` | 0.75rem → 0.75rem (khớp)   |
| `rounded-2xl`, `rounded-3xl` | `rounded-overlay` | 1/1.5rem → 0.75rem         |
| `rounded-full`               | `rounded-pill`    | khớp                       |

Ba bước giữa khớp từng pixel. `rounded-2xl` và `rounded-3xl` co lại, và đó là điều thang
muốn: `docs/rules/11-ui-design-system.md` §A2 nói radius theo **vai trò** — overlay là bước
lớn nhất, không có bước nào lớn hơn.

### 3. A2 shadow — theo tầng, ba bước

| Class cũ                 | Thay bằng         |
| :----------------------- | :---------------- |
| `shadow-sm`, `shadow-md` | `shadow-raised`   |
| `shadow-lg`, `shadow-xl` | `shadow-floating` |
| `shadow-2xl`             | `shadow-overlay`  |

### 4. B2 cỡ chữ — theo cỡ thật, giữ sát nhất

| Class cũ    | rem   | Thay bằng      | rem    | Ghi chú                                                                                                                                                           |
| :---------- | :---- | :------------- | :----- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text-xs`   | 0.75  | `text-label`   | 0.8125 | **không** `text-caption`: caption có `font-weight: 600` và `letter-spacing: 0.04em`, dùng cho badge và header bảng, nên áp cho mọi chữ nhỏ sẽ in đậm cả chú thích |
| `text-sm`   | 0.875 | `text-body`    | 0.875  | khớp                                                                                                                                                              |
| `text-base` | 1     | `text-body`    | 0.875  | co nhẹ; thang không có bước 1rem                                                                                                                                  |
| `text-lg`   | 1.125 | `text-heading` | 1.125  | khớp                                                                                                                                                              |
| `text-xl`   | 1.25  | `text-heading` | 1.125  | co nhẹ                                                                                                                                                            |
| `text-2xl`  | 1.5   | `text-title`   | 1.5    | khớp                                                                                                                                                              |
| `text-3xl`  | 1.875 | `text-display` | 1.875  | khớp                                                                                                                                                              |
| `text-4xl`  | 2.25  | `text-display` | 1.875  | co; chỉ 2 chỗ, đều là số hero                                                                                                                                     |

### 5. A4 palette và màu hard-code — theo nghĩa, không theo sắc

Xám (`gray-*`, `slate-*`, `zinc-*`) là thang nền và chữ phụ, nên đi về token ngữ nghĩa:

| Class cũ                                             | Thay bằng               |
| :--------------------------------------------------- | :---------------------- |
| `text-gray-900`, `text-slate-900`, `text-gray-800`   | `text-foreground`       |
| `text-gray-700`, `text-slate-700`, `text-gray-600`   | `text-muted-foreground` |
| `text-gray-500`, `text-gray-400`, `text-slate-*-400` | `text-muted-foreground` |
| `bg-gray-50`, `bg-slate-50`                          | `bg-background`         |
| `bg-gray-100`, `bg-slate-100`, `bg-slate-200`        | `bg-muted`              |
| `border-gray-200`, `border-slate-200`                | `border-border`         |

Xanh lá (`emerald-*`) và các hex `#15803D`, `#1E4D2B`, `#166534`, `#163820`, `#22C55E` là
**màu brand**, nên về ramp `primary`: chữ dùng `text-primary`, nền đậm `bg-primary`, nền nhạt
(`#E8F5E9`, `#DCFCE7`, `#F0FDF4`, `#EBF3ED`, `#DAE6DC`) dùng `bg-primary-50`.

Vàng (`amber-*`) chia hai nghĩa, và đây là chỗ dễ sai nhất:

- Sao OCOP và huy hiệu hạng → `text-ocop-star`, `bg-ocop-star-light`. Đây là **tier chứng
  nhận**, không phải màu (plan §11).
- Cảnh báo → `text-warning`, `bg-warning-light`, `border-warning`.

Phân biệt bằng ngữ cảnh từng call site, không bằng sed: một `fill-amber-400` trong icon sao là
tier, một `border-amber-300` quanh dải thông báo là cảnh báo.

### 6. A5 arbitrary length — khai token, trừ một ngoại lệ

`-[1400px]` (12 chỗ) là bề rộng khung nội dung storefront: khai `--container-page: 87.5rem`
rồi dùng `max-w-page`. `-[10px]`, `-[11px]`, `-[9px]` là cỡ chữ lọt ngoài thang → dùng
`text-caption`. Các giá trị còn lại là một lần dùng duy nhất cho ảnh và khối cố định
(`-[420px]`, `-[280px]`, …) → khai token `--size-*` khi còn dùng lại, hoặc đổi sang bước
spacing gần nhất khi không.

### 7. C4 emoji — icon `lucide-react`

`★`/`☆` → `Star` với `fill-ocop-star` hoặc `text-muted-foreground`. `🎖` → `Award`. Bốn chỗ
nằm trong `locales/vi/home.json`, tức chuỗi dữ liệu chứ không phải JSX: sửa cả key tiếng Việt
và tiếng Anh cùng lúc để parity không vỡ.

### 8. Ba alias cũ, rồi mới bật công tắc

Thay hết call site của `surface-subtlest`, `gold-*`, `text-2xs`, xoá block `TODO(ui-tokens)`
trong `globals.css`. **Chỉ khi** `check-ui-conventions.mjs` về 0 mới bật `--color-*: initial`
trong `@theme` và thêm `lint-ui` vào recipe `verify`, trong **cùng** một PR — bật sớm là CI đỏ
cho mọi lane đang mở (`docs/ai/00-orchestration.md` §7 Gate 3).

## Vì sao

Thứ tự này đặt cái không đổi hình lên trước để nếu có hồi quy thị giác thì nó chỉ nằm trong
hai nhóm cuối, chứ không lẫn vào 500 thay đổi cơ học. Mỗi nhóm một commit vì `git bisect` trên
một commit 864 dòng không nói được gì.

Chỗ đáng tranh luận nhất là `text-xs` → `text-label` chứ không phải `text-caption`. Chọn
`caption` đúng về cỡ (0.6875 so với 0.75) nhưng sai về vai: nó mang `font-weight: 600` và
`letter-spacing: 0.04em` cho badge và header bảng. Áp lên 124 call site sẽ in đậm và giãn chữ
mọi dòng chú thích trong sản phẩm. `label` giữ nguyên dáng chữ và lệch cỡ 0.0625rem.

## Phương án đã loại và vì sao

| Phương án                                                | Vì sao loại                                                                                        |
| :------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| Một commit cho cả 864                                    | Không bisect được, và review không đọc nổi                                                         |
| Thêm token mới khớp từng class Tailwind (`--text-xs`, …) | Dựng lại đúng thang mà rule 11 bỏ đi; thang theo vai trò mất nghĩa nếu có cả bước theo cỡ          |
| `text-xs` → `text-caption` cho sát cỡ                    | Caption đậm và giãn chữ; 124 call site sẽ đổi dáng, không chỉ đổi cỡ                               |
| Dùng `ui-conventions-allow` cho các chỗ khó              | Cơ chế miễn trừ dành cho ngoại lệ có lý do, không phải để hạ con số (rule 11 §E)                   |
| Đổi `amber-*` sang `warning` bằng sed cho nhanh          | Sao OCOP cũng là `amber`; đổi cả sẽ biến tier chứng nhận thành màu cảnh báo, đúng cái plan §11 cấm |

## Phạm vi ảnh hưởng

- File chạm: 64 file trong `apps/web/src/**`, cộng `globals.css` (token mới `--container-page`,
  xoá block alias) và hai file locale `home.json`.
- Blast radius (`codegraph_explore`): các primitive trong `shared/ui/**` là vùng dùng chéo
  giữa `vendor-onboarding` và `compliance-review`; đổi class trong chúng ảnh hưởng cả hai
  lane, nên nhóm 1–4 chạy trước khi hai lane đó mở.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma (nếu có)

| Figma                           | Dùng thay         | Vì sao                                                         |
| :------------------------------ | :---------------- | :------------------------------------------------------------- |
| `#15803D`, `#1E4D2B`, `#166534` | ramp `primary`    | Ba lần lấy mẫu khác nhau của cùng một xanh brand; token là một |
| `rounded-2xl` (1rem)            | `rounded-overlay` | Thang radius dừng ở 0.75rem, và overlay là vai của các khối đó |
| `#F59E0B` cho sao               | `text-ocop-star`  | Là tier chứng nhận, không phải màu (plan §11)                  |

## Docs đã cập nhật kèm

- [x] `docs/rules/11-ui-design-system.md` — thang token mới `--container-page`
- [x] `docs/ai/LANES.md` — dòng lane `ui-foundation`, con số sau mỗi nhóm
- [ ] `plan/HANDOFF.md` — cập nhật khi về 0 và hai công tắc đã bật
