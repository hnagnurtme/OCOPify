---
id: DR-0041
title: Bề mặt quản trị sàn có bảy trang; năm mục Figma đứng đầu nhóm admin, và "Quản lý danh mục" chính là `/admin/products`
status: Đã chốt
date: 2026-11-01
lane: ui-foundation
author: Solution Architect / Opus 5
scope: apps/web/src/app/navigation/nav.ts, apps/web/src/app/router.tsx, apps/web/src/lib/i18n/locales/{vi,en}/nav.json, apps/web/src/lib/i18n/index.ts, plan/09-platform-admin.md
---

## Bối cảnh

`plan/09-platform-admin.md` dựng bề mặt PLATFORM_ADMIN theo Figma section `Admin` (`395:16719`). Sidebar Figma `181:1398` có năm mục (Tổng quan, Quản lý danh mục, Kiểm soát vận hành, Quản lý ưu đãi, Quản lý hiển thị); Figma vẽ thêm hai trang không có trong sidebar (`504:52049` Kiểm duyệt đánh giá, `504:52367` Giám sát chứng nhận hết hạn). Code đang có năm entry nhóm `admin` ở `nav.ts:191-244`, trong đó `/admin/products` đã là màn kiểm duyệt sản phẩm (DR-0016, DR-0018). Người dùng chốt ngày 2026-11-01: gộp, năm mục Figma lên đầu, giữ các mục đang có ở dưới. Còn phải quyết: route của từng trang, chỗ của hai trang ngoài sidebar, và "Quản lý danh mục" ánh xạ vào đâu.

## Quyết định

Thứ tự nhóm `admin` trong `NAV_ENTRIES`, tất cả `can: { action: 'manage', subject: 'all' }`:

| #    | Route                                                                                          | `labelKey`                 | Nhãn vi             | `inSidebar`                                |
| :--- | :--------------------------------------------------------------------------------------------- | :------------------------- | :------------------ | :----------------------------------------- |
| 1    | `/admin`                                                                                       | `adminOverview`            | Tổng quan           | có                                         |
| 2    | `/admin/products` (đã có)                                                                      | `adminProducts`            | Quản lý danh mục    | có                                         |
| 3    | `/admin/operations`                                                                            | `adminOperations`          | Kiểm soát vận hành  | có                                         |
| 4    | `/admin/promotions`                                                                            | `adminPromotions`          | Quản lý ưu đãi      | có                                         |
| 5    | `/admin/storefront`                                                                            | `adminStorefront`          | Quản lý hiển thị    | có                                         |
| 6    | `/admin/reviews`                                                                               | `adminReviews`             | Kiểm duyệt đánh giá | có                                         |
| 7    | `/admin/operations/certifications`                                                             | `adminCertificationExpiry` | Giám sát chứng nhận | **không** — vào từ trang 3 và từ Tổng quan |
| 8–11 | `/admin/vendor-applications`, `/admin/vendors`, `/admin/users`, `/admin/vendor-certifications` | giữ nguyên                 | giữ nguyên          | có                                         |

"Quản lý danh mục" **là** `/admin/products`: không tạo route mới, chỉ đổi giá trị nhãn trong `nav.json`, đổi tiêu đề trang thành "Quản lý danh mục sản phẩm" và dựng lại bảng theo `396:17922`. Ba tab của "Quản lý hiển thị" dùng `?tab=` trên một route. Nút kỳ "Tháng này" là `actions` của `PageHeader` trang Tổng quan, không phải của header dùng chung. Đăng nhập PLATFORM_ADMIN về `/admin`.

Lane `ui-foundation` đăng ký **một lần** ở pha 0 cả năm namespace mới (`adminDashboard`, `adminOperations`, `adminPromotions`, `adminStorefront`, `adminReviews`) cùng file stub vi/en; sau đó mỗi file thuộc lane tính năng tương ứng.

