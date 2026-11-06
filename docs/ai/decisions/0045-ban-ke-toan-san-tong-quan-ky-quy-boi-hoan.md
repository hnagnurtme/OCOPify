---
id: DR-0045
title: Bàn Kế toán Sàn đọc bốn endpoint mới chỉ đọc dưới `finance/*`; số dư ký quỹ đếm từ `sub_orders`, dòng tiền và doanh thu dịch vụ đếm từ `financial_ledger_entries`; phần cần cột Pha 3 để EmptyState
status: Đã chốt
date: 2026-11-06
lane: finance
author: Lane finance / Opus 5.5
scope: apps/api/src/modules/admin-finance/**, apps/web/src/features/finance/**, locale vi/en finance.json, apps/web/src/app/router.tsx (ba element /finance, /finance/escrow, /finance/refunds)
---

## Bối cảnh

Lane `finance` làm bước 1b và 2a của `plan/10-platform-staff-roles.md` §3: trang Tổng quan `/finance` (Figma `282:9562`), Quản lý Ký quỹ `/finance/escrow` (`287:10604`), Xử lý bồi hoàn `/finance/refunds` (`287:11328`). Ba màn đọc dữ liệu của nhiều gian hàng, mà endpoint sẵn có (`logistics/refunds`, `admin/dashboard/*`) hỏi `manage all`, nên nhân sự bàn `FINANCE` nhận 403. Lane mở endpoint riêng trong module `admin-finance` (đã đăng ký rỗng ở Pha 0).

Đã đọc node Figma bằng MCP `figma` ngày 2026-11-06: cả ba frame trên, đủ text, cột bảng, màu badge. Hai dialog của bồi hoàn (`292:15709`, `292:15735`) không đọc vì thuộc Pha 4d.

## Quyết định

**1. Quyền.** Một controller `FinanceDeskController`, `@Controller('finance')`, `@CheckPolicies((a) => a.can('manage', 'FinanceDesk'))` ở mức class. Quản trị tổng qua nhờ `manage all`. Mọi truy vấn chạy trong `txManager.runAsAdmin('finance:<việc>', …)`. Không endpoint nào ghi.

**2. Bốn endpoint và hình response** (bọc `{ data }` hoặc `{ data, meta }` bởi interceptor chung):

| Endpoint                  | Query                                                | `data`                                                                                                                                                                                                                                                                                                                                                                         |
| :------------------------ | :--------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET finance/summary`     | `from`, `to` (ISO, tuỳ chọn; mặc định 30 ngày)       | `currencyCode`, `period`, `previousPeriod`, `current`/`previous` = `{ transactionVolumeMinor, serviceRevenueMinor }`, `escrow` = `{ heldMinor, heldCount, frozenMinor, frozenCount }`, `payoutForecast` = `{ amountMinor, subOrderCount, vendorCount }`, `queue` = `{ openRefundCount, vendorsMissingTaxIdCount }`, `recentActivity[]` (5 bút toán `PLATFORM_ESCROW` mới nhất) |
| `GET finance/escrow-flow` | `days` (1–31, mặc định 7)                            | `currencyCode`, `timeZone`, `days`, `points[]` dày đủ ngày = `{ day: 'YYYY-MM-DD', inflowMinor, releasedMinor }`                                                                                                                                                                                                                                                               |
| `GET finance/escrow`      | `q`, `escrowStatus`, `payoutStatus`, `page`, `limit` | mỗi dòng một đơn con: `subOrderId`, `subOrderCode`, `orderCode`, `vendor {id,name}`, `payableMinor`, `status`, `escrowStatus`, `payoutStatus`, `deliveredAt`, `escrowReleaseAt`; `meta` phân trang                                                                                                                                                                             |
| `GET finance/refunds`     | `q`, `reason`, `status`, `page`, `limit`             | mỗi dòng một refund: `id`, `refundCode`, `orderCode`, `subOrderCode`, `vendor`, `amountMinor`, `reason`, `status`, `isReturnRequired`, `destinationType`, `notes`, `createdAt`, `processedAt`; `meta` phân trang                                                                                                                                                               |

**3. Định nghĩa số.** Tiền là số nguyên đồng (`*Minor`), không float qua hợp đồng.

- _Tổng giá trị giao dịch_ (`transactionVolumeMinor`): tổng bút toán `CREDIT` vào `PLATFORM_ESCROW` trong kỳ (`PAYMENT_IN_ESCROW` của đơn trả trước, `COD_ESCROW_ALLOCATED` của COD đã đối soát). Đây là tiền thực vào quỹ, không phải GMV đặt hàng của `admin/dashboard` (Q40).
- _Doanh thu dịch vụ_ (`serviceRevenueMinor`): `CREDIT − DEBIT` của `PLATFORM_REVENUE` trong kỳ. Tỷ lệ phí không ghi cứng (Q56); bút toán đã mang `commission_*` thật của từng đơn con.
- _Số dư ký quỹ_ (`escrow.heldMinor`): tổng `sub_orders.payable_minor` có `escrow_status IN ('HOLDING','FROZEN')`, trừ `PENDING_PAYMENT` và `CANCELLED`, và tiền đã thật sự về sàn: đơn trả trước có `orders.paid_at`, đơn COD đã giao (`delivered_at` có giá trị). `frozen*` là phần `FROZEN` trong đó. Đọc từ `sub_orders` chứ không từ `balance_after_minor` của sổ cái, vì sổ cái không có bút toán cho trạng thái đóng băng.
- _Dự chi giải ngân_ (`payoutForecast`): `vendor_net_earning_minor` của đơn con `payout_status = 'ELIGIBLE'`; `vendorCount` đếm gian hàng khác nhau ("Đối tác nhận").
- _Biến động dòng tiền_ (`escrow-flow`): theo ngày `Asia/Ho_Chi_Minh` của `occurred_at`. `inflowMinor` = `CREDIT` vào `PLATFORM_ESCROW`; `releasedMinor` = `DEBIT` `ESCROW_RELEASE_TO_VENDOR` khỏi `PLATFORM_ESCROW`. Hoàn tiền (`REFUND_OUT`) không tính là "giải ngân".
- _Danh sách ký quỹ_: mọi đơn con đã rời `PENDING_PAYMENT`, trừ đơn huỷ mà ký quỹ vẫn `HOLDING` (đơn huỷ trước khi có tiền). Sắp theo `created_at` giảm dần.

**4. Kỳ.** Trang Tổng quan có một `Select` kỳ (Tháng này / Tháng trước / 30 ngày) ở `PageHeader`, giữ trong URL `?period=`, giống `admin-dashboard`. "So với kỳ trước" là kỳ cùng độ dài liền trước, tính ở server.

## Vì sao

- `logistics/refunds` và `admin/dashboard/*` hỏi `manage all` (DR-0043 mục 5): nhân sự bàn `FINANCE` không gọi được. Đổi policy của chúng là sửa file của lane khác; một module riêng hỏi `FinanceDesk` thì không.
- Subject `FinanceDesk` không vendor nào giữ, nên kiểm mức type là an toàn (DR-0043 mục Vì sao 1). Dùng `Payout` sẽ mở cho mọi OWNER.
- Sổ cái là nguồn duy nhất của dòng tiền đã xảy ra; `sub_orders` là nguồn duy nhất của trạng thái hiện tại (đóng băng, đủ điều kiện). Mỗi số lấy từ nguồn mà nó mô tả.

## Phương án đã loại và vì sao

| Phương án                                                           | Vì sao loại                                                                                                    |
| :------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------- |
| Gọi lại `GET logistics/refunds` cho trang bồi hoàn (plan bước 1b)   | Endpoint hỏi `manage all`, không phân trang; đổi policy là sửa `modules/logistics/**`, lane khác sở hữu        |
| Số dư ký quỹ = `balance_after_minor` mới nhất của `PLATFORM_ESCROW` | Không tách được phần đóng băng và số chứng từ; số dư âm/dương lệch nếu có bút toán seed thủ công               |
| Gộp `escrow-flow` vào `summary`                                     | Plan §2.2 đặt hai endpoint; biểu đồ luôn 7 ngày còn KPI theo kỳ chọn, gộp lại thì đổi kỳ sẽ tải lại cả biểu đồ |
| Feed "hoạt động" gồm cả sự kiện đóng băng                           | Không có bút toán hay bảng sự kiện cho `FROZEN`; dựng từ `updated_at` của `sub_orders` sẽ đoán sai lý do       |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/modules/admin-finance/**` (controller, service, repository, DTO, response, openapi, test), `packages/api-contract/{openapi.json,src/generated.ts}` (sinh lại), `apps/web/src/features/finance/**` (mới), `apps/web/src/lib/i18n/locales/{vi,en}/finance.json`, `apps/web/src/app/router.tsx` (chỉ element của ba route `/finance`, `/finance/escrow`, `/finance/refunds` cùng import lazy).
- Blast radius: module mới, không symbol dùng chung nào đổi. Đọc (không sửa) bảng `sub_orders`, `orders`, `vendors`, `refunds`, `financial_ledger_entries`.
- Có đổi hợp đồng API / schema không: **có, chỉ thêm** bốn endpoint đọc. Người dùng đã duyệt phạm vi endpoint qua `plan/10` §2.2 (Phần A7 của prompt đợt bảy: "hình response do lane chọn và ghi trong DR của lane"). Không migration, không sửa `schema/**`.

## Lệch Figma (nếu có)

| Figma                                                                                    | Dùng thay                                                                                                                                         | Vì sao                                                                                                 |
| :--------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------- |
| Header `287:12741` có breadcrumb "Kế toán sàn / Tổng quan" và nút "Tháng này"            | Không breadcrumb (shell in `h1` từ nav, DR-0041); kỳ là `Select` trong `PageHeader`, chỉ ở trang Tổng quan                                        | Header chung đã có; hai trang danh sách không lọc theo kỳ nên không có nút kỳ                          |
| KPI "Tổng giá trị giao dịch" `1.245M`, chip `+12.5%`                                     | `StatTile`, tiền rút gọn theo `Intl` (`1,2 tỷ ₫`), chip so với kỳ trước; ẩn chip khi kỳ trước bằng 0                                              | Một định dạng tiền cho cả app; "M" không phải ký hiệu tiếng Việt                                       |
| KPI "Số dư Ký quỹ" chip "1,240 chứng từ tạm giữ"                                         | Chip trung tính số đơn con đang giữ; gợi ý thêm phần đang đóng băng                                                                               | Đóng băng là thông tin kế toán cần nhất trong số dư                                                    |
| Biểu đồ đường "Biến động dòng tiền Ký quỹ" trục 0–10000                                  | `SeriesChart` cột đôi (DR-0042), tone `info` cho "Tiền vào Ký quỹ" (Figma xanh `#2563EB`), `primary` cho "Tiền Mở khóa/Giải ngân" (Figma xanh lá) | Primitive biểu đồ duy nhất của dự án; giữ đúng hai chuỗi và màu                                        |
| Feed "Hoạt động Ký quỹ gần nhất" có dòng "Đóng băng …" và "Hoàn tiền về ví ZaloPay"      | Feed năm bút toán `PLATFORM_ESCROW` mới nhất: tiền vào, giải ngân, hoàn tiền, COD nhập quỹ; không có dòng đóng băng                               | Không có nguồn sự kiện đóng băng (bảng loại phương án)                                                 |
| "12 Hồ sơ Bồi hoàn sắp vi phạm SLA" / "Thời hạn SLA 48h sắp kết thúc."                   | "N hồ sơ bồi hoàn đang chờ xử lý" (refund `PENDING`/`PROCESSING`), không câu SLA. `TODO(plan10-finance-refund-sla)`                               | Không tài liệu nào định nghĩa SLA 48h cho refund; không tự đặt ngưỡng nghiệp vụ                        |
| "5 Đối tác thiếu Hồ sơ Thuế" + "Kiểm tra ngay"                                           | Gian hàng `is_active` chưa có `tax_id`; nút dẫn `/finance/tax` (đang là stub, Pha 4e)                                                             | Đúng cái đếm được hôm nay; kiểm tra CCCD/TK ngân hàng cần bảng `tax_validation_issues` (3e)            |
| Bảng ký quỹ: "Mã chứng từ" `#ORD-8892`, "Mã Đối tác" `HTX-MOCCHAU`                       | Mã đơn con (`sub_order_code`) kèm mã đơn cha dòng phụ; tên gian hàng                                                                              | Gian hàng không có mã đối tác; tên là định danh người kế toán đọc được                                 |
| Cột "Thời hạn Tạm giữ" là đồng hồ đếm `48:12:05`, "Đang tranh chấp", "Nghiệm thu sớm"    | Ngày giờ `escrow_release_at` kèm "còn N giờ/ngày" hoặc "đã đến hạn"; `FROZEN` ghi "Đang đóng băng"; không có "Nghiệm thu sớm"                     | Đồng hồ chạy từng giây không thêm thông tin; nghiệm thu sớm bị loại ở đợt này (Q50)                    |
| Badge "Phong tỏa tài khoản" (nền đỏ đặc)                                                 | `StatusChip` tone `danger` "Đóng băng" cho `FROZEN`                                                                                               | Hành động phong tỏa chưa có (Q50 cần cột + audit, Pha 3); `FROZEN` hôm nay do tranh chấp đặt           |
| Ô tìm "Tra cứu mã chứng từ, đối tác..." + nút lọc biểu tượng                             | `TableToolbar` (ô tìm + `Select` trạng thái dòng tiền + nút tải lại)                                                                              | Primitive bảng dùng chung (rule 11 §D8)                                                                |
| Bồi hoàn: cột "Phân loại" (Bồi hoàn bán phần/toàn phần) và "Chi tiết phân bổ (Pro-rata)" | Cột "Phân loại" hiện lý do hoàn (`reason`); bỏ cột phân bổ. `TODO(plan10-3d)`                                                                     | Chưa có `refund_scope` và cột phân bổ (Pha 3d)                                                         |
| Bồi hoàn: cột "Tác vụ" nút "Chấp thuận"                                                  | Cột "Trạng thái" (`status`), không nút                                                                                                            | Duyệt hoàn tiền là `refunds/:id/resolve`, thuộc `DisputeDesk` (DR-0043); bàn kế toán chỉ đọc ở bước 1b |
| Card "Hạch toán Đơn Chuyển Hoàn" (bảng RTO, nút "Ghi nhận công nợ")                      | Card giữ tiêu đề và mô tả, thân là `EmptyState` "Cần dữ liệu chuyển hoàn"; `TODO(plan10-3d)`                                                      | Cần `GET finance/rto-charges` và cột Pha 3d                                                            |
| Màu nền mục sidebar đang chọn `#EAF7F0`                                                  | Token nền mục đang chọn của sidebar dùng chung                                                                                                    | DR-0043 Lệch #4                                                                                        |

## Docs đã cập nhật kèm

- [x] `docs/ai/decisions/README.md` (một dòng)
- [x] `docs/ai/LANES.md` (dòng lane `finance`)
- [x] `plan/10-platform-staff-roles.md` §3.1 (dòng lane `finance`)
