---
id: DR-0009
title: Năm kịch bản E2E chạy trên web thật nhưng chặn API ở tầng mạng, không dựng dữ liệu backend
status: Đã chốt
date: 2026-10-17
lane: qa
author: Solution Architecture / Opus 5
scope: e2e/**, playwright.config.ts, package.json, justfile
---

## Bối cảnh

`plan/01-plan.md` §13 bước 10 và `docs/ai/01-agent-roles.md` §6 chốt năm kịch bản smoke:

1. F5 giữa bước 3 giữ `?step=`.
2. Deep link `?step=` sau F5.
3. Nộp hồ sơ hai lần — lỗi phải ra lỗi, không phải toast đỏ vô nghĩa.
4. `NEED_INFO` → sửa → `RESUBMITTED` → `ACCEPTED`.
5. Upload chết ở nhịp 3 → `Thử lại` gọi lại `confirm` với cùng `storageKey`, không upload lại.

Repo chưa có Playwright và chưa có thư mục `e2e/`. Không có kịch bản nào chạy được nếu thiếu
một phiên đã đăng nhập và một hồ sơ ở đúng trạng thái.

## Quyết định

Playwright 1.64.1 + Chromium. Test mở **web thật** (`vite preview` trên bản build), còn API bị
chặn bằng `page.route` tại biên `http://localhost:3000`: mỗi kịch bản khai đúng những phản hồi
nó cần, kể cả `PUT` lên MinIO giả.

Không dựng dữ liệu qua API thật, và không đăng nhập thật. Phiên được tạo bằng cách chặn
`POST /api/v1/auth/refresh` và trả một `context` có `activeVendorId` rỗng — đúng đường mà
`main.tsx` đi khi khởi động.

`just e2e` chạy bộ này; `just e2e-ui` mở chế độ xem. Playwright **không** nằm trong
`just verify`: nó cần một bản build và một cổng, nên nó là một bước CI riêng.

## Vì sao

Năm kịch bản này đều là hành vi của tầng web, không phải của backend. Cái chúng kiểm là: URL
có giữ bước không, một lỗi 409 có hiện ra thành chữ đọc được không, nút `Thử lại` gọi nhịp nào.
Backend đã có test riêng cho state machine (`just test-integration`, 517 test), nên dựng lại
dữ liệu thật ở đây mua thêm độ chậm và độ rung chứ không mua thêm độ phủ.

Chặn ở tầng mạng còn cho làm được thứ mà một API thật không cho: **bắt nhịp 3 của upload thất
bại** đúng một lần rồi thành công ở lần gọi lại, và đếm xem nhịp 2 có chạy lại hay không. Đó
chính là kịch bản 5, và nó không thể dựng bằng dữ liệu seed.

Chạy trên bản build thay vì dev server: bản build là thứ đi lên staging, và nó là chỗ `lazy()`
chia chunk thật — một route hỏng vì chunk sai không hiện ra ở dev.

## Phương án đã loại và vì sao

| Phương án                                                           | Vì sao loại                                                                                                                   |
| :------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------- |
| E2E thật: API + Postgres + MinIO + Mailpit, seed hồ sơ qua endpoint | Mỗi kịch bản cần một hồ sơ ở một trạng thái khác nhau; và kịch bản 5 đòi nhịp 3 thất bại có kiểm soát, backend không làm được |
| Chỉ dùng vitest + jsdom cho cả năm                                  | jsdom không chạy bản build, không có điều hướng thật, và `?step=` sau F5 là hành vi của trình duyệt                           |
| Chạy trên `vite dev`                                                | Dev server không chia chunk như bản build; một route `lazy()` hỏng chỉ lộ ở bản build                                         |
| Dùng MSW trong trang thay vì `page.route`                           | Thêm một tầng mock vào bundle sản phẩm; `page.route` nằm ngoài trang và không đổi thứ được build                              |
| Đưa Playwright vào `just verify`                                    | `verify` chạy ở mọi lane và mọi commit; e2e cần build + cổng, nên nó là một job CI riêng                                      |

## Phạm vi ảnh hưởng

- File chạm: `playwright.config.ts` (mới), `e2e/**` (mới), `package.json` (devDependency
  `@playwright/test`, script `test:e2e`), `justfile` (`e2e`, `e2e-ui`).
- Không file code sản phẩm nào. Lane `qa` chỉ ghi `test/**` và `e2e/**` theo
  `docs/ai/01-agent-roles.md` §6; `playwright.config.ts`, `package.json` và `justfile` là hạ
  tầng chạy test, ghi ở đây để lane khác biết vì sao chúng đổi.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma (nếu có)

| Figma | Dùng thay | Vì sao                     |
| :---- | :-------- | :------------------------- |
| —     | —         | Không thuộc tầng hình thức |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — dòng lane `qa`
- [x] `plan/HANDOFF.md` — §6 mục 6
- [ ] `docs/rules/08-testing.md` — bổ sung mục E2E khi bộ này ổn định hơn một phiên
