---
id: DR-0046
title: Bàn Phân xử đọc tranh chấp từ `refunds` đang mở (`QUALITY_DISPUTE`, `DISPUTE_WON`), quyết định qua `RefundService.resolveDispute` với ba nút map về `approved`, và Tổng quan chỉ in số tính được từ dữ liệu hiện có
status: Đã chốt
date: 2026-11-06
lane: dispute
author: Fullstack / Opus 5.5
scope: apps/api/src/modules/disputes/**, apps/api/src/modules/payments/refunds/** (bước 4f), apps/web/src/features/disputes/**, locales/{vi,en}/disputes.json, apps/web/src/app/router.tsx (element của /disputes, /disputes/cases, /disputes/returns)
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

**6. Bước 4f (Pha 4, sau migration `0043`): ca tranh chấp là một dòng `disputes`.** Mục 1–5 ở trên là Pha 1/2a; mục này thay chúng ở những chỗ ghi rõ.

- **Mở hồ sơ.** `RefundService.requestRefund` với lý do `QUALITY_DISPUTE`/`DISPUTE_WON` và đích không phải voucher mở một dòng `disputes` trong cùng transaction với `refunds` (`payments/refunds/dispute-intake.ts`). `RequestRefundDto` thêm `disputeReasonCode` tuỳ chọn (mặc định `QUALITY_ISSUE`); `evidenceImages` dạng `https://` thành `dispute_evidence` (`kind = OTHER`, video theo đuôi file thì `UNBOXING_VIDEO`). Hoàn tiền mở trước 4f được job mở hồ sơ bù, không fast-track.
- **Bộ đánh giá** (Figma `400:20148`). `isSmallClaim = claimed ≤ 150.000đ` (Q51). Hạn mức Q52: đếm theo `buyer_id` các hồ sơ tạo trong 12 tháng lịch lùi từ lúc đọc, có `status = APPROVED_NO_RETURN` hoặc đang `PENDING` mà `is_fast_track` (ca sẽ được job hoàn). Hết hạn mức khi đã dùng ≥ 2. **Ngoại lệ cận date (sửa sau review 4f).** `reason_code` do khách tự chọn trong `RequestRefundDto.disputeReasonCode`, nên không được dùng để bỏ qua hạn mức: chọn `NEAR_EXPIRY` từng cho phép vượt Q52. Ngoại lệ phải suy từ dữ liệu phía máy chủ (hạn dùng của lô so với ngày giao), mà chưa bảng nào lưu hạn dùng của lô (`product_variants.shelf_life_days` không cho biết kiện hàng sản xuất ngày nào). Vì vậy `is_near_expiry_exception` luôn ghi `false`, và ca `NEAR_EXPIRY` **không bao giờ fast-track**: đi bàn cán bộ để kiểm nhãn hạn dùng (`TODO(Q52)`). `is_fast_track = nhỏ ∧ không trả hàng ∧ còn hạn mức ∧ reason_code ≠ NEAR_EXPIRY`; `auto_resolve_at = lúc nộp + 2 giờ`. **Chống đua hạn mức**: `openDisputeForRefund` lấy `pg_advisory_xact_lock(hashtext('dispute-fast-refund-quota'), hashtext(buyer_id))` trước khi đếm, trong cùng transaction với lệnh insert `disputes`; khoá nhả khi commit/rollback, nên hai yêu cầu đồng thời của một khách đếm và ghi lần lượt (integration `disputes.integration.spec.ts`, mục "Q52 quota lock"). Hồ sơ bù của job (`is_fast_track = false`) không tiêu hạn mức nên không cần khoá. Khung trên UI tính lại hạn mức khi đọc (trừ chính ca đó); `is_fast_track` là cái job dùng.
- **Ba quyết định** (`POST disputes/cases/:id/decision`, chỉ ca `PENDING` có hoàn tiền `PENDING`/`PROCESSING`, ngược lại 409): `APPROVE_CUSTOMER_DISPOSES` → `APPROVED_NO_RETURN`; `APPROVE_WITH_RETURN` → tạo vận đơn thu hồi rồi `RETRIEVING` (bỏ qua `APPROVED_WITH_RETURN` vì vận đơn có ngay trong cùng transaction); `REJECT` → `REJECTED`. Cán bộ chọn được cả hai nhánh duyệt bất kể lựa chọn trả hàng của khách (khách chọn gì chỉ hiện làm gợi ý), nên bỏ lỗi 409 "nút không khớp" của mục 3. `approved_amount_minor = claimed` (không duyệt một phần ở đợt này).
- **Một transaction** (`runAsAdmin`): khoá dòng `disputes` → tạo vận đơn thu hồi (nếu có) → `RefundService.resolveDisputeInTx(tx, …, { returnGoods })` (ghi sổ qua `FinancialLedgerService.recordCustomerRefundOut` như cũ) → cập nhật `disputes` → `audit_logs` `DISPUTE_DECIDED`, `resource_type = 'Dispute'`. Đóng `TODO(plan10-4f)` của mục 4. `returnGoods` đặt `sub_orders.status` (`RETURNED`/`COMPLETED`) và `refunds.is_return_required` theo quyết định của cán bộ.
- **Vận đơn thu hồi**: một dòng `shipments` mới, cùng ĐVVC, đảo địa chỉ gửi/nhận của vận đơn chiều đi đầu tiên, `READY_TO_PICK`, không COD, phí 0, mã `TH-<mã chiều đi>-<4 số>`. Đơn con không có vận đơn chiều đi → 409.
- **Endpoint cũ** `logistics/refunds/:id/resolve` từ chối (400) hoàn tiền có hồ sơ `disputes` đang `PENDING`, để hồ sơ, sổ cái và audit không lệch.
- **Job** `DisputesJob` (pattern `setInterval` của `OrderExpirationWorker`, mỗi 10 phút, lần đầu 30 giây sau khi khởi động, `unref`): (1) mở hồ sơ bù cho hoàn tiền tranh chấp chưa có hồ sơ; (2) mở `rto_assessments` cho lô `RETURNING`/`RETURNED` chưa thẩm định (trừ vận đơn thu hồi của tranh chấp) kèm `carrier_call_logs`; (3) hoàn tiền mọi ca fast-track tới hạn, mỗi ca một transaction, khoá `FOR UPDATE SKIP LOCKED`, đọc lại trạng thái sau khoá, ghi `decided_by_actor = SYSTEM_CRON`, `decided_by_user_id = NULL`, audit `actor_id = NULL`. Ca lỗi được log và job đi tiếp.
- **Thẩm định chuyển hoàn** (`GET disputes/returns`, `POST disputes/returns/:id/assessment`, `/disputes/returns`, Figma `395:17071`). Cước chiều đi = `shipments.shipping_fee_minor`; **cước chiều về lấy bằng cước chiều đi** vì không có biểu giá chiều về (`TODO(plan10-4f-return-fee)`). Nhật ký cuộc gọi (Q53) dựng từ `shipments.delivery_attempts` mà mock carrier ghi: mỗi lần giao thất bại một cuộc gọi, `source = MOCK_CARRIER`, thời lượng 0, kết quả suy từ chữ lý do. Phán quyết: `CUSTOMER_FAULT` → đơn trả trước còn ký quỹ (`HOLDING`/`FROZEN`) thì `customer_charge_minor = chiều đi + chiều về`, khoản sẽ trừ vào tiền hoàn RTO. **Không ghi sổ lúc phán quyết** (sửa sau review 4f): trước đây ghi ngay cặp Nợ `PLATFORM_ESCROW` / Có `PLATFORM_SHIPPING_CLEARING`, nhưng không có gì giảm khoản hoàn thực chi, nên sổ cái lệch tiền thật. Phương án nhỏ nhất đúng là hoãn bút toán tới lúc khoản hoàn bị trừ thực sự được chi: cặp bút toán đó phải nằm cùng transaction với lệnh chi `số hoàn − customer_charge_minor` (`TODO(plan10-4d)`, lane `finance`); không chọn sửa `RefundService` vì hôm nay chưa có luồng hoàn tiền RTO nào để trừ. Đơn COD, hoặc ký quỹ đã `RELEASED`/`REFUNDED`, không có khoản hoàn để trừ: `customer_charge_minor = 0` (CHECK `ck_rto_assessments_customer_fault` cần NOT NULL) và audit `RTO_ASSESSED` ghi `customerChargeCollectible = false`, `uncollectibleFeeMinor = cước`. Vì charge là 0, `isVendorLiableForRto` của lane `finance` giữ mặc định HTX chịu chiều về thay vì coi khách đã trả rồi lặng lẽ bỏ khoản đó; ai chịu phí không thu được là câu hỏi nghiệp vụ mở (`TODO(plan10-rto-uncollectible)`). `CARRIER_FAULT` → `carrier_compensation_minor` cùng khoản, cặp Nợ `CARRIER_RECEIVABLE` / Có `PLATFORM_SHIPPING_CLEARING`. Mọi bút toán qua `FinancialLedgerService.appendFinancialEntry`, khoá chống trùng `RTO_*:RTO:<id>`, cùng transaction với `audit_logs` `RTO_ASSESSED`. Không tạo `refunds`: khoản hoàn bị trừ cước thuộc lane `finance` bước 4d (`TODO(plan10-4d)`). `CLOSED` không có nút trên Figma, không dựng.
- **Tổng quan**: số "hôm qua" giờ đúng (đọc `decided_at`/`assessed_at`). Thêm `autoResolve { pending, nextAt }` (hàng "sẽ tự động hoàn tiền" nay in được) và `overdueRetrievals` (vận đơn thu hồi còn `READY_TO_PICK` quá 48 giờ sau phán quyết, hàng "bưu tá chậm thu hồi", nút "Kiểm tra" mở `/disputes/cases?status=RETRIEVING`).
- **Hình response đổi** (chỉ web của lane dùng): `DisputeCase.id` là id `disputes`; thêm `disputeCode`, `reasonCode`, `claimedAmountMinor`, `approvedAmountMinor`, `refund {…} | null`, `decidedAt`, `decidedByActor`, `decisionNote`, `assessment {…}`, `returnShipment`; `vendor`/`subOrder` không còn null; bỏ `amountMinor`, `reason`, `refundCode`, `processedAt`, `isSmallClaim` (vào `assessment`). `evidence[]` thêm `kind`, `source`. `GET disputes/cases` nhận `status` (mặc định `PENDING`).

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

## Điểm mở bước 4f, gắn TODO trong code

- `TODO(Q51)`: trần 150k, 2 giờ, chu kỳ 10 phút (`dispute-intake.ts`, `disputes.constants.ts`, `disputes.job.ts`).
- `TODO(Q52)`: 2 lần / 12 tháng trượt (`dispute-intake.ts`); ngoại lệ cận date chờ dữ liệu hạn dùng của lô, đến lúc đó ca `NEAR_EXPIRY` đi duyệt tay.
- `TODO(Q53)`: nhật ký cuộc gọi suy từ `delivery_attempts` của mock carrier (`disputes.mappers.ts`, `disputes.job.ts`, `rto-call-log-card.tsx`).
- `TODO(plan10-4f-return-direction)`: `shipments` không có cột chiều đi/về. Mock carrier coi vận đơn thu hồi như vận đơn giao: chuyển nó sang `DELIVERED` sẽ đặt đơn con về `DELIVERED`, sang `RETURNED` sẽ đặt `CANCELLED`. Cần cột hướng (lane `contract`) và nhánh trong `mock-carrier.service.ts` (lane logistics).
- `TODO(plan10-4f-return-fee)`: cước chiều về lấy bằng chiều đi.
- `TODO(plan10-4f-media-evidence)`: `dispute_evidence` trỏ `media_asset_id` chưa có URL đọc được ở bàn (chỉ hiện ảnh `external_url`).
- `TODO(plan10-4d)`: hoàn tiền RTO trừ `customer_charge_minor` do lane `finance` làm, và ghi cặp Nợ `PLATFORM_ESCROW` / Có `PLATFORM_SHIPPING_CLEARING` cho khoản trừ trong cùng transaction (bàn Phân xử không ghi nữa).
- `TODO(plan10-rto-uncollectible)`: `CUSTOMER_FAULT` trên đơn COD / ký quỹ đã đi lưu `customer_charge_minor = 0`; cần chốt ai chịu cước không thu được (`rto-assessments.service.ts`).
- Hoàn tiền "kèm thu hồi" vẫn chi ngay lúc duyệt (hành vi `resolveDispute` từ trước), chưa chờ hàng về kho.

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` (dòng lane `dispute`)
- [x] `plan/10-platform-staff-roles.md` §3.1 (dòng lane `dispute`)
- [x] `docs/ai/decisions/README.md`
- [x] Bước 4f: `docs/ai/LANES.md` (dòng lane `dispute`), `plan/10-platform-staff-roles.md` §3.1

## Sửa 2026-12-29: ca tranh chấp và bưu kiện chuyển hoàn có trang riêng

- `/disputes/cases` chỉ còn bảng danh sách. Minh chứng và phán quyết chuyển sang `/disputes/cases/:caseId`. Trước đó ca đầu tiên tự mở dưới bảng, cán bộ dễ phán quyết nhầm ca.
- Thêm `GET disputes/cases/:id`, cùng hình với một dòng của danh sách, để đường dẫn mở được ca ở mọi trạng thái và mọi trang.
- Sau phán quyết, cán bộ ở lại trang ca; ca chuyển sang chỉ đọc. Đường dẫn cũ `?case=<id>` chuyển hướng sang trang mới. "Về danh sách" giữ bộ lọc.
- `/disputes/returns` theo cùng cách: danh sách riêng, nhật ký cuộc gọi và phân xử cước ở `/disputes/returns/:parcelId`, đọc bằng `GET disputes/returns/:id`. `?parcel=<id>` cũng chuyển hướng.
- Hai phán quyết cước chuyển hoàn hỏi lại trước khi ghi, nêu vận đơn, khách và bên chịu cước, vì phán quyết chuyển tiền và không hoàn tác được.
