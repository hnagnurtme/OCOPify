---
id: DR-0045
title: Bàn Kế toán Sàn đọc bốn endpoint mới chỉ đọc dưới `finance/*`; số dư ký quỹ đếm từ `sub_orders`, dòng tiền và doanh thu dịch vụ đếm từ `financial_ledger_entries`; phần cần cột Pha 3 để EmptyState
status: Đã chốt
date: 2026-11-06
lane: finance
author: Lane finance / Opus 5.5
scope: apps/api/src/modules/admin-finance/**, apps/web/src/features/finance/**, locale vi/en finance.json, apps/web/src/app/router.tsx (năm element /finance, /finance/escrow, /finance/refunds, /finance/payouts, /finance/tax)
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
- _Dự chi giải ngân_ (`payoutForecast`): `vendor_net_earning_minor` của đơn con `payout_status = 'ELIGIBLE'` (DR-0064 thay định nghĩa này: mọi đơn con mà bước lập kỳ lấy được); `vendorCount` đếm gian hàng khác nhau ("Đối tác nhận").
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

## Bổ sung Pha 4 (2026-11-06): 4c, 4d, 4e và phong tỏa ký quỹ (Q50)

Đọc thêm Figma `287:14345` (dialog duyệt chi hàng loạt) và `292:15709` (dialog bồi hoàn bán phần). Các frame còn lại của §2.2 đã đọc ở Pha 1. Không sửa `schema/**`, `drizzle/**`, `FinancialLedgerService` hay `src/integrations/**`.

**5. Ghi của bàn kế toán.** Ba controller mới (`FinanceOperationsController`, `FinancePayoutsController`, `FinanceTaxController`), mỗi cái `@CheckPolicies(manage FinanceDesk)` ở mức class, test policy liệt kê đủ mọi handler. Mọi ghi chạy trong một `runAsAdmin` cùng một dòng `audit_logs` (`FINANCE_*`). Tiền chỉ đi qua `FinancialLedgerService` của `PaymentsModule`: `appendVendorEntry` cho công nợ, `recordSubOrderEscrowRelease` + `recordVendorPayout` cho chi trả, đúng như bộ giải ngân tự động.

- _Phong tỏa (Q50)_: `POST finance/escrow/:subOrderId/freeze|unfreeze` với `reason` (5–500 ký tự). `HOLDING → FROZEN` và ngược lại; lý do nằm trong `audit_logs.after_state`. Không cần cột mới: nguồn đóng băng đọc từ audit gần nhất của bàn (`holdSource = FINANCE | OTHER` trên mỗi dòng `GET finance/escrow`). Bàn chỉ mở được phong tỏa của chính mình, và chỉ khi đơn con không còn refund `PENDING/PROCESSING` hay dispute mở. Nghiệm thu sớm: không làm (Q50).
- _Phân bổ hoàn tiền (4d)_: `POST finance/refunds/:id/allocation { refundScope }`. Server tính: gốc pro-rata = `sub_orders.payable_minor`; sàn chịu `floor(amount × commission_rate_bps / 10000)`, gian hàng chịu phần còn lại. `PARTIAL` phải nhỏ hơn gốc. Không chuyển tiền: hoàn tiền vẫn là `resolve` của bàn phân xử (DR-0043). Khoá sửa khi refund `SUCCEEDED` và đã phân bổ.
- _Công nợ chuyển hoàn (4d)_: `GET finance/rto-charges` (vận đơn `RETURNED` + `rto_assessments` nếu có), `POST finance/rto-charges/:shipmentId/debt` ghi `SHIPPING_DEBT_RETURN` DEBIT vào sổ phụ gian hàng, khoá chống trùng `SHIPPING_DEBT_RETURN:SHIPMENT:<id>`. Số tiền: `return_fee_minor` đã thẩm định, không có thì `shipping_fee_minor` chiều đi. Gian hàng không chịu khi thẩm định `CARRIER_FAULT`, hoặc `CUSTOMER_FAULT` có `customer_charge_minor > 0`.
- _Chênh lệch vận chuyển (4d)_: `GET/POST finance/shipping-adjustments`, `POST …/:id/deduction|dispute|waiver`. Khai báo đọc từ `shipments`, client chỉ gửi số đo và phí thực tế. Khấu trừ chỉ khi chênh lệch dương, ghi `SHIPPING_DEBT_WEIGHT` DEBIT (khoá `SHIPPING_DEBT_WEIGHT:ADJUSTMENT:<id>`).

**6. Kỳ chi trả (4c).** `finance/payout-batches`: list, tạo, chi tiết, `lock`, `approval`, `cancellation`, `export`, `items/:itemId/statement(/export)`.

- Lập kỳ gom đơn con `DELIVERED` giao trong khoảng ngày (giờ Việt Nam, gồm hai đầu, tối đa 92 ngày), qua 72 giờ tạm giữ, `escrow_status = HOLDING`, `payout_status IN (HOLDING, ELIGIBLE)`, tiền đã về (trả trước có `paid_at`; COD đã thu và đối soát `SETTLED`), không còn refund mở, chưa nằm trong `payout_item_sub_orders`. Đây là bốn cổng của `EscrowSchedulerService` viết lại thành SQL. Đơn con được gom chuyển `payout_status = PROCESSING`, nên bộ giải ngân tự động (lọc `HOLDING`) không chi trùng. Huỷ kỳ trả về `HOLDING`.
- Một dòng một gian hàng; `gross = net + commission`, `deduction = 0`. Tài khoản thụ hưởng chụp từ hồ sơ `ACCEPTED` mới nhất (Q47). API chỉ trả số tài khoản đã che `••••1234`; số đầy đủ chỉ có trong tệp Excel để nhập cổng ngân hàng.
- Luồng: `DRAFT` → khoá số liệu → `PENDING_APPROVAL` → duyệt (đơn lẻ hoặc tối đa 100 dòng) → `APPROVED` khi có dòng đã chi, `PAID` khi không còn dòng `PENDING/ON_HOLD`. "Xác nhận & Chuyển tiền" của Figma là một bước: dòng được duyệt nhận mã lệnh chi `UNC-…` và chuyển `PAID` ngay, từng đơn con được giải phóng ký quỹ và ghi chi trả với mã đó làm tham chiếu ngân hàng. Tất cả hoặc không: một dòng thiếu tài khoản, hoặc có đơn con bị phong tỏa sau khi lập kỳ, làm cả yêu cầu bị từ chối (409). `HOLD` tạm giữ dòng kèm ghi chú.

**7. Thuế (4e).** `GET finance/tax-reports(?quarter)`, `…/summary`, `…/vendors/:vendorId`, `GET finance/tax-validation-issues`, `POST finance/tax-validations`, `POST finance/tax-validation-issues/:id/resolution`, `POST finance/tax-exports`.

- Doanh thu quý = `sub_order_value_minor` của đơn con `DELIVERED/COMPLETED` có `delivered_at` trong quý (giờ Việt Nam). Thuế khấu trừ chỉ cho hộ kinh doanh: 1% GTGT, 0,5% TNCN, làm tròn xuống (`TODO(plan10-finance-tax-rates)`).
- Bộ kiểm tra theo định dạng: tài khoản 6–20 chữ số, có mã ngân hàng, có chủ tài khoản; địa chỉ có tỉnh và số nhà. `detail` không lặp lại giá trị. Bàn chạy lại thì đóng luôn vấn đề đã hết, người gọi là người xử lý; job thì chỉ mở vấn đề mới.
- _MST và CCCD dùng chung hợp đồng (sửa sau review, rule 12 §D2)_: `tax-validation.rules.ts` không tự viết regex mà gọi `taxIdSchema` và `createVendorApplicationSchema.shape.legalRepCccd` của `@repo/shared-types`. Giá trị form đăng ký đã nhận thì không bao giờ là `*_INVALID_FORMAT` ở đây: MST 10 số hoặc 13 số, gạch nối tuỳ ý (`0101234567001` hợp lệ); CCCD/CMND 9–12 số (lỗi với hộ kinh doanh, cảnh báo với loại khác). Yêu cầu chặt hơn của tờ khai là một vấn đề riêng mức `WARNING`, không phải luật định dạng trái hợp đồng: giấy tờ hợp lệ nhưng không đủ 12 số mở `CCCD_NOT_CHIP_ID` ("CMND cũ, nên cập nhật CCCD"). Bỏ ngoại lệ "MST 12 số cho hộ kinh doanh" của bản đầu: hợp đồng onboarding không nhận MST 12 số, nên ngoại lệ này chỉ làm hai nơi lệch nhau. Nếu hộ kinh doanh cần khai số định danh cá nhân làm MST, sửa `taxIdSchema` ở `packages/shared-types` (lane sở hữu hợp đồng) và bộ kiểm tra theo luôn.
- _Audit của "Kiểm tra lại"_: `POST finance/tax-validations` ghi một dòng `audit_logs` `FINANCE_TAX_VALIDATION_RUN` (`resource_type = TaxValidationRun`, `resource_id` = quý, `vendor_id` rỗng) trong cùng transaction, `after_state` = kết quả trả về cộng `resolvedIssueIds` (các vấn đề bị tự đóng với người gọi là người xử lý). Job quét 6 giờ không ghi audit: nó chỉ mở vấn đề, không có người thực hiện, không đóng gì.
- Job `FinanceTaxValidationJob` chạy 6 giờ một lần cho quý hiện tại, theo mẫu `setInterval` của `OrderExpirationWorker` (thêm `unref()`).
- Nhật ký hiệu chỉnh = `audit_logs` `FINANCE_TAX_ISSUE_RESOLVED` của gian hàng.
- Xuất (Q54): chỉ `EXCEL`, tệp `.xlsx` trả base64 trong JSON. Dialog vẽ lựa chọn XML như Figma nhưng tắt (`TODO(tax-xml-format)`).

**8. Excel.** Repo không có thư viện bảng tính. `export/xlsx-writer.ts` viết `.xlsx` một sheet: ZIP lưu thẳng (không nén) với CRC-32 tự tính, chuỗi inline (không công thức, chặn CSV injection). Hợp đồng chỉ mô tả JSON (plan/09 §3.7), nên tệp đi dưới dạng `{ fileName, mimeType, contentBase64, rowCount }` và web lưu bằng object URL.

**9. Route.** Không thêm route: `/finance/payouts` có hai tab (kỳ chi trả, chênh lệch vận chuyển, theo plan/10 §5.1), chi tiết kỳ mở tại chỗ bằng `?batch=<id>`; `/finance/tax` có hai tab (bảng kê, kiểm tra dữ liệu). `router.tsx` chỉ đổi element của hai route stub. Không cần nav entry mới.

### Phương án đã loại (Pha 4)

| Phương án                                                                        | Vì sao loại                                                                                                                                                               |
| :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cột lý do phong tỏa trên `sub_orders`                                            | Cấm sửa `schema/**`; audit đã giữ lý do, người, lúc, và phân biệt được phong tỏa của bàn với đóng băng do tranh chấp                                                      |
| Duyệt rồi mới "Xác nhận đã chi" ở bước riêng                                     | Figma `287:14345` chỉ có một nút "Xác nhận & Chuyển tiền"; không có cổng ngân hàng thật để chờ                                                                            |
| Trừ công nợ vận chuyển vào `deduction_amount_minor` của dòng chi                 | `recordVendorPayout` ghi đủ `vendor_net_earning_minor`; trừ ở dòng chi mà sổ cái không có bút toán bù thì hai số lệch nhau. Cần method mới trong `FinancialLedgerService` |
| Lưu tệp thuế vào object storage và ghi `tax_exports`                             | `StorageProvider` không có thao tác ghi phía server; gọi PUT ký sẵn từ service phạm luật `no-restricted-globals` (`fetch` phải qua `src/integrations/`), lane khác sở hữu |
| Ghi `tax_exports` với `storage_key` giả                                          | `COMPLETED` cần `storage_key` thật; một khoá không trỏ tới tệp nào là dữ liệu sai                                                                                         |
| Thư viện `exceljs`/`xlsx`                                                        | Thêm dependency cho một sheet; writer 200 dòng đủ và có test                                                                                                              |
| Route con `/finance/payouts/:id`, `/finance/shipping`, `/finance/tax/validation` | Luật hội tụ A7: `router.tsx` chỉ đổi element route của lane                                                                                                               |

### Lệch Figma (Pha 4)

| Figma                                                                                   | Dùng thay                                                                                                | Vì sao                                              |
| :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- | :-------------------------------------------------- |
| `287:14345` "Ngân hàng chỉ định: Vietinbank (TK: 11223344)" (tài khoản chi của sàn)     | Bỏ dòng này ở dialog hàng loạt; dialog đơn lẻ hiện tài khoản thụ hưởng đã che                            | Hệ thống chưa có tài khoản chi của sàn              |
| `287:14345` "Hệ thống sẽ tự động gửi email Ủy nhiệm chi (PDF)…"                         | Ghi chú: mỗi dòng có mã lệnh chi; email UNC chưa gửi tự động. `TODO(plan10-finance-payment-order-email)` | Chưa có bộ dựng PDF                                 |
| `292:15709` "Xác nhận Bồi hoàn Bán phần", "hoàn trả tiền về phương thức thanh toán gốc" | "Xác nhận Bồi hoàn" chỉ ghi phân loại và phân bổ; nút "Xác nhận phân bổ"                                 | Duyệt và chi hoàn tiền là của bàn phân xử (DR-0043) |
| `504:51690` "Export PDF/Excel"                                                          | Chỉ Excel (kỳ và sao kê). `TODO(plan10-finance-statement-pdf)`                                           | Chưa có bộ dựng PDF                                 |
| Phí dịch vụ 5% / 6% trong nhãn                                                          | Tỷ lệ thật của từng đơn con trong sao kê và dialog phân bổ (Q56)                                         | Q56                                                 |
| `504:51006` chọn kiện bằng danh sách                                                    | Ô nhập mã kiện (shipment ID). `TODO(plan10-finance-shipment-picker)`                                     | Không có endpoint tra cứu vận đơn cho bàn kế toán   |

### Điểm mở, gắn TODO trong code

- `TODO(tax-xml-format)` (Q54), `TODO(plan10-finance-tax-rates)`, `TODO(plan10-finance-tax-rules)` (chỉ kiểm định dạng).
- `TODO(plan10-finance-tax-export-storage)`: chưa ghi `tax_exports`; cần `StorageProvider.putObject` (lane sở hữu `src/integrations/**`). Xuất thuế ghi `audit_logs` `FINANCE_TAX_EXPORTED`.
- Cấn trừ công nợ vào dòng chi: đã làm ở DR-0066.
- `TODO(plan10-finance-rto-liability)`: ai chịu cước chiều về.
- `TODO(plan10-finance-payment-order-email)`, `TODO(plan10-finance-statement-pdf)`, `TODO(plan10-finance-shipment-picker)`.
- Q51–Q53 không áp ở lane này (thuộc lane `dispute`, bước 4f).
- Integration test `admin-finance-writes.integration.spec.ts` viết, chưa chạy (DB dùng chung); pha merge chạy cùng `admin-finance.integration.spec.ts`.

## Sửa 2026-12-29: số tiền đầy đủ, biểu đồ có trục và hover, bồi hoàn hai tab

- Số tiền viết đủ chữ số (`3.100.000 ₫`), không rút gọn `Tr`/`N`, ở mọi thẻ số liệu và biểu đồ của web. Thay cho dòng "tiền rút gọn theo `Intl`" ở bảng Lệch Figma. Kế toán cần đối chiếu từng đồng, và "N" dễ đọc nhầm.
- "Biến động dòng tiền Ký quỹ" dùng `ComboTimeSeriesChart` cột đôi thay `SeriesChart`: có trục tiền, rê chuột vào một ngày thấy cả hai số.
- `/finance/refunds` có hai tab: hồ sơ bồi hoàn (mặc định) và "Hạch toán Đơn Chuyển Hoàn" (`?tab=rto`). Trước đó hai bảng xếp chồng, bảng dưới nằm khuất.

## Docs đã cập nhật kèm

- [x] `docs/ai/decisions/README.md` (một dòng)
- [x] `docs/ai/LANES.md` (dòng lane `finance`)
- [x] `plan/10-platform-staff-roles.md` §3.1 (dòng lane `finance`)
- [x] Pha 4: `docs/ai/LANES.md` dòng `finance`, `plan/10` §3.1 dòng 4c/4d/4e
