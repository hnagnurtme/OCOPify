---
title: Decision Record đã ghi
description: Mục lục DR của các phiên agent
status: stable
updated: 2026-10-23
owner: Solution Architecture
---

# Decision Record đã ghi

Quy trình và điều kiện bắt buộc: [`../02-decision-records.md`](../02-decision-records.md). Mẫu: [`TEMPLATE.md`](TEMPLATE.md).

| ID                                                      | Tiêu đề                                                                            | Lane            | Trạng thái | Ngày       |
| :------------------------------------------------------ | :--------------------------------------------------------------------------------- | :-------------- | :--------- | :--------- |
| [DR-0001](0001-gioi-han-file-upload-10mb.md)            | Giới hạn file upload là 10MB, Figma sửa theo backend                               | `contract`      | Đã chốt    | 2026-10-16 |
| [DR-0002](0002-dia-chi-lay-hang-hai-cap.md)             | Địa chỉ lấy hàng hai cấp, bỏ cấp Quận/Huyện                                        | `contract`      | Đã chốt    | 2026-10-17 |
| [DR-0003](0003-danh-muc-ngan-hang-nhan-tien.md)         | Danh mục ngân hàng lên bảng `banks` với endpoint công khai                         | `contract`      | Đã chốt    | 2026-10-17 |
| [DR-0004](0004-rls-cho-ba-bang-vendor-content.md)       | RLS cách ly theo `vendor_id` cho ba bảng nội dung gian hàng                        | `contract`      | Đã chốt    | 2026-10-17 |
| [DR-0005](0005-nguon-du-lieu-hanh-chinh.md)             | Dữ liệu hành chính từ dump, danh sách tỉnh về đúng 34 đơn vị                       | `contract`      | Đã chốt    | 2026-10-17 |
| [DR-0006](0006-ban-do-doi-class-tailwind-sang-token.md) | Bản đồ đổi 864 vi phạm `lint-ui` sang token, bảy nhóm                              | `ui-foundation` | Đã chốt    | 2026-10-17 |
| [DR-0007](0007-bon-entry-sidebar-chua-co-route.md)      | Ba entry sidebar đợt ba trỏ `UnderConstruction`; `/vendor/orders` tắt khỏi sidebar | `ui-foundation` | Đã chốt    | 2026-10-17 |
| [DR-0008](0008-role-selector-la-radiogroup.md)          | `RoleSelector` là `radiogroup`; ba trạng thái OTP về locale                        | `auth-polish`   | Đã chốt    | 2026-10-17 |

