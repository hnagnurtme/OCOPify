---
id: DR-0007
title: Ba entry sidebar của đợt ba trỏ vào trang `UnderConstruction`; `/vendor/orders` tắt khỏi sidebar
status: Đã chốt
date: 2026-10-17
lane: ui-foundation
author: Solution Architecture / Opus 5
scope: apps/web/src/app/router.tsx, apps/web/src/app/navigation/nav.ts, apps/web/src/app/components/under-construction.tsx
---

## Bối cảnh

`apps/web/src/app/navigation/nav.ts` khai `inSidebar: true` cho bốn đường mà `router.tsx`
chưa đăng ký: `/vendor/products`, `/vendor/orders`, `/admin/vendors`, `/admin/users`. Router
kết thúc bằng `<Route path="*" element={<Navigate to="/" replace />} />`
(`router.tsx:123`), nên bấm vào bất kỳ entry đó **đẩy người dùng về trang chủ** — không phải
404, không phải một trang đang xây. Và lỗi chỉ lộ với người **có** quyền, tức đúng nhóm sẽ
được demo (`docs/ai/00-orchestration.md` §9).

Ba đường đầu có lane phủ ở đợt ba (`vendor-catalog`, `admin-vendors`, `admin-users`), cả ba
chưa có plan. `/vendor/orders` **không lane nào** nhận: chưa có module `orders` trong
`apps/api/src/modules/`.

## Quyết định

1. `/vendor/orders` đặt `inSidebar: false`, kèm comment trỏ về DR này. Entry vẫn nằm trong
   registry để `RouteGuard` còn biết yêu cầu quyền của nó, và bật lại là một dòng khi có lane.
2. Ba đường còn lại **giữ `inSidebar: true`** và nay có route thật, trỏ vào một trang
   `UnderConstruction` dùng chung trong `apps/web/src/app/components/`. Trang in tên mục
   (lấy từ `labelKey` của entry, nên không có chuỗi thứ hai để lệch) và câu `nav.comingSoon`
   đã có trong cả hai locale.
3. Lane đợt ba thay `element` của route mình bằng page thật. Không ai phải sửa `router.tsx`
   cho một route **mới**, nên không có hai lane cùng thêm route vào cùng một file — đúng cách
   chống conflict đã chốt (`docs/ai/00-orchestration.md` §6).

## Vì sao

Một đường dẫn có trong menu mà bấm vào bị đẩy về trang chủ đọc như tài khoản bị mất quyền.
Một trang nói "đang được xây dựng" đọc như một tính năng chưa mở. Cùng một trạng thái code,
hai kết luận khác nhau của người dùng, và chỉ cái thứ hai là đúng.

`/vendor/orders` khác ba đường kia ở một điểm kiểm được: không có module `orders` ở backend,
nên không có gì để dựng kể cả khi có người làm. Quảng cáo một mục như thế trong menu là hứa
một tính năng không tồn tại — khác với ba mục có lane và có endpoint.

Lấy nhãn từ `labelKey` thay vì truyền chuỗi vào trang: nếu không, tên mục trong sidebar và
tiêu đề trang là hai nguồn, và lần đổi tên đầu tiên sẽ làm chúng lệch.

## Phương án đã loại và vì sao

| Phương án                                               | Vì sao loại                                                                                         |
| :------------------------------------------------------ | :-------------------------------------------------------------------------------------------------- |
| Tắt cả bốn entry khỏi sidebar                           | Ba lane đợt ba mở trong cùng đợt; tắt rồi bật lại là hai lần sửa file hội tụ, mỗi lần một lane khác |
| Giữ nguyên, để `*` đẩy về trang chủ                     | Đọc như mất quyền. Và chỉ lộ với người có quyền, tức nhóm demo                                      |
| Trả 404 cho ba đường đó                                 | 404 nói "không tồn tại"; ba mục này tồn tại và đang được làm                                        |
| Mỗi lane đợt ba tự thêm route của mình vào `router.tsx` | Ba lane cùng sửa một file hội tụ — đúng cái §6 chặn                                                 |
| Để trang placeholder trong `features/<lane>/`           | Thư mục đó thuộc lane đợt ba; lane `ui-foundation` không được tạo file trong đó (rule 12 §E1)       |

## Phạm vi ảnh hưởng

- File chạm: `apps/web/src/app/components/under-construction.tsx` (mới),
  `apps/web/src/app/router.tsx`, `apps/web/src/app/navigation/nav.ts`. Cả ba thuộc cột
  `Sở hữu` của lane này.
- Blast radius (`codegraph_explore`): `NAV_ENTRIES` có 3 call site (`navRequirementFor`,
  `visibleNavEntries`, `sidebar.tsx`); đổi `inSidebar` của một entry chỉ đổi đầu ra của
  `visibleNavEntries`, không đổi `guardFor` — nên `/vendor/orders` vẫn được bảo vệ đúng như
  trước, chỉ không còn hiện trong menu. `test/route-guard-ability.test.tsx` phủ `guardFor`.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma (nếu có)

| Figma | Dùng thay | Vì sao                                                                             |
| :---- | :-------- | :--------------------------------------------------------------------------------- |
| —     | —         | Figma không có màn hình cho ba mục này; không bịa ra là có (§10 của orchestration) |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — dòng lane `ui-foundation`
- [x] `docs/ai/00-orchestration.md` §9 — bảng bốn entry nay nói trạng thái thật
- [ ] `docs/rules/11-ui-design-system.md` — không thêm primitive nào vào `shared/ui`
