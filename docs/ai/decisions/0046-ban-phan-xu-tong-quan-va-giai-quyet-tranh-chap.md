---
id: DR-0046
title: Bàn Phân xử đọc tranh chấp từ `refunds` đang mở (`QUALITY_DISPUTE`, `DISPUTE_WON`), quyết định qua `RefundService.resolveDispute` với ba nút map về `approved`, và Tổng quan chỉ in số tính được từ dữ liệu hiện có
status: Đã chốt
date: 2026-11-06
lane: dispute
author: Fullstack / Opus 5.5
scope: apps/api/src/modules/disputes/**, apps/web/src/features/disputes/**, locales/{vi,en}/disputes.json, apps/web/src/app/router.tsx (element của /disputes, /disputes/cases)
---

## Bối cảnh

Lane `dispute` làm bước 1c và 2a của `plan/10` §3: màn "Giải quyết tranh chấp" (`395:16902`) và "Tổng quan" (`314:19044`) của Cán bộ Phân xử. Chưa có bảng `disputes`, `dispute_evidence`, `rto_assessments` (Pha 3f), nên mọi số phải tính từ `refunds`, `sub_orders`, `shipments` đang có. Đã đọc node bằng MCP `figma` ngày 2026-11-06. Sidebar `181:1397` và nhãn bàn đã có từ Pha 0, lane không dựng lại.

## Quyết định

**1. Một "ca tranh chấp" là một dòng `refunds`** có `reason IN ('QUALITY_DISPUTE','DISPUTE_WON')` và `status IN ('PENDING','PROCESSING')`.

- Prompt lane ghi "đang PENDING", nhưng `RefundService.requestRefund` tạo ca chuyển khoản ở `PROCESSING` (`refund.service.ts`, `initialStatus`), ca voucher thì `SUCCEEDED` ngay. Chỉ lọc `PENDING` sẽ ra danh sách rỗng. `resolveDispute` cũng nhận cả hai trạng thái này. Vì vậy "đang mở" là `PENDING` hoặc `PROCESSING`.

**2. Endpoint mới** (controller `DisputesController`, `@CheckPolicies((a) => a.can('manage', 'DisputeDesk'))` ở mức class; mọi đọc qua `runAsAdmin('dispute-desk:<việc>:<userId>', …)`):

| Endpoint                           | Hình response                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET disputes/summary`             | `{ data: { currencyCode, asOf, dayStartedAt, smallClaimThresholdMinor, openCases: { current, yesterday }, frozenEscrow: { amountMinor, subOrderCount }, pendingRto: { current, yesterday }, smallClaimsOpen } }`                                                                                                                                                                                                                                                                                              |
| `GET disputes/cases?q&page&limit`  | `{ data: DisputeCase[], meta: { page, limit, total, totalPages } }`. `DisputeCase = { id, refundCode, reason, status, amountMinor, currencyCode, isReturnRequired, refundDestinationType, customerNote, createdAt, processedAt, isSmallClaim, subOrder: { id, code, status, escrowStatus } \| null, orderCode, customer: { id, fullName }, vendor: { id, name } \| null, evidence: { url, type }[] }`. `q` tìm theo mã đơn con (ILIKE, ký tự `%`/`_` là chữ thường). Sắp cũ nhất trước: ca gần hạn nhất ở đầu |
| `POST disputes/cases/:id/decision` | Body `{ decision: 'APPROVE_CUSTOMER_DISPOSES' \| 'APPROVE_WITH_RETURN' \| 'REJECT', notes? }`. `REJECT` bắt buộc `notes` (≥ 5 ký tự). Trả `{ data: DisputeCase }` đã cập nhật (status mới, không còn trong danh sách mở)                                                                                                                                                                                                                                                                                      |

- `yesterday` của `openCases` = số ca đang mở tại mốc đầu ngày hôm nay giờ `Asia/Ho_Chi_Minh` (tạo trước mốc đó và chưa đóng trước mốc đó, đóng suy từ `processed_at`/`updated_at`). Gần đúng vì không có lịch sử trạng thái; ghi `TODO(plan10-3f)`.
- `pendingRto.current` = số `shipments` ở `RETURNING` hoặc `RETURNED`. Chưa có `rto_assessments`, nên mọi lô hàng hoàn đều coi là "chờ thẩm định". `yesterday` = cùng tập, chỉ tính lô có `updated_at` trước mốc đầu ngày. `TODO(plan10-3f)`.
- `frozenEscrow` = tổng `sub_orders.payable_minor` và số đơn con có `escrow_status = 'FROZEN'`.
- `smallClaimsOpen` = số ca mở có `amount_minor ≤ 150_000` (Q51). Không có câu "tự hoàn sau 2 giờ" vì job chưa có (Pha 4f).

**3. Ba nút quyết định map về `ResolveDisputeDto { approved, notes }` có sẵn.**

| Nút Figma                             | `decision`                  | Gọi                                          | Điều kiện                        |
| :------------------------------------ | :-------------------------- | :------------------------------------------- | :------------------------------- |
| "Duyệt Hoàn tiền & Khách tự Hủy hàng" | `APPROVE_CUSTOMER_DISPOSES` | `resolveDispute({ approved: true })`         | ca có `isReturnRequired = false` |
| "Duyệt & Thu hồi hàng"                | `APPROVE_WITH_RETURN`       | `resolveDispute({ approved: true })`         | ca có `isReturnRequired = true`  |
| "Từ chối Khiếu nại"                   | `REJECT`                    | `resolveDispute({ approved: false, notes })` | lý do bắt buộc                   |

- Hai nút duyệt chỉ khác nhau ở `isReturnRequired` đã lưu lúc khách gửi yêu cầu. Nút không khớp bị **tắt** trên UI kèm một dòng giải thích; API trả 409 `RESOURCE_CONFLICT` nếu vẫn gửi. Không tạo vận đơn thu hồi (Pha 4f).
- Ca không mở hoặc không thuộc hai lý do tranh chấp: 409. Không tìm thấy: 404.

**4. Audit.** `RefundService.resolveDispute` không ghi `audit_logs`. Lane không sửa `RefundService` (bước 4f). `DisputesService` ghi một dòng `audit_logs` (`action = 'DISPUTE_DECIDED'`, `resource_type = 'Refund'`, before/after gồm status, quyết định, ghi chú) **sau** khi `resolveDispute` commit, trong một `runAsAdmin` riêng. Hai bước không cùng transaction: nếu ghi audit lỗi thì quyết định vẫn đứng mà không có dòng audit, và lỗi được log ở mức `error`. `TODO(plan10-4f)`: chuyển vào cùng transaction khi `RefundService` nhận `tx` từ ngoài. Ghi ở `LANES.md` cột "Chặn bởi".

**5. Minh chứng.** `evidenceImages` trong `RequestRefundDto` không được lưu. Panel "Minh chứng" lấy ảnh/video từ `support_ticket_messages.media` của các ticket có `support_tickets.order_ref` bằng đúng mã đơn con (hoặc mã đơn tổng) và cùng khách. Không khớp được thì `evidence = []` và UI hiện `EmptyState`. Hai ô "Ảnh Nhãn vận đơn" / "Ảnh Cận cảnh Lỗi" cần phân loại ảnh (`dispute_evidence`, Pha 3f): không dựng, `TODO(plan10-3f)`. "Ghi chú của Khách" = `refunds.notes` (mô tả khách gửi).

## Vì sao

1. Không migration, không sửa `schema/**` (Pha 3 thuộc lane `contract`): mọi định nghĩa trên đọc được từ cột đang có.
2. Ba nút Figma là ba quyết định nghiệp vụ của Pha 4f. Hôm nay dữ liệu chỉ phân biệt được "duyệt" và "từ chối"; nhánh có/không thu hồi đã chốt từ lúc khách chọn. Cho phép bấm nút không khớp sẽ in ra hành vi mà hệ thống không làm.
3. `DisputeDesk` là subject chỉ nhân sự bàn Phân xử và quản trị tổng giữ (DR-0043 Vì sao 1). Endpoint cũ `logistics/refunds/:id/resolve` giữ nguyên cho simulator.

## Phương án đã loại và vì sao

| Phương án                                                                 | Vì sao loại                                                                                                                |
| :------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------- |
| Chỉ lọc `status = 'PENDING'` như prompt lane                              | `requestRefund` không tạo ca `PENDING`; danh sách luôn rỗng                                                                |
| Gọi thẳng `logistics/refunds/:id/resolve` từ web                          | Endpoint đó trả `Refund` thô, không kiểm lý do tranh chấp, không ghi audit, không khớp nút với `isReturnRequired`          |
| Sửa `RefundService` để ghi audit trong cùng transaction                   | Ngoài quyền lane ở đợt này (bước 4f)                                                                                       |
| In "Sẽ tự động hoàn tiền cho khách sau 2 giờ nữa" như Figma               | Job tự hoàn chưa có (Q51, Pha 4f); câu đó sẽ sai                                                                           |
| Hiện khung "hạn mức 2 lần/năm" bằng cách đếm `refunds` 12 tháng của khách | Q52 chốt hạn mức tính cho "hoàn tiền nhanh không cần trả hàng", mà hôm nay không có cờ phân biệt loại hoàn đó. `TODO(Q52)` |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/modules/disputes/**` (module rỗng đã đăng ký), `packages/api-contract/{openapi.json,src/generated.ts}` (sinh lại), `apps/web/src/features/disputes/**` (mới), `locales/{vi,en}/disputes.json`, `apps/web/src/app/router.tsx` (chỉ element của hai route lane và hai `lazy` tương ứng).
- Blast radius: `DisputesModule` import `PaymentsModule` để lấy `RefundService` qua export của module; không đụng caller nào khác của `RefundService`.
- Có đổi hợp đồng API / schema không: **có, chỉ thêm** ba endpoint mới. Phạm vi đã được duyệt qua `plan/10` §2.3 (prompt lane, Phần A7: "hình response do lane chọn và ghi trong DR của lane"). Không đổi schema DB.

## Lệch Figma (nếu có)

Bản đồ nhãn: lấy nguyên chữ Figma cho tiêu đề, nhãn thẻ, nhãn cột, nút. Breadcrumb "Cán bộ Phân xử / …" và nhãn sidebar do shell chung in (Pha 0).

| Figma                                                                              | Dùng thay                                                                                      | Vì sao                                                                      |
| :--------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------- |
| Nút "Tháng này" ở header (`395:16891`) cả hai màn                                  | Bỏ                                                                                             | Số trên Tổng quan là "hiện tại", không theo kỳ; danh sách ca là hàng đợi mở |
| Thẻ "Ký quỹ đang Đóng băng" ghi "Thuộc **142** đơn hàng tranh chấp" = số khiếu nại | Số đơn con `FROZEN` thật                                                                       | Hai số khác nhau: đơn voucher hoàn ngay không bị đóng băng                  |
| Chip "+12 ca so với hôm qua" (`397:18928`)                                         | Chênh lệch `current − yesterday` theo §2, gần đúng                                             | Không có lịch sử trạng thái; `TODO(plan10-3f)`                              |
| Hàng "5 ca chờ duyệt hoàn tiền <150k" + "Sẽ tự động hoàn tiền … sau 2 giờ"         | Chỉ in dòng đếm "≤ 150.000đ", không in câu tự hoàn                                             | Job chưa có (Q51). Figma ghi "<150k", Q51 chốt "≤150k": dùng ≤              |
| Hàng "3 ca bưu tá chậm đi thu hồi hàng / Quá 48h" + nút "Kiểm tra"                 | Ẩn                                                                                             | Cần `carrier_call_logs` / mốc hẹn thu hồi (Pha 3f). `TODO(plan10-3f)`       |
| Thẻ "Đơn RTO chờ thẩm định" có chip "-5 ca"                                        | Có chip, tính theo §2                                                                          | Gần đúng như trên                                                           |
| Tiêu đề bảng "Danh sách Ticket Khiếu nại"                                          | Giữ chữ; nguồn là `refunds`, không phải `support_tickets`                                      | Nhãn Figma, nguồn theo plan/10 §2.3                                         |
| Cột "Lý do Khiếu nại" in câu tự do ("Hàng bị dập nát")                             | Nhãn của `reason` ("Khiếu nại chất lượng", "Thắng tranh chấp")                                 | Mô tả tự do nằm ở "Ghi chú của Khách"                                       |
| Badge "Chờ Phân xử" mọi dòng                                                       | Mọi dòng đều đang mở nên cùng một badge                                                        | Danh sách chỉ có ca mở                                                      |
| Nút lọc cạnh ô tìm (`397:19327`)                                                   | Nút tải lại của `TableToolbar`                                                                 | Chưa có tiêu chí lọc nào khác ngoài mã đơn con                              |
| Minh chứng hai ô có phân loại "1. Ảnh Nhãn vận đơn", "2. Ảnh Cận cảnh Lỗi"         | Lưới ảnh không phân loại, hoặc `EmptyState`                                                    | Không có cột phân loại (Pha 3f)                                             |
| Khung "Đánh giá hệ thống" (`400:20148`) ghi "uy tín cao… 1/2 lượt hoàn tiền"       | Chỉ khung ngưỡng 150k: "Đơn hàng giá trị nhỏ (≤ 150.000đ)" khi đúng, khung trung tính khi vượt | Hạn mức 2 lần/năm và cận date cần dữ liệu Pha 3f, `TODO(Q52)`               |
| Ô "Lý do từ chối (Nếu có)" luôn tuỳ chọn                                           | Bắt buộc khi bấm "Từ chối Khiếu nại"                                                           | Prompt lane: "Từ chối cần lý do"                                            |
| Màu nút xanh `#009966`, cam `#FF6900`, đỏ `#FB2C36`; badge `#FFE2E2`               | `Button` variant `primary` / `outline` / `destructive`; `Badge` tone `danger`                  | Rule 12 §B: quy về primitive và token, không hex                            |
| Bố cục tuyệt đối 1280px (thẻ 300×144, bảng 1001px, hai cột 531/451)                | Lưới `StatTile` 3 cột, bảng full width, chi tiết hai cột từ `lg`                               | Layout responsive của `PageShell`                                           |
| Tên layer "Dashboard - Finance" cho cả hai màn                                     | —                                                                                              | Chỉ là tên layer (plan/10 §5 mục 5)                                         |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` (dòng lane `dispute`)
- [x] `plan/10-platform-staff-roles.md` §3.1 (dòng lane `dispute`)
- [x] `docs/ai/decisions/README.md`