| [DR-0009](0009-e2e-smoke-chan-api-o-tang-mang.md) | Năm kịch bản E2E chạy trên web thật, API chặn ở tầng mạng | `qa` | Đã chốt | 2026-10-17 |
| [DR-0010](0010-buoc-2-thu-du-truong-cua-schema.md) | Bước 2 thu đủ trường của schema; địa chỉ pháp lý về hai cấp | `contract` + `vendor` | Đã chốt | 2026-10-17 |
| [DR-0011](0011-pham-vi-man-quan-ly-nguoi-dung.md) | `/admin/users` ship nửa đọc cộng ba hành động đảo được | `admin-users` | Đã chốt | 2026-10-17 |
| [DR-0012](0012-quyen-tren-san-pham-cua-gian-hang.md) | Gian hàng gửi duyệt, sàn xuất bản; RLS `vendor` cho bốn bảng sản phẩm | `vendor-catalog` + `contract` | Đã chốt | 2026-10-17 |
| [DR-0013](0013-pham-vi-man-quan-gian-hang.md) | `/admin/vendors` ship danh sách cộng ba hành động; `OFFLINE` là công tắc hiển thị | `admin-vendors` | Đã chốt | 2026-10-17 |
| [DR-0016](0016-man-kiem-duyet-san-pham-cua-san.md) | `/admin/products` là màn Kiểm duyệt Sản phẩm; `/vendor/products` đòi phiên gắn gian hàng | `vendor-catalog` + `ui-foundation` | Đã chốt | 2026-10-17 |
| [DR-0014](0014-be-mat-quan-san-pham-cua-gian-hang.md) | Một route `/vendor/products`, bảng sửa tồn kho tại chỗ, tab thứ năm `Tất cả` làm mặc định | `vendor-catalog` | Đã chốt | 2026-10-17 |
| [DR-0015](0015-provincesummary-thieu-id.md) | `ProvinceSummary` trả thêm `id`, để màn hình đặt được `originProvinceId` | `vendor-catalog` + `contract` | Đã chốt | 2026-10-17 |
| [DR-0017](0017-vo-ngoai-sidebar-va-app-bar.md) | Sidebar có dải workspace, chân cố định; app bar mang breadcrumb, công tắc giao diện và ngôn ngữ | `ui-foundation` | Đã chốt | 2026-10-17 |
| [DR-0019](0019-rls-cho-gio-hang-va-so-dia-chi.md) | `carts`, `platform_vouchers` và `user_addresses` được bật RLS | `contract` | Đã chốt | 2026-10-17 |
| [DR-0020](0020-vo-ngoai-wizard-dang-ky-htx.md) | Wizard đăng ký HTX dùng khung thương hiệu đặt giữa, StepRail và một Card cho mỗi bước | `vendor` | Đã chốt, thay một phần bởi DR-0021 | 2026-10-20 |
| [DR-0021](0021-sua-lech-giao-dien-luong-dang-ky-htx.md) | Wizard HTX đặt nút trong Card trên desktop, thanh nút cố định trên mobile; bước 1 luôn đã xong; logo có biến thể xếp dọc | `vendor` | Đã chốt | 2026-10-22 |
| [DR-0022](0022-anh-tai-lieu-ho-so-va-xac-nhan-mat-khau.md) | Tài liệu hồ sơ HTX trả signedUrl sống 10 phút cho chủ hồ sơ; /register có ô xác nhận mật khẩu chỉ kiểm ở trình duyệt | `vendor` | Đã chốt | 2026-10-22 |
| [DR-0023](0023-ban-chup-quyet-dinh-ocop-va-bucket-private.md) | Mỗi chứng nhận OCOP mang bản chụp quyết định; tài liệu hồ sơ HTX nằm trong bucket private | `vendor` | Đã chốt | 2026-10-22 |
| [DR-0018](0018-be-mat-man-kiem-duyet-san-pham.md) | Bề mặt màn kiểm duyệt sản phẩm của sàn | `vendor-catalog` | Đã chốt | 2026-10-17 |
| [DR-0024](0024-be-mat-tu-phuc-vu-cua-gian-hang.md) | Voucher gian hàng thuộc quyền OWNER và ADMIN; huy hiệu cạnh tên gian hàng nói trạng thái hoạt động | `vendor-ops` | Đã chốt | 2026-10-22 |
| [DR-0025](0025-media-gian-hang-chung-nhan-attp-va-phieu-ho-tro.md) | `media_assets` mang `vendor_id`; logo không qua duyệt còn tài liệu chứng nhận thì có; phiếu hỗ trợ đòi đăng nhập | `vendor-ops` | Đã chốt | 2026-10-22 |
| [DR-0026](0026-be-mat-thi-cong-dot-bon.md) | Tiền tố key ảnh giữ theo R2; một endpoint cho cả trả lại lẫn thu hồi chứng nhận; thao tác theo lô chạy bằng n request | `vendor-ops` | Đã chốt | 2026-10-22 |

| [DR-0027](0027-node-id-vendor-va-nguyen-nhan-lech-figma.md) | Mọi màn section `Vendor` đều có node id thật; bề mặt vendor lệch Figma vì dựng từ plan thay vì từ node | `vendor-ops` | Đã chốt | 2026-10-22 |

| [DR-0028](0028-vo-trang-vendor-va-man-ho-so-theo-figma.md) | Vỏ trang vendor dùng dải tiêu đề cố định của `PageShell`; màn Hồ sơ sao & ATTP về đúng ba khối Figma | `vendor-ops` | Đã chốt | 2026-10-22 |

| [DR-0029](0029-man-san-pham-gian-hang-theo-figma.md) | `/vendor/products` về ba khối Figma: tab pill có số đếm cùng hàng nút tạo, hộp bộ lọc riêng, thêm cột Quy cách | `vendor-catalog` | Đã chốt | 2026-10-22 |
| [DR-0030](0030-bon-man-vendor-con-lai-theo-figma.md) | Bốn màn vendor còn lại theo Figma: thiết lập cửa hàng hai cột, dải số liệu chứng nhận, hộp cơ chế voucher, trang đăng sản phẩm | `vendor-ops` + `vendor-catalog` | Đã chốt | 2026-10-22 |