Đợt sáu giao lại quyền sở hữu module cho các lane đang rảnh, chỉ trong thời gian của đợt: `modules/products/**` sang `admin-moderation`, `modules/promotions/**` sang `admin-promotions`, `modules/contents/**` sang `admin-storefront`. `modules/vendors/**` giữ ngoại lệ đã ghi ở `00-orchestration.md` §2: lane `admin-operations` chỉ tạo file mới.

## Vì sao

- Bảng `396:17922` và modal "Từ chối sản phẩm" là đúng màn "Kiểm duyệt Sản phẩm (Catalog Management)" của IA Cụm 3 màn 3. Hai route cho cùng một hàng đợi là hai nguồn sự thật cho câu "ai được xuất bản". Chữ "danh mục" của Figma nghĩa là catalog; tiêu đề trang thêm "sản phẩm" vì `admin/categories` có thật trong API.
- `manage all` chứ không subject miền: CASL bỏ điều kiện khi câu hỏi chỉ nêu kiểu, nên `manage Product` trả "có" cho mọi chủ HTX (DR-0018). Không thêm subject thì không chạm `packages/shared-types/src/auth/**`.
- Kiểm duyệt đánh giá vào sidebar vì nó là một hàng đợi việc, không trang nào khác dẫn tới nó. Giám sát chứng nhận thì Figma tự đặt eyebrow "Kiểm soát vận hành", nên nó là trang con.
- Đăng ký namespace một lần ở pha 0 để năm lane chạy song song không cùng sửa `lib/i18n/index.ts` — đúng loại conflict rule 12 §E1 nêu.
- Có route `/admin` thì link `to="/admin"` ở `storefront-header.tsx:396` (đang rơi về `/`) tự đúng.

## Phương án đã loại và vì sao

| Phương án                                               | Vì sao loại                                                                                                               |
| :------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------ |
| Trang mới `/admin/catalog`, giữ `/admin/products` riêng | Hai màn cùng một hàng đợi `PENDING_REVIEW`, hai bộ hành động xuất bản                                                     |
| Ánh xạ "Quản lý danh mục" sang `admin/categories`       | Bảng Figma là sản phẩm, có HTX, hạng sao, quy cách — không phải cây danh mục                                              |
| Đặt năm mục Figma thành nhóm sidebar thứ ba             | Người dùng đã chốt gộp vào một nhóm                                                                                       |
| Đưa Giám sát chứng nhận vào sidebar                     | Figma không vẽ, và eyebrow đặt nó dưới Kiểm soát vận hành                                                                 |
| Gộp vào `/admin/vendor-certifications`                  | Trang đó là hàng đợi thẩm định ATTP (hành động ghi), trang mới là giám sát hạn trên cả chứng nhận OCOP sản phẩm (chỉ đọc) |
| Nút kỳ trong `header.tsx` dùng chung                    | Chỉ Tổng quan có kỳ; header dùng chung không biết trang nào cần                                                           |
| Thêm subject `Platform` vào `ability.ts`                | Không thêm năng lực gì so với `manage all`, mà buộc đổi hợp đồng dùng chung                                               |

## Phạm vi ảnh hưởng

- File chạm: `nav.ts`, `router.tsx`, `nav.json` (vi, en), `lib/i18n/index.ts`, năm cặp file locale stub, `features/auth/hooks/use-login-form.ts` (lane `auth-polish`).
- Blast radius: `navRequirementFor`/`navEntryFor` (`nav.ts:255-270`) khớp tiền tố dài nhất, nên entry `/admin` chỉ là phương án cuối cho đường dẫn admin chưa đăng ký — cùng quyền `manage all`, không mở rộng quyền. Sidebar phải đánh dấu `/admin` active chính xác (`end`), giống `/vendor`.
- Có đổi hợp đồng API / schema không: **không** ở DR này. Các migration và endpoint của `plan/09` §3–§4 đi theo câu hỏi riêng Q32–Q42.

## Docs đã cập nhật kèm

- [x] `plan/09-platform-admin.md`
- [x] `docs/ai/LANES.md` (đợt sáu, Q32–Q42)
- [x] `docs/ai/decisions/README.md`