| [DR-0031](0031-anh-dai-dien-trong-danh-sach-san-pham-gian-hang.md) | `VendorProductSummary` mang thêm `primaryImage`, lấy bằng một truy vấn gom theo `productIds` | `contract` + `vendor-catalog` | Đã chốt | 2026-10-22 |
| [DR-0032](0032-bang-san-pham-gian-hang-va-mot-man-sua-duy-nhat.md) | Bảng `/vendor/products` còn chín cột Figma, bỏ dải KPI; mọi lối sửa đi tới `/vendor/products/:id/edit`, panel sửa nhanh bị xoá | `vendor-catalog` | Đã chốt | 2026-10-22 |

| [DR-0033](0033-man-dang-va-sua-san-pham-theo-figma.md) | Màn đăng/sửa sản phẩm theo sáu nhóm Figma; ô bắt buộc mang dấu `*`, mô tả có bộ đếm, khoá khi đã phát hành nói thành câu | `vendor-catalog` | Đã chốt | 2026-10-23 |
| [DR-0034](0034-ban-chup-chung-nhan-trong-chi-tiet-san-pham.md) | Chi tiết sản phẩm trả `certifications[].documentUrl`, link ký sống 10 phút cho tệp private | `contract` + `vendor-catalog` | Đã chốt | 2026-10-23 |

| [DR-0035](0035-chi-phi-kiem-dieu-kien-cong-khai-san-pham.md) | Materialize điều kiện công khai sản phẩm thành một cờ tĩnh cộng một khung thời gian chứng nhận; `catalog_product_is_public` còn lại làm nguồn chân lý | `contract` | Đã chốt | 2026-10-23 |

| [DR-0036](0036-policy-gio-hang-va-dia-chi-ap-cho-vai-owner.md) | Mười sáu policy của giỏ hàng, sổ địa chỉ và đơn hàng áp cho cả `boilerplate_owner` | `contract` | Đã chốt | 2026-10-23 |
| [DR-0037](0037-be-mat-don-hang-cua-gian-hang.md) | Bề mặt đơn hàng của gian hàng dựng trên sub-order, bốn bước, hai trang | `vendor-orders` | Đã chốt | 2026-10-27 |
| [DR-0038](0038-man-doanh-so-doi-soat-cua-gian-hang.md) | Màn Doanh số & Đối soát đọc sổ cái theo từng đơn, và nói đúng cơ chế chi trả thay vì mã kỳ | `vendor-finance` | Đã chốt | 2026-10-27 |
| [DR-0039](0039-man-tong-quan-cua-gian-hang.md) | Màn Tổng quan chỉ đọc bốn endpoint đã có; khối tiền nằm sau `CanAction` nên STAFF không bắn request, khối không có dữ liệu thì bị bỏ | `vendor-ui` | Đã chốt | 2026-10-27 |
| [DR-0041](0041-be-mat-quan-tri-san-bay-trang.md) | Bề mặt quản trị sàn bảy trang; năm mục Figma đứng đầu nhóm admin, "Quản lý danh mục" là `/admin/products` | `ui-foundation` | Đã chốt | 2026-11-01 |
| [DR-0042](0042-ban-do-nhan-figma-be-mat-quan-tri-san.md) | Bảy trang quản trị sàn dựng theo bản đồ nhãn Figma; thiếu `StatTile`, `SeriesChart`, `CheckboxGroup`, biến thể `Alert`/`ProgressBar` (+ hai primitive pha 4); 44 lệch Figma chuyển về Q32–Q42 | `ui-foundation` | Đã chốt | 2026-11-01 |
| [DR-0043](0043-vai-tro-nhan-su-san-theo-ban.md) | Nhân sự sàn giữ role `PLATFORM_ADMIN` và cột `users.platform_desk` chọn bàn (Kiểm duyệt, Kế toán, Phân xử); `NULL` là quản trị tổng giữ `manage all` | `contract` | Đã chốt | 2026-11-06 |
| [DR-0044](0044-ban-kiem-duyet-ban-do-nhan-va-tong-quan.md) | Bàn Kiểm duyệt dựng theo bản đồ nhãn Figma trên primitive sẵn có; `GET compliance/summary` trả bốn con số, năm hoạt động gần nhất, năm hồ sơ quá hạn | `compliance` | Đã chốt | 2026-11-06 |
| [DR-0045](0045-ban-ke-toan-san-tong-quan-ky-quy-boi-hoan.md) | Bàn Kế toán Sàn đọc bốn endpoint chỉ đọc dưới `finance/*` (`FinanceDesk`); số dư ký quỹ từ `sub_orders`, dòng tiền và doanh thu dịch vụ từ sổ cái; phần cần cột Pha 3 để EmptyState | `finance` | Đã chốt | 2026-11-06 |
| [DR-0046](0046-ban-phan-xu-tong-quan-va-giai-quyet-tranh-chap.md) | Bàn Phân xử đọc ca từ `refunds` đang mở (`QUALITY_DISPUTE`, `DISPUTE_WON`), quyết định qua `RefundService.resolveDispute` với ba nút map về `approved`; Tổng quan chỉ in số tính được. Bước 4f (§6): ca là dòng `disputes`, bộ đánh giá 150k / 2 lần 12 tháng / cận date, ba quyết định thật + vận đơn thu hồi, thẩm định RTO, job tự hoàn 10 phút | `dispute` | Đã chốt | 2026-11-06 |
| [DR-0047](0047-schema-nghiep-vu-ban-nhan-su-san.md) | Pha 3 của `plan/10`: sáu migration `0038`–`0043` cho ba bàn; bảng mới chỉ ghi ở `admin`, gian hàng/khách chỉ đọc dòng của mình, FK ghép khoá vendor/buyer, `deny_non_admin_delete()` chặn DELETE ngoài `admin` | `contract` | Đã chốt | 2026-11-06 |
| [DR-0050](0050-tich-hop-ghn-sandbox-thay-mock-carrier.md) | Vận chuyển đi qua `LogisticsCarrierPort` với adapter GHN; `MockCarrierService` và simulator bị gỡ | `contract` | Đề xuất | 2026-11-06 |
| [DR-0051](0051-trang-chi-tiet-htx-admin-xem-tong-quan-chi-doc.md) | `/admin/vendors/:vendorId` là trang đầy đủ; tổng quan gian hàng đọc qua bốn endpoint admin chỉ đọc dùng lại service vendor | `admin-vendors` | Đã chốt | 2026-11-06 |
| [DR-0052](0052-giai-ngan-chi-qua-ky-chi-tra.md) | Tiền chỉ rời escrow qua kỳ chi trả; khách xác nhận và bộ quét 4 cổng chỉ đặt `ELIGIBLE` | `payments` | Đã chốt | 2026-11-06 |
| [DR-0053](0053-doi-tai-khoan-nhan-tien-qua-otp.md) | Gian hàng đổi tài khoản nhận tiền qua yêu cầu chờ OTP email (năm endpoint `/vendor/bank-account`, chỉ `OWNER` qua `manage Payout`); thụ hưởng chuyển từ hồ sơ đăng ký sang `vendor_payout_accounts` | `vendor-ops` + `contract` | Đã chốt | 2026-11-06 |
| [DR-0054](0054-man-quan-ly-chung-nhan-ocop-theo-figma-497-42506.md) | Màn `Quản lý chứng nhận OCOP` (`497:42506`) dựng theo bảng chứng nhận sao của sản phẩm, kèm cột gia hạn và nhắc hạn, thay dải hai ô của DR-0030 §5 | `vendor-ops` + `vendor-catalog` + `compliance` | Đã chốt | 2026-11-06 |
| [DR-0055](0055-chung-nhan-tu-ho-so-anh-va-chung-nhan-cho-duyet.md) | Duyệt hồ sơ HTX chuyển mỗi sản phẩm sơ bộ thành sản phẩm `DRAFT` + chứng nhận `VERIFIED`; gian hàng tự tải ảnh và tự khai chứng nhận, cả hai chờ sàn duyệt; Q63–Q69 còn mở | `contract` + `api-catalog` + `api-onboarding` + `api-compliance` + ba lane web | Đã chốt | 2026-11-06 |
| [DR-0058](0058-tu-host-postgres-redis-tren-lightsail-dung-bang-terraform.md) | Backend production chạy trên một máy Lightsail dựng bằng Terraform, tự host Postgres và Redis, RPO 24 giờ trong MVP, SSH qua Cloudflare Access | `infra` | Đã chốt | 2026-11-24 |
| [DR-0059](0059-giam-sat-bang-grafana-alloy-va-grafana-cloud.md) | Giám sát production bằng một agent Grafana Alloy đẩy metrics, logs, traces lên Grafana Cloud; RED từ span metrics, cảnh báo chính là SLO burn rate | `infra` | Đã chốt | 2026-11-24 |
| [DR-0061](0061-bucket-backup-chung-tai-khoan-cloudflare-voi-media-token-rieng.md) | Trong MVP, bucket backup `ocopify-db-backup` chung tài khoản Cloudflare với media, tạm dùng chung token media qua Doppler reference; token riêng là việc còn nợ; sửa yêu cầu tài khoản riêng đi kèm DR-0058 | `infra` | Đã chốt | 2026-11-28 |
| [DR-0062](0062-port-table-kit-va-row-actions-tu-device-service.md) | Chuẩn hoá Table UI và Row-item Actions từ `device-service` vào `shared/components/table` cho 18 phân hệ Admin & Vendor | `ui-foundation` | Đã chốt | 2026-12-04 |
| [DR-0063](0063-bo-bieu-do-enterprise-va-dashboard-analytics.md) | Bộ primitive biểu đồ Enterprise trong `shared/ui/chart` và nâng cấp toàn diện Dashboard Analytics cho Vendor & Platform Admin | `ui-foundation` + `vendor-insights` + `admin-insights` | Đã chốt | 2026-12-04 |
| [DR-0064](0064-port-device-frame-cho-simulator-buu-ta.md) | Simulator bưu tá chạy trong khung điện thoại `DeviceFrame` port từ `rts`; đối soát COD sang bàn kế toán, bỏ nút quét 4 cổng, dự chi tính theo điều kiện lập kỳ | `ui-foundation` + `finance` | Đã chốt | 2026-12-25 |
| [DR-0065](0065-header-storefront-thu-gon-theo-be-rong.md) | Header trang bán hàng thu menu vào nút bấm dưới 1280px và ẩn dần phần phụ | `ui-foundation` | Đã chốt | 2026-12-28 |
| [DR-0066](0066-hoa-hong-theo-nganh-can-tru-no-cuoc-va-ky-chi-tu-dong.md) | Hoa hồng 3–5% theo ngành hàng; nợ cước trừ vào kỳ chi trả, tối đa về 0; hệ thống tự lập kỳ ngày 1 và 15, kế toán duyệt | `finance` + `checkout` | Đã chốt | 2026-12-28 |
| [DR-0067](0067-hoan-tien-cod-cho-doi-soat-hang-van-chuyen.md) | Khiếu nại đơn COD chỉ được duyệt sau khi hãng vận chuyển đối soát xong; job tự duyệt chờ tới lúc đó | `finance` | Đã chốt | 2026-12-29 |
| [DR-0068](0068-buu-ta-gia-lap-chi-dong-vai-hang-van-chuyen.md) | Bưu tá giả lập chỉ đóng vai hãng vận chuyển; gian hàng tự xác nhận và bàn giao; không giao đơn chưa trả tiền hoặc đã hủy | `contract` | Đã chốt | 2026-12-29 |
| [DR-0069](0069-trang-thai-don-hang-realtime-bang-sse.md) | Trạng thái đơn hàng realtime bằng SSE; trigger Postgres phát tín hiệu, trình duyệt gọi lại REST | `contract` | Đã chốt | 2026-12-29 |
| [DR-0070](0070-luot-ban-va-diem-that-tren-the-san-pham.md) | Thẻ sản phẩm hiện lượt bán và điểm tính từ database; bản có dữ liệu mô phỏng phải hiện dải "Bản demo" | `contract` | Đã chốt | 2026-12-29 |
| [DR-0071](0071-seed-don-hang-demo-qua-so-cai.md) | Đơn hàng demo ghi tiền qua sổ cái thật, với ngày xảy ra trong quá khứ | `contract` | Đã chốt | 2026-12-29 |

> Thêm DR thì thêm một dòng vào bảng này trong cùng commit. Bảng lệch thư mục là lỗi review.
