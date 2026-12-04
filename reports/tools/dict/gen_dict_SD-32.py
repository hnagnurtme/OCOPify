#!/usr/bin/env python3
"""Sinh reports/docs/SD-32.md (từ điển dữ liệu nhóm SD-32).

Phần cơ học (kiểu, NULL, mặc định, PK/FK/UQ/CHECK, chỉ mục, RLS, trigger) đọc
trực tiếp từ reports/schema/schema-catalog.json. Phần "ý nghĩa" lấy từ các
bảng tra cứu bên dưới (đã đối chiếu với mã nguồn apps/api). Script dừng với lỗi
nếu thiếu ý nghĩa cho một cột, CHECK hoặc chỉ mục để không bỏ sót.

Chạy:  python3 reports/tools/dict/gen_dict_SD-32.py
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]  # .../reports
CODE = "SD-32"
catalog = {t["name"]: t for t in json.load(open(ROOT / "schema/schema-catalog.json"))}
group = next(g for g in json.load(open(ROOT / "tools/groups.json"))["groups"] if g["code"] == CODE)
TABLES = group["tables"]
UNK = "chưa rõ trong mã nguồn"

GROUP_SET = set(TABLES)

# ---------------------------------------------------------------- tên + mô tả bảng
TBL = {}
COL = {}
CK = {}
IX = {}
FKN = {}
RLS = {}

TBL["orders"] = dict(
    vn="Đơn hàng cha",
    purpose="Một lần bấm \"Đặt hàng\" của khách tạo đúng một bản ghi `orders`. Bảng giữ tổng tiền của cả giỏ (có thể gồm nhiều Hợp tác xã), phương thức thanh toán đã chọn, hạn thanh toán 15 phút và ảnh chụp địa chỉ giao. Tiền và trạng thái xử lý của từng Hợp tác xã nằm ở `sub_orders`; `orders.status` chỉ là trạng thái tổng hợp.",
    module="`apps/api/src/modules/checkout/` (`checkout.service.ts` tạo đơn; `payment-webhook.service.ts` chuyển sang PAID; `order-expiration.worker.ts` tự huỷ khi quá hạn); schema `apps/api/src/core/database/schema/orders.ts`.",
    life="Tạo trong `CheckoutService.placeOrder` cùng transaction với `sub_orders`, `order_items`, `stock_reservations`, `payments`. Cập nhật status/paid_at/cancelled_at/completed_at khi có webhook thanh toán, khi khách hoặc Hợp tác xã huỷ, khi hãng vận chuyển báo trạng thái, khi worker hết hạn quét. Không có luồng xoá: khoá ngoại từ các bảng con dùng CASCADE nhưng không có chức năng nào xoá đơn. Không append-only (được UPDATE).",
)
TBL["sub_orders"] = dict(
    vn="Đơn hàng con (theo Hợp tác xã)",
    purpose="Mỗi `orders` được tách thành một `sub_orders` cho mỗi Hợp tác xã (HTX) có hàng trong đơn. Đây là đơn vị xử lý của HTX và là nơi chốt toàn bộ số tiền: giá trị hàng, giảm giá HTX, phần giảm giá sàn được phân bổ, phí vận chuyển, số khách phải trả, hoa hồng sàn và thu nhập ròng của HTX. Bảng cũng mang hai máy trạng thái phụ là ký quỹ (`escrow_status`) và chi trả (`payout_status`).",
    module="`apps/api/src/modules/checkout/checkout.service.ts` (tạo), `modules/vendor-orders/` (HTX xác nhận, đóng gói, bàn giao, huỷ), `modules/logistics/` (hãng vận chuyển báo trạng thái), `modules/payments/escrow/escrow-scheduler.service.ts` và `modules/admin-finance/finance-payouts.*` (payout_status, escrow_status); schema `sub-orders.ts`.",
    life="Tạo khi đặt hàng, số tiền cố định từ lúc tạo (không tính lại). Các cột trạng thái và mốc thời gian được UPDATE suốt vòng đời. Bị xoá chỉ khi đơn cha bị xoá (CASCADE) nhưng thực tế không có luồng xoá. Không append-only.",
)
TBL["order_items"] = dict(
    vn="Dòng hàng của đơn",
    purpose="Mỗi biến thể sản phẩm khách mua trong một đơn con là một dòng. Bảng chụp lại (snapshot) tên, mã SKU, đơn vị, ảnh, số sao và số chứng nhận OCOP, cân nặng và giá tại thời điểm đặt, để đơn cũ không bị đổi khi HTX sửa sản phẩm về sau.",
    module="`apps/api/src/modules/checkout/checkout.service.ts` (insert); đọc bởi `vendor-orders`, `checkout` (chi tiết đơn); schema `order-items.ts`.",
    life="Chỉ INSERT một lần khi đặt hàng, sau đó không có đoạn mã nào cập nhật. Bị xoá cùng đơn con/đơn cha (CASCADE).",
)
TBL["order_state_history"] = dict(
    vn="Lịch sử chuyển trạng thái đơn",
    purpose="Nhật ký chuyển trạng thái của đơn cha, đơn con, thanh toán hoặc ký quỹ: từ trạng thái nào sang trạng thái nào, ai làm (khách, HTX, admin, webhook, cron), lý do và dấu vết IP/trình duyệt. Dùng để dựng dòng thời gian đơn hàng và truy vết khi có tranh chấp.",
    module="Ghi từ `apps/api/src/modules/checkout/` (đặt hàng, webhook, huỷ), `modules/vendor-orders/`, `modules/logistics/services/shipment-returns.service.ts`, `modules/payments/refunds/`; schema `order-state-history.ts`.",
    life="Chỉ INSERT (append-only theo quy ước ứng dụng, không có trigger hay REVOKE chặn UPDATE/DELETE ở mức DB). Bị xoá cùng đơn (CASCADE). Theo `docs/feature/order-lifecycle.md` §14, cập nhật trạng thái vận đơn của hãng vận chuyển hiện không ghi vào bảng này.",
)
TBL["stock_reservations"] = dict(
    vn="Giữ chỗ tồn kho",
    purpose="Khi đặt hàng, hệ thống trừ tồn kho ngay và ghi một dòng giữ chỗ cho mỗi dòng hàng. Dòng ở ACTIVE trong lúc chờ thanh toán, chuyển CONSUMED khi tiền về (hàng được coi là bán), hoặc RELEASED khi đơn bị huỷ/hết hạn và kho được cộng lại.",
    module="`apps/api/src/modules/checkout/checkout.service.ts` (tạo, RELEASED khi khách huỷ), `checkout/payment-webhook.service.ts` (CONSUMED), `checkout/order-expiration.worker.ts` (RELEASED khi hết 15 phút), `modules/logistics/services/mock-carrier.service.ts` và `shipment-returns.service.ts` (RELEASED khi HTX duyệt huỷ hoặc nhận lại hàng hoàn); schema `stock-reservations.ts`.",
    life="Tạo cùng đơn hàng, cập nhật status/consumed_at/released_at/release_reason một lần rồi giữ nguyên. Không xoá riêng; bị xoá cùng đơn (CASCADE). Đơn COD không bao giờ bị worker hết hạn quét nên giữ chỗ ACTIVE đến khi huỷ.",
)
TBL["payments"] = dict(
    vn="Giao dịch thanh toán",
    purpose="Mỗi lượt tạo mã QR/đường dẫn thanh toán với cổng (PayOS, VNPay, ZaloPay, MoMo) là một bản ghi `payments`. Bảng lưu số tiền, mã số gửi cổng, QR/link, thông tin chuyển khoản, phản hồi gốc của cổng và thông tin tài khoản đối ứng khách đã chuyển. Đơn COD không có bản ghi `payments`.",
    module="`apps/api/src/modules/checkout/` (`checkout.service.ts` tạo và đổi phương thức, `payment-webhook.service.ts` cập nhật theo IPN), `modules/payments/providers/*` (adapter cổng); schema `payments.ts`.",
    life="Tạo trạng thái PENDING cùng đơn hàng (chỉ thanh toán trước); sau khi gọi cổng thì UPDATE providerTxnId, qr_payload, qr_image_url, redirect_url, bank_transfer_snapshot, raw_init_response. Webhook chuyển sang SUCCEEDED/FAILED, worker hết hạn chuyển EXPIRED, đổi phương thức chuyển CANCELLED và tạo bản ghi mới. Bị xoá cùng đơn cha (CASCADE).",
)
TBL["refunds"] = dict(
    vn="Hoàn tiền",
    purpose="Mỗi lần hoàn tiền cho khách là một bản ghi: số tiền, lý do, đích nhận (về cổng gốc, tài khoản ngân hàng hoặc voucher sàn), trạng thái xử lý và với hoàn một phần là cách chia trách nhiệm giữa HTX và sàn. Lưu ý theo tài liệu `order-lifecycle.md` §14, trạng thái SUCCEEDED hiện chỉ là bút toán sổ cái, chưa có lệnh hoàn tiền thật qua cổng hay ngân hàng.",
    module="`apps/api/src/modules/payments/refunds/` (`refund.service.ts`, `cancel-refund.ts`, `rto-refund.ts`, `dispute-intake.ts`, `refund-share.ts`), `modules/checkout/checkout.service.ts` (hoàn khi khách huỷ), `modules/disputes/`; schema `refunds.ts`.",
    life="Tạo khi huỷ đơn đã trả tiền, yêu cầu trả hàng/hoàn tiền, IPN muộn hết hàng, hàng hoàn (RTO) hoặc khiếu nại. Cập nhật status/processed_at khi phán quyết hoặc khi hàng thu hồi về. Mỗi đơn con một yêu cầu. Khoá ngoại dùng RESTRICT nên không thể xoá đơn/thanh toán đã có hoàn tiền.",
)
TBL["webhook_events"] = dict(
    vn="Sự kiện webhook từ cổng thanh toán",
    purpose="Nhật ký bất biến mọi IPN (thông báo thanh toán) cổng gửi về, kèm chữ ký, mã băm payload và nội dung gốc. Cặp (source, external_event_id) là khoá chống xử lý trùng: cùng một sự kiện gửi lại sẽ không ghi sổ hai lần.",
    module="`apps/api/src/modules/checkout/payment-webhook.service.ts` (`processVerifiedPaymentEvent`), điều khiển bởi `payment-webhook.controller.ts`; schema `webhook-events.ts`.",
    life="INSERT với status RECEIVED sau khi chữ ký đã được xác minh, sau đó UPDATE sang PROCESSED hoặc FAILED (kèm error_message). Không xoá (đơn/thanh toán bị xoá thì chỉ đặt order_id/payment_id về NULL). Không có cơ chế chặn UPDATE ở mức DB.",
)
TBL["financial_ledger_entries"] = dict(
    vn="Sổ cái tài chính của sàn (hash chain)",
    purpose="Sổ cái kế toán kép của nền tảng. Mỗi biến động tiền là một bút toán đơn (một dòng cho một tài khoản/bucket, chiều CREDIT hoặc DEBIT); một nghiệp vụ như hoàn tiền thường sinh hai dòng đối ứng (DEBIT PLATFORM_ESCROW, CREDIT CUSTOMER_REFUND). Mỗi dòng mang số dư trước/sau của bucket và băm SHA-256 nối với dòng liền trước để phát hiện sửa dữ liệu.",
    module="`apps/api/src/modules/payments/ledger/financial-ledger.service.ts` (`FinancialLedgerService.appendFinancialEntry` và các hàm `record*`); gọi từ `checkout/payment-webhook.service.ts`, `payments/refunds/`, `logistics/services/carrier-reconciliation.service.ts`, `admin-finance/finance-payouts.service.ts`; schema `financial-ledger-entries.ts`.",
    life="Chỉ INSERT, không có mã nào UPDATE/DELETE: bút toán sai được sửa bằng bút toán đảo. Tuy nhiên tính bất biến này do ứng dụng giữ; catalog cho thấy bảng không có trigger chặn sửa và `99-grants.sql` vẫn cấp UPDATE, DELETE cho role ứng dụng (chỉ băm `entry_hash` giúp phát hiện sửa sau đó). Mỗi lần ghi lấy advisory lock toàn cục `pg_advisory_xact_lock(2026101701)` để chuỗi băm không bị đua.",
)
TBL["vendor_ledger_entries"] = dict(
    vn="Sổ phụ của Hợp tác xã",
    purpose="Sổ phụ theo từng HTX, cho biết sàn còn nợ HTX bao nhiêu: bán hàng (CREDIT), trừ hoa hồng, trừ hoàn tiền một phần, trừ nợ cước vận chuyển và chi trả (DEBIT). Số dư của HTX là `balance_after_minor` của dòng có sequence_no lớn nhất của HTX đó. Khác sổ cái sàn, bảng này không có chuỗi băm.",
    module="`apps/api/src/modules/payments/ledger/financial-ledger.service.ts` (`appendVendorEntry`, `recordSubOrderEscrowRelease`, `recordVendorPayout`), `modules/admin-finance/finance-payouts.service.ts` (REFUND), `finance-operations.service.ts` (SHIPPING_DEBT_*); đọc bởi `modules/vendor-finance/`; schema `vendor-ledger-entries.ts`.",
    life="Chỉ INSERT theo quy ước ứng dụng. Doanh thu của HTX chỉ được ghi vào sổ phụ lúc đơn con được chi trả (không ghi lúc khách thanh toán). Không có trigger hay REVOKE chặn sửa ở mức DB.",
)
TBL["carrier_reconciliations"] = dict(
    vn="Bảng kê đối soát COD với hãng vận chuyển",
    purpose="Mỗi bản ghi là một kỳ đối soát tiền COD (thu hộ) với một hãng vận chuyển: gom các vận đơn đã giao và đã thu tiền, tính số tiền hãng phải chuyển cho sàn sau khi trừ cước, rồi ghi số tiền thực nhận và chênh lệch khi tất toán. Chỉ sau khi bảng kê SETTLED thì tiền COD mới vào ký quỹ và đơn con COD mới đủ điều kiện chi trả.",
    module="`apps/api/src/modules/logistics/services/carrier-reconciliation.service.ts` (`generateCarrierReconciliationBatch`, `settleCarrierReconciliation`); schema `carrier-reconciliations.ts`. Bảng `shipments` (nhóm khác) có cột `reconciliation_id` trỏ tới bảng này.",
    life="Tạo với status MATCHED ngay khi lập bảng kê (cột mặc định là DRAFT nhưng mã luôn ghi MATCHED). Khi tất toán, UPDATE sang SETTLED kèm số tiền thực nhận, chênh lệch, mã chuyển khoản, thời điểm. Không xoá.",
)
TBL["shipping_adjustments"] = dict(
    vn="Chênh lệch cước vận chuyển",
    purpose="Hãng vận chuyển đôi khi tính cước theo cân nặng/kích thước thực tế khác với khai báo. Mỗi vận đơn có tối đa một bản ghi chênh lệch: cước khai báo, cước thực tế và phần chênh (có thể âm). Bộ phận tài chính quyết định khấu trừ vào HTX, khiếu nại với hãng hoặc miễn.",
    module="`apps/api/src/modules/admin-finance/finance-operations.service.ts` và `finance-operations.repository.ts` (`createShippingAdjustment`, `deductAdjustment`, mở khiếu nại, miễn); đọc bởi `modules/vendor-finance/`; schema `shipping-adjustments.ts`.",
    life="Admin tạo (status PENDING), sau đó chuyển DEDUCTED (kèm ghi nợ SHIPPING_DEBT_WEIGHT vào sổ phụ HTX), DISPUTED (bắt buộc ghi chú) hoặc WAIVED. Trigger BEFORE DELETE chặn mọi chế độ khác admin xoá. Trigger BEFORE UPDATE tự cập nhật `updated_at`.",
)
TBL["payout_batches"] = dict(
    vn="Kỳ chi trả",
    purpose="Một kỳ chi trả của bộ phận tài chính: chọn khoảng ngày giao hàng, hệ thống gom mọi đơn con đủ điều kiện thành các dòng chi trả cho từng HTX. Kỳ đi qua các bước nháp, khoá số liệu, duyệt và chi. Số liệu không đổi sau khi khoá.",
    module="`apps/api/src/modules/admin-finance/finance-payouts.service.ts`, `finance-payouts.repository.ts`, `finance-payouts.controller.ts`; schema `payout-batches.ts` (file chứa cả 3 bảng payout).",
    life="Tạo DRAFT khi \"Lập kỳ\"; khoá số liệu chuyển PENDING_APPROVAL (ghi locked_at/locked_by); khi có dòng được chi chuyển APPROVED (ghi approved_at/approved_by) rồi PAID khi hết dòng chờ (ghi paid_at); \"Huỷ kỳ\" chuyển CANCELLED nếu chưa dòng nào được chi. Chỉ admin truy cập (RLS). Trigger tự cập nhật `updated_at`.",
)
TBL["payout_items"] = dict(
    vn="Dòng chi trả theo Hợp tác xã",
    purpose="Một dòng của kỳ chi trả cho đúng một HTX: tổng gộp, hoa hồng, khấu trừ, số thực chuyển, và bản sao tài khoản thụ hưởng tại thời điểm lập kỳ. Dòng chưa có đủ ngân hàng, số tài khoản, chủ tài khoản thì không được duyệt chi.",
    module="`apps/api/src/modules/admin-finance/finance-payouts.service.ts` (`groupIntoItems`, `decide`, `payItem`) và `finance-payouts.repository.ts`; schema `payout-batches.ts`.",
    life="Tạo cùng kỳ khi \"Lập kỳ\", trạng thái PENDING. Admin duyệt chi: dòng chuyển thẳng PAID (ghi approved_at/by, paid_at, payment_order_code); hoặc tạm giữ ON_HOLD. Các giá trị APPROVED và FAILED có trong CHECK nhưng không có đoạn mã nào ghi. Khi huỷ kỳ, các dòng bị xoá (trigger cho phép admin xoá).",
)
TBL["payout_item_sub_orders"] = dict(
    vn="Chi tiết dòng chi trả theo đơn con",
    purpose="Bảng chi tiết (bảng kê): dòng chi trả của HTX gồm những đơn con nào và mỗi đơn con đóng góp bao nhiêu tiền thực nhận. Một đơn con chỉ được chi trả đúng một lần trong toàn hệ thống.",
    module="`apps/api/src/modules/admin-finance/finance-payouts.repository.ts` (`insertItems`, `lockLineSubOrders`, `deleteBatchLines`); schema `payout-batches.ts`.",
    life="INSERT cùng dòng chi trả khi lập kỳ; DELETE khi huỷ kỳ (để đơn con quay lại vùng chờ), việc xoá chỉ được phép ở chế độ admin nhờ trigger. Không UPDATE.",
)
TBL["banks"] = dict(
    vn="Danh mục ngân hàng nhận tiền",
    purpose="Danh mục tham chiếu các ngân hàng mà HTX có thể chọn làm tài khoản nhận chi trả. Là bảng dữ liệu thay vì hằng số giao diện để đổi tên, sáp nhập hoặc tắt ngân hàng không phải triển khai lại web (xem DR-0003).",
    module="Đọc bởi `apps/api/src/modules/catalog/catalog.repository.ts`, `modules/vendors/vendor-bank-account.repository.ts`, `modules/vendor-applications/vendor-application-review.service.ts`; seed bằng migration (DR-0056); schema `banks.ts`.",
    life="Nạp bằng seed/migration, upsert theo `code`. Quản trị bật/tắt bằng `is_active` (role ứng dụng bị REVOKE DELETE trong `99-grants.sql` nên bảng không xoá được từ runtime). Trigger tự cập nhật `updated_at`.",
)
TBL["tax_exports"] = dict(
    vn="Lần kết xuất báo cáo thuế",
    purpose="Dự kiến ghi lại mỗi lần kế toán kết xuất báo cáo thuế theo quý (định dạng Excel) phục vụ nghĩa vụ báo cáo thương mại điện tử theo Nghị định 91/2022/NĐ-CP, kèm vị trí file trong kho lưu trữ đối tượng. Lưu ý: ở mã nguồn hiện tại chưa có đoạn mã nào ghi vào bảng này.",
    module="`apps/api/src/modules/admin-finance/finance-tax.service.ts` (`createExport`); schema `tax-exports.ts`.",
    life="Hiện không có bản ghi nào được ghi: `createExport` trả file Excel trực tiếp và ghi nhật ký vào `audit_logs` (hành động FINANCE_TAX_EXPORTED), còn chú thích `TODO(plan10-finance-tax-export-storage)` nói chờ bộ lưu trữ phía máy chủ rồi mới ghi `tax_exports`. Thiết kế dự kiến: INSERT trạng thái PENDING, cập nhật COMPLETED/FAILED.",
)
TBL["tax_validation_issues"] = dict(
    vn="Vấn đề dữ liệu thuế của gian hàng",
    purpose="Kết quả kiểm tra dữ liệu thuế của từng HTX theo quý (mã số thuế, CCCD người đại diện, tài khoản ngân hàng, địa chỉ). Mỗi bản ghi là một lỗi hoặc cảnh báo cụ thể, giúp kế toán sửa trước khi kết xuất báo cáo thuế.",
    module="`apps/api/src/modules/admin-finance/finance-tax.service.ts`, `finance-tax.repository.ts`, `tax-validation.rules.ts` (quy tắc kiểm tra), `finance-tax-validation.job.ts` (job quét định kỳ); schema `tax-exports.ts`.",
    life="Job hoặc admin chạy kiểm tra: INSERT các vấn đề mới (ON CONFLICT DO NOTHING nhờ chỉ mục duy nhất một lỗi OPEN); khi chạy lại do admin và dữ liệu đã hợp lệ thì tự đóng RESOLVED; admin có thể đóng RESOLVED hoặc IGNORED (bắt buộc ghi chú). Không xoá. Trigger tự cập nhật `updated_at`.",
)

# ---------------------------------------------------------------- ý nghĩa cột
M = "đồng VND, số nguyên (đơn vị nhỏ nhất của VND là 1 đồng, không có phần thập phân)"

COL["orders"] = {
    "id": "Khoá chính nội bộ của đơn cha, sinh ngẫu nhiên.",
    "order_code": "Mã đơn hiển thị cho khách, dạng `OCOP-YYYYMMDD-nnnnnn` (ngày đặt + 6 chữ số ngẫu nhiên). Duy nhất toàn hệ thống. Mã đơn con và mã hoàn tiền được dựng từ mã này.",
    "numeric_order_code": "Mã số nguyên 9 chữ số duy nhất (3 chữ số ngẫu nhiên + 6 chữ số cuối của mili-giây), sinh để thoả giới hạn `orderCode` số của PayOS.",
    "buyer_id": "Người mua (`users.id`). Bắt buộc. Dùng làm khoá RLS: khách chỉ thấy đơn của mình.",
    "cart_id": "Giỏ hàng nguồn của đơn (`carts.id`). Có thể NULL: đặt về NULL khi giỏ bị xoá (ON DELETE SET NULL) vì giỏ được dọn sau khi đặt.",
    "idempotency_key": "Khoá chống đặt trùng do client gửi kèm lệnh đặt hàng. Cùng (buyer_id, khoá) thì trả lại đơn cũ thay vì tạo đơn mới.",
    "status": "Trạng thái tổng hợp của đơn cha. Giá trị cho phép xem mục CHECK. Khởi tạo: COD thì PROCESSING, thanh toán trước thì PENDING_PAYMENT.",
    "selected_payment_method": "Phương thức khách chọn lúc đặt: VIETQR, VNPAY, MOMO, ZALOPAY hoặc COD. COD là giá trị duy nhất không có bản ghi `payments`.",
    "merchandise_subtotal_minor": f"Tổng tiền hàng của mọi đơn con trước mọi giảm giá và chưa gồm vận chuyển (= tổng `sub_orders.raw_subtotal_minor`). Đơn vị: {M}. Không âm.",
    "shipping_total_minor": f"Tổng phí vận chuyển ước tính của các đơn con, trước giảm giá vận chuyển. Đơn vị: {M}.",
    "vendor_discount_total_minor": f"Tổng giảm giá do voucher của HTX. Đơn vị: {M}.",
    "platform_discount_total_minor": f"Giảm giá do voucher sàn loại giảm đơn hàng (ORDER_DISCOUNT) áp cho cả đơn. Đơn vị: {M}.",
    "shipping_discount_total_minor": f"Giảm giá do voucher sàn loại giảm phí vận chuyển (SHIPPING_DISCOUNT). Đơn vị: {M}.",
    "total_discount_minor": f"Tổng mọi giảm giá = vendor_discount_total + platform_discount_total + shipping_discount_total. Đơn vị: {M}. Không âm.",
    "grand_total_minor": f"Số tiền khách phải trả cho cả đơn = max(0, merchandise_subtotal + shipping_total − total_discount). Đơn vị: {M}. Bằng `payments.amount_minor` của đơn thanh toán trước và là số tiền hoàn khi khách huỷ đơn đã trả.",
    "currency": "Mã tiền tệ, luôn là `VND` (CHECK ép bằng VND).",
    "applied_platform_voucher_id": "Voucher sàn đã áp (`platform_vouchers.id`), có thể NULL. ON DELETE SET NULL: xoá voucher không làm mất đơn.",
    "applied_platform_voucher_code_snapshot": "Chụp mã voucher sàn tại lúc đặt để hiển thị khi voucher đã bị đổi hoặc xoá.",
    "delivery_address_snapshot": "jsonb: bản chụp địa chỉ giao (addressId, recipientName, recipientPhone, addressLine, wardCode, wardName, districtName, provinceCode, provinceName, fullAddressText). Kiểu TypeScript `OrderDeliveryAddressSnapshot`. Không đổi khi khách sửa sổ địa chỉ.",
    "buyer_note": "Ghi chú của khách cho đơn, tuỳ chọn.",
    "expires_at": "Hạn thanh toán = thời điểm đặt + 15 phút. Worker `order-expiration.worker.ts` huỷ đơn PENDING_PAYMENT quá hạn. Đơn COD cũng có giá trị này nhưng không bị quét.",
    "paid_at": "Thời điểm nhận đủ tiền (do webhook ghi). NULL nếu chưa trả hoặc là COD.",
    "cancelled_at": "Thời điểm đơn bị huỷ. Bị đặt lại NULL khi đơn được hồi sinh do IPN muộn.",
    "cancel_reason": "Lý do huỷ dạng văn bản tự do. Bị đặt lại NULL khi hồi sinh.",
    "completed_at": "Thời điểm đơn cha hoàn tất: ghi khi khách xác nhận đã nhận hàng và mọi đơn con đều COMPLETED (`checkout.service.ts`, xác nhận nhận hàng).",
    "created_at": "Thời điểm tạo bản ghi.",
    "updated_at": "Thời điểm cập nhật gần nhất, do ứng dụng gán (bảng này không có trigger updated_at).",
}

COL["sub_orders"] = {
    "id": "Khoá chính của đơn con.",
    "sub_order_code": "Mã đơn con = `{order_code}-P{package_index}`, ví dụ `OCOP-20261106-441911-P1`. Duy nhất.",
    "order_id": "Đơn cha (`orders.id`). Bắt buộc, ON DELETE CASCADE.",
    "vendor_id": "Hợp tác xã bán (`vendors.id`). Bắt buộc, RESTRICT. Là khoá RLS cho chế độ vendor.",
    "buyer_id": "Người mua (`users.id`), sao chép từ đơn cha để RLS lọc không cần join.",
    "package_index": "Số thứ tự kiện (gói) trong đơn, bắt đầu từ 1 theo thứ tự nhóm HTX khi đặt hàng.",
    "status": "Trạng thái xử lý của đơn con (10 giá trị, xem CHECK). Mặc định PENDING_PAYMENT; COD khởi tạo ở AWAITING_CONFIRMATION.",
    "escrow_status": "Trạng thái ký quỹ: HOLDING (tiền đang ở quỹ sàn), FROZEN (đang khiếu nại), RELEASED (đã chi cho HTX), REFUNDED (đã hoàn khách).",
    "raw_subtotal_minor": f"Tiền hàng của đơn con trước giảm giá, = tổng `order_items.line_total_minor` các dòng khả dụng đã chọn. Đơn vị: {M}.",
    "vendor_voucher_id": "Voucher của HTX đã áp (`vendor_vouchers.id`), có thể NULL; ON DELETE SET NULL.",
    "vendor_voucher_code_snapshot": "Chụp mã voucher HTX tại lúc đặt.",
    "vendor_discount_minor": f"Giảm giá do voucher HTX: giảm cố định hoặc phần trăm (làm tròn xuống, có trần), không quá raw_subtotal. Đơn vị: {M}.",
    "sub_order_value_minor": f"Giá trị hàng sau voucher HTX = raw_subtotal − vendor_discount. Đây là cơ sở tính hoa hồng và doanh thu. Đơn vị: {M}.",
    "platform_discount_allocated_minor": f"Phần giảm giá voucher sàn (ORDER_DISCOUNT) phân bổ cho đơn con theo tỷ lệ giá trị. Phần này sàn tài trợ, HTX không chịu. Đơn vị: {M}.",
    "shipping_fee_minor": f"Phí vận chuyển ước tính của kiện, trước giảm giá vận chuyển. Đơn vị: {M}.",
    "shipping_discount_allocated_minor": f"Phần giảm phí vận chuyển của voucher sàn phân bổ cho đơn con theo tỷ lệ phí. Đơn vị: {M}.",
    "payable_minor": f"Số tiền khách phải trả cho đơn con = max(0, sub_order_value − platform_discount_allocated) + max(0, shipping_fee − shipping_discount_allocated). Là số tiền COD phải thu và số hoàn khi hoàn toàn bộ đơn con. Đơn vị: {M}.",
    "commission_rate_bps": "Tỷ lệ hoa hồng sàn tính bằng điểm cơ bản (1 bps = 0,01%); mặc định 800 bps = 8%. Mã hiện dùng hằng số 800 cho mọi đơn (hoa hồng theo ngành hàng 3–5% chưa triển khai).",
    "commission_amount_minor": f"Hoa hồng sàn = floor(sub_order_value × commission_rate_bps / 10 000). Đơn vị: {M}. Không âm.",
    "vendor_net_earning_minor": f"Thu nhập ròng của HTX = max(0, sub_order_value − commission_amount). Đây là số tiền chi trả cho HTX (trước khi trừ hoàn tiền một phần). Đơn vị: {M}.",
    "total_weight_grams": "Tổng cân nặng của kiện tính bằng gram (cân nặng dòng × số lượng), dùng ước tính cước.",
    "confirm_by_at": "Hạn HTX xác nhận đơn (+24 giờ kể từ lúc thanh toán thành công). Chỉ đặt cho đơn thanh toán trước; đơn COD để NULL. Hiện không có cơ chế tự huỷ khi quá hạn.",
    "confirmed_at": "Thời điểm HTX xác nhận đơn.",
    "shipped_at": "Thời điểm HTX bàn giao kiện cho hãng vận chuyển.",
    "delivered_at": "Thời điểm hãng báo giao thành công. Mốc để tính cửa sổ giữ 72 giờ, hạn yêu cầu hoàn tiền và kỳ chi trả.",
    "escrow_release_at": "Mốc dự kiến giải ngân ký quỹ, được đọc để hiển thị ở màn tài chính; chưa tìm thấy đoạn mã nào ghi giá trị cột này.",
    "completed_at": "Thời điểm đơn con COMPLETED (khách xác nhận đã nhận hoặc khiếu nại được duyệt không cần trả hàng).",
    "cancelled_at": "Thời điểm đơn con bị huỷ.",
    "cancel_reason": "Lý do huỷ, văn bản tự do.",
    "created_at": "Thời điểm tạo bản ghi.",
    "updated_at": "Thời điểm cập nhật gần nhất, do ứng dụng gán.",
    "payout_status": "Trạng thái chi trả cho HTX: HOLDING (chưa đủ điều kiện), ELIGIBLE (qua 4 cổng của bộ quét escrow), PROCESSING (đã vào một kỳ chi trả), PAID (đã chi), ON_HOLD (tạm giữ). Hiện mã chỉ ghi HOLDING, ELIGIBLE, PROCESSING, PAID; ON_HOLD nằm trong CHECK nhưng chưa thấy nơi ghi cho đơn con.",
    "cancel_initiator": "Ai kết thúc đơn bị huỷ (Q33): BUYER, VENDOR, SYSTEM_SLA, SYSTEM_PAYMENT, ADMIN. NULL nếu chưa huỷ hoặc không rõ. Tỷ lệ huỷ chỉ tính VENDOR và SYSTEM_SLA. Hiện mã chỉ ghi BUYER, VENDOR, SYSTEM_PAYMENT.",
}

COL["order_items"] = {
    "id": "Khoá chính của dòng hàng.",
    "order_id": "Đơn cha (`orders.id`), CASCADE.",
    "sub_order_id": "Đơn con chứa dòng (`sub_orders.id`), CASCADE.",
    "vendor_id": "HTX bán (`vendors.id`), RESTRICT; sao chép để RLS vendor lọc không cần join.",
    "buyer_id": "Người mua (`users.id`), RESTRICT; sao chép để RLS customer lọc.",
    "product_id": "Sản phẩm gốc (`products.id`), RESTRICT: không xoá được sản phẩm đã có đơn.",
    "variant_id": "Biến thể gốc (`product_variants.id`), RESTRICT. Đơn vị có giá và tồn kho theo glossary.",
    "product_name_snapshot": "Tên sản phẩm tại lúc đặt.",
    "product_slug_snapshot": "Slug sản phẩm tại lúc đặt, để dựng lại đường dẫn.",
    "variant_name_snapshot": "Tên biến thể tại lúc đặt.",
    "sku_snapshot": "Mã SKU tại lúc đặt.",
    "unit_label_snapshot": "Nhãn đơn vị tính (hộp, kg...) tại lúc đặt.",
    "thumbnail_url_snapshot": "URL ảnh đại diện tại lúc đặt, có thể NULL.",
    "ocop_star_rating_snapshot": "Số sao OCOP của chứng nhận hiện hành đã xác minh (`product_certifications.star_rating`) tại lúc đặt; NULL nếu sản phẩm không có chứng nhận hợp lệ.",
    "ocop_certificate_no_snapshot": "Số chứng nhận OCOP tại lúc đặt; NULL nếu không có.",
    "weight_grams_snapshot": "Cân nặng một đơn vị, gram, tại lúc đặt; mặc định 500 khi thiếu dữ liệu.",
    "unit_price_minor": f"Đơn giá hiệu lực (đã gồm giá flash sale nếu có) tại lúc đặt. Đơn vị: {M}. Không âm.",
    "original_unit_price_minor": f"Đơn giá gốc trước flash sale. Đơn vị: {M}. Không âm.",
    "is_flash_sale_applied": "true nếu dòng được tính theo giá flash sale.",
    "quantity": "Số lượng mua, phải lớn hơn 0.",
    "line_total_minor": f"Thành tiền dòng = unit_price_minor × quantity. Đơn vị: {M}. Không âm.",
    "created_at": "Thời điểm tạo bản ghi (bảng không có updated_at vì dòng không đổi).",
}

COL["order_state_history"] = {
    "id": "Khoá chính.",
    "order_id": "Đơn cha liên quan (`orders.id`), CASCADE.",
    "sub_order_id": "Đơn con liên quan (`sub_orders.id`), NULL nếu sự kiện ở mức đơn cha; CASCADE.",
    "vendor_id": "HTX liên quan (`vendors.id`), NULL nếu không gắn HTX; ON DELETE SET NULL. Dùng cho RLS vendor.",
    "buyer_id": "Người mua (`users.id`), RESTRICT; dùng cho RLS customer.",
    "entity_type": "Đối tượng đổi trạng thái: MASTER_ORDER (đơn cha), SUB_ORDER (đơn con), PAYMENT (thanh toán), ESCROW (ký quỹ).",
    "from_status": "Trạng thái trước; NULL ở bản ghi khởi tạo đầu tiên.",
    "to_status": "Trạng thái sau. Văn bản tự do tuỳ entity_type (không có CHECK).",
    "actor_type": "Loại tác nhân: BUYER, VENDOR, ADMIN, SYSTEM_WEBHOOK (webhook cổng thanh toán), SYSTEM_CRON (worker/job hệ thống).",
    "actor_id": "Id người dùng thực hiện, NULL khi do hệ thống. Không có khoá ngoại.",
    "ip_address": "Địa chỉ IP của yêu cầu, nếu có.",
    "user_agent": "Chuỗi User-Agent của yêu cầu, nếu có.",
    "reason": "Lý do hoặc mô tả sự kiện bằng văn bản tự do.",
    "metadata": "jsonb tuỳ ý (Record<string, unknown>) bổ sung chi tiết sự kiện; NULL nếu không có.",
    "created_at": "Thời điểm sự kiện được ghi.",
}

COL["stock_reservations"] = {
    "id": "Khoá chính.",
    "order_id": "Đơn cha (`orders.id`), CASCADE.",
    "sub_order_id": "Đơn con (`sub_orders.id`), CASCADE.",
    "vendor_id": "HTX sở hữu hàng (`vendors.id`), RESTRICT; dùng cho RLS vendor.",
    "buyer_id": "Người mua (`users.id`), RESTRICT; dùng cho RLS customer.",
    "variant_id": "Biến thể được giữ chỗ (`product_variants.id`), RESTRICT.",
    "quantity": "Số lượng giữ chỗ, phải lớn hơn 0 (một dòng giữ chỗ cho mỗi dòng hàng, bằng `order_items.quantity`).",
    "status": "ACTIVE (đang giữ), CONSUMED (đã bán, tiền về), RELEASED (đã nhả, kho được cộng lại).",
    "expires_at": "Hạn giữ chỗ = đơn cha `expires_at` (15 phút).",
    "consumed_at": "Thời điểm chuyển CONSUMED.",
    "released_at": "Thời điểm chuyển RELEASED.",
    "release_reason": "Lý do nhả: `EXPIRED_15M_TIMEOUT` (hết hạn thanh toán), `BUYER_CANCELLED`, `VENDOR_CANCEL_APPROVED`, `RTO_RETURNED` hoặc `RTO_DISCARDED` (nhận lại hàng hoàn); NULL khi chưa nhả hoặc khi hồi sinh đơn. Không có CHECK.",
    "created_at": "Thời điểm tạo.",
    "updated_at": "Thời điểm cập nhật gần nhất, do ứng dụng gán.",
}

COL["payments"] = {
    "id": "Khoá chính.",
    "order_id": "Đơn cha được thanh toán (`orders.id`), CASCADE.",
    "buyer_id": "Người thanh toán (`users.id`), RESTRICT; khoá RLS customer.",
    "numeric_payment_code": "Mã số nguyên duy nhất gửi sang cổng cho từng lượt tạo QR/link (cổng gọi lại IPN kèm mã này để mình tra bản ghi). Đổi phương thức thì sinh mã mới.",
    "method": "Phương thức thanh toán: VIETQR, VNPAY, MOMO, ZALOPAY. Không cho COD (CHECK khác với `orders.selected_payment_method`).",
    "provider": "Nhà cung cấp cổng: PAYOS, VNPAY, MOMO, ZALOPAY. Ánh xạ: VIETQR→PAYOS, còn lại trùng tên.",
    "amount_minor": f"Số tiền cần thanh toán = `orders.grand_total_minor`. Đơn vị: {M}. Webhook so sánh với số tiền cổng báo: thiếu thì từ chối, thừa thì chấp nhận.",
    "currency": "Mã tiền tệ, mặc định `VND` (không có CHECK ép riêng).",
    "status": "PENDING (chờ), SUCCEEDED (thành công), FAILED (cổng báo lỗi), EXPIRED (hết hạn), CANCELLED (bị thay bằng lượt thanh toán khác).",
    "provider_txn_id": "Mã giao dịch phía cổng (NULL cho đến khi cổng trả về hoặc IPN gửi).",
    "qr_payload": "Chuỗi nội dung mã QR (EMVCo động) để dựng ảnh QR; chỉ có khi cổng trả về.",
    "qr_image_url": "URL ảnh QR do cổng cấp, nếu có.",
    "redirect_url": "Đường dẫn chuyển khách sang cổng thanh toán (VNPay, ZaloPay...), nếu có.",
    "bank_transfer_snapshot": "jsonb (`PaymentBankTransferSnapshot`): bankName, accountNumber, accountHolderName, transferContent, bin (tuỳ chọn). Thông tin tài khoản nhận mà khách chuyển vào.",
    "statement_counterparty": "jsonb (`PaymentStatementCounterparty`): bankReferenceCode, counterAccountBankId/Name, counterAccountNumberMasked, counterAccountName, virtualAccountNumber, transferDescription. Tài khoản của khách đã chuyển tiền, lấy từ IPN để đối chiếu sao kê.",
    "raw_init_response": "jsonb: phản hồi gốc của cổng khi tạo giao dịch. Nếu gọi cổng lỗi thì chứa `{ error: ... }`.",
    "failure_reason": "Lý do thất bại do cổng báo, nếu có.",
    "expires_at": "Hạn thanh toán của lượt này; khi đổi phương thức, lượt mới giữ nguyên hạn cũ.",
    "paid_at": "Thời điểm cổng xác nhận thanh toán.",
    "cancelled_at": "Thời điểm lượt thanh toán bị huỷ.",
    "created_at": "Thời điểm tạo.",
    "updated_at": "Thời điểm cập nhật gần nhất, do ứng dụng gán.",
}

COL["refunds"] = {
    "id": "Khoá chính.",
    "refund_code": "Mã hoàn tiền dạng `RFD-{sub_order_code}-{4 chữ số}` hoặc `RFD-{order_code}-{4 chữ số}`. Duy nhất.",
    "order_id": "Đơn cha (`orders.id`), RESTRICT: đơn đã có hoàn tiền không xoá được.",
    "sub_order_id": "Đơn con được hoàn (`sub_orders.id`), RESTRICT. Bắt buộc khi refund_scope = PARTIAL; có thể NULL khi hoàn toàn bộ đơn.",
    "payment_id": "Lượt thanh toán được hoàn ngược (`payments.id`), RESTRICT. NULL với đơn COD hoặc hoàn voucher.",
    "buyer_id": "Khách nhận hoàn (`users.id`), RESTRICT.",
    "vendor_id": "HTX liên quan (`vendors.id`), RESTRICT, có thể NULL.",
    "amount_minor": f"Số tiền hoàn, phải lớn hơn 0. Đơn vị: {M}. Hoàn toàn bộ đơn con thì bằng `sub_orders.payable_minor`.",
    "reason": "Mã lý do (xem CHECK).",
    "status": "PENDING (chờ), PROCESSING (đang xử lý), SUCCEEDED, FAILED. SUCCEEDED hiện chỉ có nghĩa bút toán sổ cái đã ghi.",
    "provider": "Kênh hoàn: PAYOS, VNPAY, MOMO, ZALOPAY, `COD_BANK_PAYOUT` (chuyển khoản cho đơn COD) hoặc `VOUCHER`. Không có CHECK, NULL nếu chưa xác định.",
    "provider_refund_id": "Mã hoàn tiền phía cổng; hiện chưa có nơi ghi trong mã nguồn (chưa gọi cổng thật).",
    "refund_bank_snapshot": "jsonb (`RefundBankDestinationSnapshot`): bankCode, bankName, accountNumberMasked (đã che), accountHolderName. Chỉ có khi đích là tài khoản ngân hàng.",
    "notes": "Ghi chú/mô tả của khách hoặc cán bộ.",
    "processed_at": "Thời điểm hoàn xong (voucher: ngay lúc tạo).",
    "created_at": "Thời điểm tạo.",
    "updated_at": "Thời điểm cập nhật gần nhất, do ứng dụng gán.",
    "is_return_required": "true nếu khách phải gửi trả hàng; false (mặc định) nếu khách giữ hàng.",
    "refund_destination_type": "Đích nhận tiền: ORIGINAL_PAYMENT (về cổng gốc), BANK_ACCOUNT (tài khoản ngân hàng), PLATFORM_VOUCHER (voucher sàn 100%).",
    "voucher_id": "Voucher sàn phát ra khi hoàn bằng voucher (`platform_vouchers.id`); ON DELETE SET NULL.",
    "refund_scope": "FULL (hoàn toàn bộ) hoặc PARTIAL (hoàn một phần, luôn gắn một đơn con).",
    "prorata_basis_minor": f"Giá trị đơn con làm cơ sở để chia tỷ lệ cho hoàn một phần, chốt tại lúc phán quyết; phải ≥ amount_minor. Đơn vị: {M}. NULL khi hoàn toàn bộ.",
    "vendor_borne_minor": f"Phần HTX chịu = amount_minor − platform_borne_minor. Đơn vị: {M}. NULL khi hoàn toàn bộ (cặp vendor/platform cùng NULL hoặc cùng có giá trị).",
    "platform_borne_minor": f"Phần sàn chịu = floor(amount_minor × commission_rate_bps / 10 000), tức sàn trả lại hoa hồng trên phần hoàn (DR-0057 C1). Đơn vị: {M}.",
}

COL["webhook_events"] = {
    "id": "Khoá chính.",
    "source": "Cổng gửi sự kiện: PAYOS, VNPAY, MOMO, ZALOPAY.",
    "external_event_id": "Id sự kiện do cổng cấp; cùng (source, external_event_id) là duy nhất để chống xử lý lặp.",
    "event_type": "Loại sự kiện đã chuẩn hoá của hệ thống (ví dụ PAYMENT_SUCCEEDED). Không có CHECK.",
    "signature_valid": "Chữ ký đã hợp lệ hay chưa. Mã chỉ ghi bản ghi sau khi xác minh chữ ký nên luôn là true khi có dữ liệu thật; mặc định false.",
    "signature_raw": "Chữ ký gốc cổng gửi kèm, để kiểm tra lại.",
    "payload_sha256": "Băm SHA-256 (hex) của JSON payload, để phát hiện sửa nội dung.",
    "payload": "jsonb: nội dung gốc của sự kiện.",
    "status": "RECEIVED (mới nhận), PROCESSED (đã xử lý xong), FAILED (lỗi, ví dụ trả thiếu tiền), IGNORED (bỏ qua; hiện mã chưa ghi giá trị này).",
    "order_id": "Đơn liên quan (`orders.id`), ON DELETE SET NULL.",
    "payment_id": "Lượt thanh toán liên quan (`payments.id`), ON DELETE SET NULL.",
    "error_message": "Thông điệp lỗi khi xử lý thất bại.",
    "received_at": "Thời điểm nhận sự kiện.",
    "processed_at": "Thời điểm xử lý xong hoặc thất bại.",
}

COL["financial_ledger_entries"] = {
    "id": "Khoá chính của bút toán.",
    "sequence_no": "Số thứ tự tăng dần toàn cục, sinh từ sequence `financial_ledger_entries_sequence_no_seq` (bigserial). Thứ tự này định nghĩa chuỗi băm. Duy nhất; có thể có khoảng trống nếu một transaction bị rollback.",
    "transaction_ref": "Mã giao dịch hiển thị `TXN-YYYYMMDD-nnnnnn`, với nnnnnn là (sequence_no lớn nhất hiện có + 1) đệm 6 chữ số. Dùng trong dữ liệu băm.",
    "entry_type": "Loại nghiệp vụ (10 giá trị, xem CHECK): PAYMENT_IN_ESCROW, ESCROW_RELEASE_TO_VENDOR, PLATFORM_COMMISSION, VOUCHER_SUBSIDY, SHIPPING_CLEARING, REFUND_OUT, PAYOUT_OUT, COD_COLLECTED_BY_CARRIER, CARRIER_RECONCILIATION_SETTLED, COD_ESCROW_ALLOCATED.",
    "direction": "CREDIT hoặc DEBIT. Quy ước dấu của hệ thống: CREDIT làm số dư bucket tăng (+amount), DEBIT làm giảm (−amount), áp dụng cho mọi bucket, kể cả bucket tài sản như PLATFORM_BANK hay CARRIER_RECEIVABLE nên các bucket này có thể âm.",
    "account_bucket": "Tài khoản kế toán (bucket) mà bút toán tác động: PLATFORM_ESCROW (quỹ tạm giữ của sàn), VENDOR_PAYABLE (phải trả HTX), PLATFORM_REVENUE (doanh thu hoa hồng), PLATFORM_PROMOTION_EXPENSE (chi phí khuyến mại sàn tài trợ), PLATFORM_SHIPPING_CLEARING (kết chuyển phí vận chuyển), CUSTOMER_REFUND (tiền đã hoàn khách), CARRIER_RECEIVABLE (phải thu hãng vận chuyển), COD_CLEARING (COD chờ đối soát), PLATFORM_BANK (tiền gửi ngân hàng của sàn).",
    "amount_minor": f"Số tiền của bút toán, luôn dương (CHECK > 0); chiều do `direction` quyết định. Đơn vị: {M}.",
    "balance_before_minor": f"Số dư của bucket ngay trước bút toán = `balance_after_minor` của bút toán mới nhất cùng bucket (0 nếu là dòng đầu). Đơn vị: {M}.",
    "balance_after_minor": f"Số dư của bucket sau bút toán = balance_before + amount (CREDIT) hoặc − amount (DEBIT). Đơn vị: {M}.",
    "currency": "Mã tiền tệ, mặc định `VND`.",
    "order_id": "Đơn cha liên quan (`orders.id`), RESTRICT; NULL với bút toán cấp kỳ đối soát. Tham gia dữ liệu băm.",
    "sub_order_id": "Đơn con liên quan (`sub_orders.id`), RESTRICT, có thể NULL.",
    "payment_id": "Lượt thanh toán liên quan (`payments.id`), RESTRICT, có thể NULL. Tham gia dữ liệu băm.",
    "refund_id": "Hoàn tiền liên quan; có thể NULL. Cột uuid không có khoá ngoại ở mức DB (cả schema và catalog).",
    "vendor_id": "HTX liên quan (`vendors.id`), RESTRICT; khoá RLS cho vendor.",
    "buyer_id": "Khách liên quan (`users.id`), RESTRICT; khoá RLS cho customer.",
    "webhook_event_id": "Sự kiện webhook sinh ra bút toán (`webhook_events.id`), RESTRICT; chỉ có ở PAYMENT_IN_ESCROW.",
    "provider": "Kênh: PAYOS, VNPAY, MOMO, ZALOPAY, `COD_BANK_PAYOUT`, `VOUCHER`. Không có CHECK.",
    "provider_txn_id": "Mã giao dịch phía cổng, nếu có.",
    "bank_reference_code": "Mã tham chiếu ngân hàng/chuyển khoản: mã sao kê khi thu tiền, mã chuyển khoản đối soát COD, hoặc mã lệnh chi `UNC-...` khi chi trả HTX. Có chỉ mục để đối chiếu sao kê.",
    "counterparty_snapshot": "jsonb (`PaymentStatementCounterparty`): thông tin tài khoản đối ứng khi tiền thanh toán vào escrow.",
    "description": "Diễn giải bút toán bằng tiếng Việt, ví dụ \"Thu tiền thanh toán đơn hàng ... vào quỹ tạm giữ Escrow\".",
    "dedupe_key": "Khoá chống ghi trùng, dạng `LOẠI:ĐỐI_TƯỢNG:id` (ví dụ `ESCROW_RELEASE:SUB_ORDER:<id>`). Duy nhất; ghi lại cùng khoá sẽ trả bút toán cũ (idempotent). Tham gia dữ liệu băm.",
    "prev_entry_hash": "Băm (SHA-256 hex, 64 ký tự) của bút toán liền trước theo sequence_no trên toàn bảng. Dòng đầu tiên dùng giá trị gốc là 64 ký tự '0'. Xem mục chuỗi băm bên dưới.",
    "entry_hash": "Băm SHA-256 của bút toán này (hex 64 ký tự), tính từ dữ liệu của chính nó và prev_entry_hash. Duy nhất.",
    "occurred_at": "Thời điểm nghiệp vụ xảy ra, mặc định là lúc ghi.",
    "created_at": "Thời điểm ghi bản ghi.",
}

COL["vendor_ledger_entries"] = {
    "id": "Khoá chính.",
    "sequence_no": "Số thứ tự tăng dần toàn cục (bigserial, sequence `vendor_ledger_entries_sequence_no_seq`). Số dư hiện tại của HTX là balance_after của dòng sequence_no lớn nhất của HTX đó.",
    "vendor_id": "HTX chủ sổ (`vendors.id`), RESTRICT; khoá RLS.",
    "order_id": "Đơn cha liên quan (`orders.id`), RESTRICT, có thể NULL.",
    "sub_order_id": "Đơn con liên quan (`sub_orders.id`), RESTRICT, có thể NULL.",
    "refund_id": "Hoàn tiền liên quan; cột uuid không có khoá ngoại ở mức DB. Hiện mã không truyền giá trị cho cột này (luôn NULL).",
    "entry_type": "SALE (doanh thu bán hàng), COMMISSION (trừ hoa hồng), SHIPPING_DEBT_WEIGHT (nợ chênh lệch cước), SHIPPING_DEBT_RETURN (nợ cước chuyển hoàn), REFUND (trừ hoàn tiền một phần), PAYOUT (chi trả).",
    "direction": "CREDIT làm số dư HTX (khoản sàn phải trả HTX) tăng; DEBIT làm giảm. SALE là CREDIT; COMMISSION, SHIPPING_DEBT_*, REFUND, PAYOUT là DEBIT.",
    "amount_minor": f"Số tiền bút toán, luôn dương. SALE = sub_order_value; COMMISSION = commission_amount; PAYOUT = vendor_net_earning (sau trừ hoàn). Đơn vị: {M}.",
    "balance_before_minor": f"Số dư của HTX trước bút toán. Đơn vị: {M}.",
    "balance_after_minor": f"Số dư của HTX sau bút toán = trước ± amount. Đơn vị: {M}.",
    "dedupe_key": "Khoá chống ghi trùng, ví dụ `VENDOR_SALE:SUB_ORDER:<id>`. Duy nhất.",
    "description": "Diễn giải tiếng Việt.",
    "metadata": "jsonb bổ sung: SALE có rawSubtotalMinor, vendorDiscountMinor, platformDiscountAllocatedMinor; COMMISSION có commissionRateBps; PAYOUT có bankTransferRef, recipientBankSnapshot. Mã ghi `{}` khi không có.",
    "created_at": "Thời điểm ghi.",
}

COL["carrier_reconciliations"] = {
    "id": "Khoá chính.",
    "reconciliation_code": "Mã bảng kê `REC-{CARRIER}-YYYYMMDD-nnnn`. Duy nhất, không rỗng.",
    "carrier_code": "Mã hãng vận chuyển, hiện chỉ có `GHTK` (văn bản tự do, không có bảng danh mục).",
    "total_shipments_count": "Số vận đơn trong bảng kê.",
    "total_cod_collected_minor": f"Tổng tiền COD hãng đã thu hộ = tổng `shipments.cod_amount_minor`. Đơn vị: {M}.",
    "total_shipping_fee_deducted_minor": f"Tổng cước hãng khấu trừ = tổng `shipments.shipping_fee_minor` của các vận đơn. Đơn vị: {M}.",
    "net_expected_payout_minor": f"Số tiền dự kiến hãng chuyển cho sàn = max(0, total_cod_collected − total_shipping_fee_deducted). Đơn vị: {M}.",
    "actual_received_amount_minor": f"Số tiền sàn thực nhận ghi lúc tất toán; 0 trước đó. Đơn vị: {M}.",
    "discrepancy_amount_minor": f"Chênh lệch = actual_received − net_expected_payout; âm nghĩa là hãng chuyển thiếu. Đơn vị: {M}.",
    "status": "DRAFT, MATCHED, DISCREPANCY, SETTLED. Mã chỉ ghi MATCHED lúc lập và SETTLED lúc tất toán; DRAFT chỉ là mặc định cột, DISCREPANCY chưa có nơi ghi (chênh lệch chỉ lưu bằng số).",
    "bank_transfer_reference": "Mã tham chiếu chuyển khoản của hãng, ghi lúc tất toán; dùng làm bank_reference_code trong sổ cái.",
    "settled_at": "Thời điểm tất toán.",
    "notes": "Ghi chú của kế toán.",
    "created_at": "Thời điểm tạo.",
    "updated_at": "Thời điểm cập nhật gần nhất, do ứng dụng gán.",
}

COL["shipping_adjustments"] = {
    "id": "Khoá chính.",
    "shipment_id": "Vận đơn bị điều chỉnh (`shipments.id`, ngoài nhóm). Là một phần của khoá ngoại ghép (shipment_id, vendor_id) để đảm bảo vận đơn thuộc đúng HTX. Duy nhất: mỗi vận đơn tối đa một bản ghi.",
    "sub_order_id": "Đơn con của vận đơn (`sub_orders.id`), một phần của khoá ngoại ghép (sub_order_id, vendor_id).",
    "vendor_id": "HTX chịu cước (`vendors.id`), RESTRICT; khoá RLS vendor.",
    "declared_weight_grams": "Cân nặng khai báo (gram), lấy từ `shipments.weight_grams`.",
    "actual_weight_grams": "Cân nặng hãng đo thực tế (gram), admin nhập.",
    "declared_length_mm": "Chiều dài khai báo (mm); NULL. Mã hiện không điền.",
    "declared_width_mm": "Chiều rộng khai báo (mm); NULL. Mã hiện không điền.",
    "declared_height_mm": "Chiều cao khai báo (mm); NULL. Mã hiện không điền.",
    "actual_length_mm": "Chiều dài hãng đo (mm), tuỳ chọn.",
    "actual_width_mm": "Chiều rộng hãng đo (mm), tuỳ chọn.",
    "actual_height_mm": "Chiều cao hãng đo (mm), tuỳ chọn.",
    "declared_fee_minor": f"Cước khai báo = `shipments.shipping_fee_minor`. Đơn vị: {M}.",
    "actual_fee_minor": f"Cước thực tế hãng tính, admin nhập. Đơn vị: {M}.",
    "adjustment_minor": f"Chênh lệch = actual_fee − declared_fee, có thể âm (hãng thu ít hơn khai báo); CHECK bắt buộc đúng công thức. Dương nghĩa là HTX nợ thêm. Đơn vị: {M}.",
    "currency_code": "Mã tiền tệ ISO 3 ký tự, mặc định `VND` (kiểu char(3), không có CHECK).",
    "status": "PENDING (chờ xử lý), DEDUCTED (đã khấu trừ vào HTX), DISPUTED (đang khiếu nại hãng), WAIVED (miễn).",
    "dispute_note": "Ghi chú khiếu nại, bắt buộc khi status = DISPUTED.",
    "resolved_at": "Thời điểm khấu trừ hoặc miễn.",
    "resolved_by_user_id": "Cán bộ khấu trừ/miễn (`users.id`), RESTRICT; NULL khi chưa xử lý.",
    "created_by_user_id": "Cán bộ tạo bản ghi (`users.id`), RESTRICT.",
    "created_at": "Thời điểm tạo.",
    "updated_at": "Thời điểm cập nhật gần nhất (trigger tự gán).",
}

COL["payout_batches"] = {
    "id": "Khoá chính.",
    "batch_code": "Mã kỳ dạng `KCT-YYYYMMDD-XXXX` (ngày kết thúc kỳ + 4 ký tự hex ngẫu nhiên). Duy nhất, không rỗng.",
    "period_start": "Ngày đầu kỳ (kiểu date). Kỳ lấy đơn con có delivered_at trong [00:00 ngày đầu, 00:00 ngày sau ngày cuối) theo giờ Việt Nam.",
    "period_end": "Ngày cuối kỳ, ≥ period_start; mã giới hạn kỳ tối đa 92 ngày.",
    "status": "DRAFT (bản nháp), PENDING_APPROVAL (đã khoá số liệu, chờ duyệt), APPROVED (đã có dòng được chi, còn dòng chờ), PAID (mọi dòng đã chi), CANCELLED.",
    "item_count": "Số dòng chi trả (số HTX) của kỳ.",
    "total_net_minor": f"Tổng số thực chuyển của mọi dòng = tổng `payout_items.net_amount_minor`. Đơn vị: {M}.",
    "currency_code": "Mã tiền tệ ISO 3 ký tự, mặc định `VND`.",
    "locked_at": "Thời điểm khoá số liệu (\"khoá số liệu\"); từ đó số liệu không đổi.",
    "locked_by_user_id": "Cán bộ khoá số liệu (`users.id`), RESTRICT.",
    "approved_at": "Thời điểm duyệt chi đầu tiên.",
    "approved_by_user_id": "Cán bộ duyệt (`users.id`), RESTRICT.",
    "paid_at": "Thời điểm kỳ hoàn tất chi (bằng NULL khi chưa PAID).",
    "note": "Ghi chú của kế toán (ví dụ lý do huỷ kỳ).",
    "created_by_user_id": "Cán bộ lập kỳ (`users.id`), RESTRICT.",
    "created_at": "Thời điểm tạo.",
    "updated_at": "Thời điểm cập nhật gần nhất (trigger tự gán).",
}

COL["payout_items"] = {
    "id": "Khoá chính.",
    "batch_id": "Kỳ chi trả chứa dòng (`payout_batches.id`), RESTRICT.",
    "vendor_id": "HTX nhận tiền (`vendors.id`), RESTRICT. Mỗi HTX tối đa một dòng trong một kỳ.",
    "status": "PENDING (chờ duyệt), APPROVED (khai báo nhưng mã không ghi), PAID (đã chi), FAILED (khai báo nhưng mã không ghi), ON_HOLD (tạm giữ).",
    "order_count": "Số đơn con trong dòng.",
    "gross_amount_minor": f"Tổng gộp = net + commission = tổng (vendor_net_earning + commission) của các đơn con, sau khi trừ phần hoàn một phần. Đơn vị: {M}.",
    "commission_amount_minor": f"Tổng hoa hồng sàn thu trên các đơn con (đã trừ phần sàn trả lại do hoàn một phần). Đơn vị: {M}.",
    "deduction_amount_minor": f"Khoản khấu trừ (như nợ cước) cấn vào kỳ. Hiện luôn 0: chưa triển khai cấn trừ nợ cước (`TODO(plan10-finance-payout-deduction)`). Đơn vị: {M}.",
    "net_amount_minor": f"Số tiền thực chuyển cho HTX = gross − commission − deduction (CHECK). Đơn vị: {M}.",
    "currency_code": "Mã tiền tệ ISO 3 ký tự, mặc định `VND`.",
    "source_application_id": "Hồ sơ HTX gốc của tài khoản thụ hưởng (`vendor_applications.id`), RESTRICT, có thể NULL. Lấy từ `vendor_payout_accounts.source_application_id` của tài khoản ACTIVE (DR-0053).",
    "beneficiary_bank_code": "Mã ngân hàng thụ hưởng, chụp lúc lập kỳ.",
    "beneficiary_bank_name": "Tên ngân hàng thụ hưởng, chụp lúc lập kỳ.",
    "beneficiary_account_number": "Số tài khoản thụ hưởng, chụp lúc lập kỳ. Dữ liệu nhạy cảm, chỉ admin và chính HTX đọc được.",
    "beneficiary_account_holder": "Tên chủ tài khoản thụ hưởng, chụp lúc lập kỳ.",
    "payment_order_code": "Mã lệnh chi (\"UNC\") dạng `UNC-YYYYMMDD-XXXX-<8 ký tự id>`; bắt buộc khi PAID; duy nhất khi có giá trị.",
    "approved_at": "Thời điểm duyệt chi dòng.",
    "approved_by_user_id": "Cán bộ duyệt chi (`users.id`), RESTRICT.",
    "paid_at": "Thời điểm chi (mã gán bằng thời điểm duyệt vì hệ thống ghi nhận chi ngay khi duyệt).",
    "note": "Ghi chú, ví dụ lý do tạm giữ.",
    "created_at": "Thời điểm tạo.",
    "updated_at": "Thời điểm cập nhật gần nhất (trigger tự gán).",
}

COL["payout_item_sub_orders"] = {
    "payout_item_id": "Dòng chi trả (`payout_items.id`), thành phần 1 của khoá chính ghép và của khoá ngoại ghép (payout_item_id, vendor_id).",
    "sub_order_id": "Đơn con được chi (`sub_orders.id`), thành phần 2 của khoá chính ghép; duy nhất toàn bảng (một đơn con chỉ chi một lần).",
    "vendor_id": "HTX (`vendors.id`), RESTRICT. Hai khoá ngoại ghép bắt buộc dòng chi trả, đơn con và bản ghi này cùng thuộc một HTX.",
    "net_amount_minor": f"Phần thực nhận của đơn con = vendor_net_earning trừ phần hoàn một phần. Tổng theo dòng bằng `payout_items.net_amount_minor`. Đơn vị: {M}. Không âm.",
    "created_at": "Thời điểm tạo.",
}

COL["banks"] = {
    "id": "Khoá chính (uuid); các bảng khác tham chiếu qua `code`, không qua id.",
    "code": "Mã ngắn của tổ chức, ví dụ `VCB`. Ổn định; seed upsert theo mã này. Duy nhất, không rỗng.",
    "name": "Tên pháp lý đầy đủ, dùng khi in lệnh chi.",
    "short_name": "Tên thương mại ngắn (ví dụ Vietcombank) cho cột hẹp/chip.",
    "sort_order": "Thứ tự hiển thị, ≥ 0.",
    "is_active": "Ngân hàng đang nhận chuyển khoản hay không; mặc định false. Chỉ bản ghi true hiện cho vendor và khách (RLS).",
    "created_at": "Thời điểm tạo.",
    "updated_at": "Thời điểm cập nhật gần nhất (trigger tự gán).",
}

COL["tax_exports"] = {
    "id": "Khoá chính.",
    "period_quarter": "Quý báo cáo dạng `YYYY-Qn`, n từ 1 đến 4.",
    "format": "Định dạng file; hiện chỉ `EXCEL` (Q54, TODO thêm XML).",
    "status": "PENDING (đang kết xuất), COMPLETED (xong, có file), FAILED (lỗi, có thông điệp).",
    "vendor_count": "Số HTX trong báo cáo.",
    "storage_key": "Khoá file trong kho lưu trữ đối tượng; bắt buộc khi COMPLETED.",
    "file_name": "Tên file tải xuống, ví dụ `ke-khai-thue-2026-Q3.xlsx`.",
    "error_message": "Thông điệp lỗi, bắt buộc không rỗng khi FAILED.",
    "requested_by_user_id": "Cán bộ yêu cầu kết xuất (`users.id`), RESTRICT.",
    "completed_at": "Thời điểm hoàn tất hoặc thất bại.",
    "created_at": "Thời điểm tạo (bảng không có updated_at).",
}

COL["tax_validation_issues"] = {
    "id": "Khoá chính.",
    "period_quarter": "Quý bị kiểm tra, dạng `YYYY-Qn`.",
    "vendor_id": "HTX có vấn đề (`vendors.id`), RESTRICT.",
    "field": "Nhóm dữ liệu lỗi: TAX_ID (mã số thuế), CCCD (căn cước người đại diện), BANK_ACCOUNT (tài khoản nhận tiền), ADDRESS (địa chỉ đăng ký).",
    "issue_code": "Mã lỗi chữ hoa, gạch dưới (ví dụ TAX_ID_MISSING, TAX_ID_INVALID_FORMAT, CCCD_MISSING, CCCD_INVALID_FORMAT, CCCD_NOT_CHIP_ID, BANK_ACCOUNT_MISSING, BANK_ACCOUNT_INVALID_FORMAT, BANK_CODE_MISSING, BANK_HOLDER_MISSING, ADDRESS_INCOMPLETE).",
    "severity": "ERROR (phải sửa trước khi kê khai) hoặc WARNING (nên sửa); mặc định ERROR.",
    "status": "OPEN (đang mở), RESOLVED (đã sửa), IGNORED (bỏ qua có ghi chú).",
    "detail": "Mô tả vấn đề, tuyệt đối không lặp lại số CCCD/mã số thuế/số tài khoản.",
    "resolution_note": "Ghi chú xử lý; bắt buộc không rỗng khi IGNORED.",
    "resolved_at": "Thời điểm đóng; NULL khi còn OPEN.",
    "resolved_by_user_id": "Người đóng (`users.id`), RESTRICT; khi hệ thống tự đóng khi kiểm tra lại, ghi người chạy kiểm tra.",
    "detected_at": "Thời điểm phát hiện.",
    "created_at": "Thời điểm tạo bản ghi.",
    "updated_at": "Thời điểm cập nhật gần nhất (trigger tự gán).",
}

# ---------------------------------------------------------------- CHECK
def ck(name, text):
    CK[name] = text

ck("ck_orders_status", "Trạng thái đơn cha chỉ nhận 7 giá trị: PENDING_PAYMENT (chờ thanh toán trước), PAID (đã nhận tiền; đơn thanh toán trước giữ nguyên PAID trong suốt xử lý), PROCESSING (chỉ đơn COD, đặt ngay khi tạo), PARTIALLY_COMPLETED (có đơn con đã giao và có đơn con bị huỷ), COMPLETED (mọi đơn con hoàn tất), CANCELLED (mọi đơn con bị huỷ), REFUNDED (đã hoàn tiền toàn bộ, kể cả IPN muộn hết hàng).")
ck("ck_orders_payment_method", "Phương thức thanh toán chọn lúc đặt chỉ nhận VIETQR, VNPAY, MOMO, ZALOPAY, COD.")
ck("ck_orders_currency_vnd", "Hệ thống chỉ hỗ trợ tiền Việt Nam đồng.")
ck("ck_orders_amounts_non_negative", "Tổng tiền hàng, phí vận chuyển, tổng giảm giá và tổng phải trả không được âm (các cột giảm giá thành phần không được kiểm riêng).")
ck("ck_sub_orders_status", "Trạng thái đơn con: PENDING_PAYMENT (chờ thanh toán), AWAITING_CONFIRMATION (chờ HTX xác nhận), CONFIRMED (HTX đã xác nhận), PACKING (đang đóng gói), SHIPPING (đã bàn giao/đang vận chuyển), DELIVERED (hãng báo giao thành công), COMPLETED (khách xác nhận nhận hàng hoặc khiếu nại duyệt không cần trả hàng), CANCELLED (bị huỷ), DISPUTED (khách yêu cầu hoàn tiền, đang chờ xử lý), RETURNED (hàng đã về HTX hoặc hoàn bằng voucher).")
ck("ck_sub_orders_escrow_status", "Ký quỹ: HOLDING (đang giữ), FROZEN (đóng băng do khiếu nại), RELEASED (đã chi cho HTX), REFUNDED (đã hoàn khách).")
ck("ck_sub_orders_payout_status", "Chi trả: HOLDING (chưa đủ điều kiện), ELIGIBLE (qua 4 cổng), PROCESSING (đã vào kỳ chi trả), PAID (đã chi), ON_HOLD (tạm giữ).")
ck("ck_sub_orders_amounts_non_negative", "Tiền hàng thô, giảm giá HTX, giá trị đơn con, số phải trả, hoa hồng và thu nhập ròng đều không âm.")
ck("ck_sub_orders_cancel_initiator", "Người huỷ là NULL hoặc một trong BUYER (khách, kể cả khi HTX chỉ duyệt yêu cầu huỷ của khách), VENDOR (HTX chủ động), SYSTEM_SLA (hệ thống do HTX quá hạn xác nhận), SYSTEM_PAYMENT (hệ thống do hết hạn thanh toán), ADMIN.")
ck("ck_order_items_quantity_positive", "Số lượng mua phải lớn hơn 0.")
ck("ck_order_items_prices_non_negative", "Đơn giá, đơn giá gốc và thành tiền dòng không âm.")
ck("ck_order_state_history_entity_type", "Đối tượng đổi trạng thái chỉ là MASTER_ORDER, SUB_ORDER, PAYMENT hoặc ESCROW.")
ck("ck_order_state_history_actor_type", "Tác nhân chỉ là BUYER, VENDOR, ADMIN, SYSTEM_WEBHOOK hoặc SYSTEM_CRON.")
ck("ck_stock_reservations_quantity_positive", "Số lượng giữ chỗ phải lớn hơn 0.")
ck("ck_stock_reservations_status", "Trạng thái giữ chỗ: ACTIVE (đang giữ), CONSUMED (đã bán), RELEASED (đã nhả).")
ck("ck_payments_method", "Phương thức thanh toán qua cổng: VIETQR, VNPAY, MOMO, ZALOPAY (không có COD vì COD không có bản ghi payments).")
ck("ck_payments_provider", "Nhà cung cấp cổng: PAYOS, VNPAY, MOMO, ZALOPAY.")
ck("ck_payments_status", "Trạng thái giao dịch: PENDING (chờ), SUCCEEDED (thành công), FAILED (thất bại), EXPIRED (hết hạn), CANCELLED (bị huỷ/thay thế).")
ck("ck_payments_amount_positive", "Số tiền thanh toán không âm (tên nói \"positive\" nhưng điều kiện là >= 0, cho phép 0).")
ck("ck_refunds_reason", "Lý do hoàn tiền: USER_CANCEL (khách huỷ), VENDOR_REJECT (HTX từ chối/huỷ), SLA_TIMEOUT (quá hạn xử lý), LATE_IPN_NO_STOCK (tiền về muộn khi đơn đã huỷ và hết hàng), DISPUTE_WON (khách thắng khiếu nại), PERISHABLE_DAMAGED (hàng tươi hỏng), GOODS_RETURNED (hàng đã trả), QUALITY_DISPUTE (khiếu nại chất lượng), RTO_RETURNED (hãng mang hàng không giao được về, DR-0057 A3).")
ck("ck_refunds_status", "Trạng thái hoàn tiền: PENDING, PROCESSING, SUCCEEDED, FAILED.")
ck("ck_refunds_destination_type", "Đích hoàn: ORIGINAL_PAYMENT (phương thức gốc), BANK_ACCOUNT (tài khoản ngân hàng khách cung cấp), PLATFORM_VOUCHER (voucher sàn).")
ck("ck_refunds_amount_positive", "Số tiền hoàn phải lớn hơn 0.")
ck("ck_refunds_scope", "Phạm vi hoàn chỉ là FULL hoặc PARTIAL.")
ck("ck_refunds_partial_sub_order", "Hoàn một phần luôn phải chỉ rõ đơn con (sub_order_id không NULL).")
ck("ck_refunds_allocation", "Cặp vendor_borne_minor và platform_borne_minor cùng NULL hoặc cùng có giá trị; nếu có thì mỗi phần ≥ 0 và cộng lại đúng bằng amount_minor; prorata_basis_minor nếu có phải ≥ amount_minor (không hoàn vượt giá trị cơ sở).")
ck("ck_refunds_partial_allocation", "Hoàn một phần bắt buộc có vendor_borne_minor và prorata_basis_minor (kéo theo platform_borne_minor nhờ ck_refunds_allocation).")
ck("ck_webhook_events_source", "Nguồn webhook chỉ là PAYOS, VNPAY, MOMO, ZALOPAY.")
ck("ck_webhook_events_status", "Trạng thái xử lý webhook: RECEIVED (đã nhận), PROCESSED (đã xử lý), FAILED (lỗi), IGNORED (bỏ qua).")
ck("ck_financial_ledger_entry_type", "Loại bút toán chỉ là một trong 10 giá trị: PAYMENT_IN_ESCROW (tiền khách vào quỹ tạm giữ), ESCROW_RELEASE_TO_VENDOR (giải ngân từ quỹ sang HTX), PLATFORM_COMMISSION (ghi nhận hoa hồng), VOUCHER_SUBSIDY (sàn tài trợ voucher), SHIPPING_CLEARING (kết chuyển phí vận chuyển), REFUND_OUT (hoàn tiền ra), PAYOUT_OUT (chi trả HTX), COD_COLLECTED_BY_CARRIER (hãng đã thu COD), CARRIER_RECONCILIATION_SETTLED (tất toán đối soát hãng), COD_ESCROW_ALLOCATED (chuyển COD đã đối soát vào quỹ tạm giữ).")
ck("ck_financial_ledger_direction", "Chiều chỉ là CREDIT hoặc DEBIT.")
ck("ck_financial_ledger_bucket", "Bucket chỉ là một trong 9 tài khoản: PLATFORM_ESCROW, VENDOR_PAYABLE, PLATFORM_REVENUE, PLATFORM_PROMOTION_EXPENSE, PLATFORM_SHIPPING_CLEARING, CUSTOMER_REFUND, CARRIER_RECEIVABLE, COD_CLEARING, PLATFORM_BANK.")
ck("ck_financial_ledger_amount_positive", "Số tiền bút toán phải lớn hơn 0 (chiều do direction quyết định, không dùng số âm).")
ck("ck_vendor_ledger_entry_type", "Loại bút toán sổ phụ: SALE, COMMISSION, SHIPPING_DEBT_WEIGHT, SHIPPING_DEBT_RETURN, REFUND, PAYOUT.")
ck("ck_vendor_ledger_direction", "Chiều chỉ là CREDIT hoặc DEBIT.")
ck("ck_vendor_ledger_amount_positive", "Số tiền bút toán phải lớn hơn 0.")
ck("ck_carrier_reconciliations_status", "Trạng thái bảng kê: DRAFT, MATCHED, DISCREPANCY, SETTLED.")
ck("ck_carrier_reconciliations_code", "Mã bảng kê không được rỗng hoặc toàn khoảng trắng.")
ck("ck_shipping_adjustments_status", "Trạng thái: PENDING, DEDUCTED, DISPUTED, WAIVED.")
ck("ck_shipping_adjustments_measures", "Cân nặng và kích thước (khai báo lẫn thực tế) không âm; kích thước NULL được coi là 0.")
ck("ck_shipping_adjustments_fees", "Cước khai báo và cước thực tế không âm, và adjustment_minor phải đúng bằng actual_fee_minor − declared_fee_minor.")
ck("ck_shipping_adjustments_resolution", "resolved_at và resolved_by_user_id cùng NULL hoặc cùng có; và dòng đã xử lý (resolved_at khác NULL) khi và chỉ khi status là DEDUCTED hoặc WAIVED.")
ck("ck_shipping_adjustments_dispute_note", "Khi status = DISPUTED, dispute_note phải có nội dung không rỗng.")
ck("ck_payout_batches_status", "Trạng thái kỳ: DRAFT, PENDING_APPROVAL, APPROVED, PAID, CANCELLED.")
ck("ck_payout_batches_period", "Ngày cuối kỳ không được trước ngày đầu kỳ.")
ck("ck_payout_batches_code", "Mã kỳ không rỗng.")
ck("ck_payout_batches_totals", "Số dòng và tổng thực chuyển không âm.")
ck("ck_payout_batches_lock_actor", "locked_at và locked_by_user_id cùng NULL hoặc cùng có (ai khoá thì phải có thời điểm).")
ck("ck_payout_batches_approval_actor", "approved_at và approved_by_user_id cùng NULL hoặc cùng có.")
ck("ck_payout_batches_approved_locked", "Kỳ APPROVED hoặc PAID phải đã có người duyệt và đã khoá số liệu.")
ck("ck_payout_batches_paid", "paid_at có giá trị khi và chỉ khi status = PAID.")
ck("ck_payout_items_status", "Trạng thái dòng: PENDING, APPROVED, PAID, FAILED, ON_HOLD.")
ck("ck_payout_items_amounts", "Số đơn, tổng gộp, hoa hồng, khấu trừ, thực chuyển không âm và net = gross − commission − deduction.")
ck("ck_payout_items_approval_actor", "approved_at và approved_by_user_id cùng NULL hoặc cùng có.")
ck("ck_payout_items_approved", "Dòng APPROVED hoặc PAID phải đã có approved_at và đủ ngân hàng, số tài khoản, chủ tài khoản thụ hưởng (không chi được nếu thiếu).")
ck("ck_payout_items_paid", "paid_at có giá trị khi và chỉ khi status = PAID.")
ck("ck_payout_items_paid_order", "Dòng PAID bắt buộc có mã lệnh chi (payment_order_code).")
ck("ck_payout_item_sub_orders_amount", "Số tiền thực nhận của đơn con không âm.")
ck("ck_banks_code", "Mã ngân hàng không rỗng.")
ck("ck_banks_name", "Tên đầy đủ không rỗng.")
ck("ck_banks_short_name", "Tên ngắn không rỗng.")
ck("ck_banks_sort_order", "Thứ tự hiển thị không âm.")
ck("ck_tax_exports_period_quarter", "Quý phải đúng định dạng 4 chữ số năm, dấu gạch, Q và số 1–4 (ví dụ 2026-Q3).")
ck("ck_tax_exports_format", "Định dạng chỉ là EXCEL (XML sẽ thêm bằng migration sau).")
ck("ck_tax_exports_status", "Trạng thái: PENDING, COMPLETED, FAILED.")
ck("ck_tax_exports_vendor_count", "Số HTX không âm.")
ck("ck_tax_exports_completed", "PENDING thì completed_at phải NULL; COMPLETED thì phải có completed_at và storage_key; FAILED thì phải có completed_at và error_message không rỗng.")
ck("ck_tax_validation_issues_period_quarter", "Quý đúng định dạng YYYY-Qn.")
ck("ck_tax_validation_issues_field", "Nhóm dữ liệu chỉ là TAX_ID, CCCD, BANK_ACCOUNT, ADDRESS.")
ck("ck_tax_validation_issues_code", "Mã lỗi phải bắt đầu bằng chữ in hoa A–Z, tiếp theo chỉ gồm chữ in hoa, chữ số, gạch dưới.")
ck("ck_tax_validation_issues_severity", "Mức độ chỉ là ERROR hoặc WARNING.")
ck("ck_tax_validation_issues_status", "Trạng thái chỉ là OPEN, RESOLVED, IGNORED.")
ck("ck_tax_validation_issues_resolution", "resolved_at và resolved_by_user_id cùng NULL hoặc cùng có; và resolved_at là NULL khi và chỉ khi status = OPEN.")
ck("ck_tax_validation_issues_ignore_note", "Khi bỏ qua (IGNORED) phải có resolution_note không rỗng.")

# ---------------------------------------------------------------- chỉ mục
def ix(name, text):
    IX[name] = text

ix("idx_orders_buyer_created_at", "Liệt kê đơn của một khách theo thời gian (màn \"đơn của tôi\").")
ix("idx_orders_status_expires_at", "Worker hết hạn quét đơn PENDING_PAYMENT có expires_at đã qua.")
ix("uq_orders_buyer_idempotency", "Chống đặt trùng: mỗi khoá idempotency chỉ dùng một lần cho mỗi khách.")
ix("uq_orders_numeric_order_code", "Đảm bảo mã số gửi cổng không trùng.")
ix("uq_orders_order_code", "Mã đơn hiển thị là duy nhất; tra đơn theo mã.")
ix("idx_sub_orders_buyer_id", "Tra đơn con theo khách (RLS customer).")
ix("idx_sub_orders_escrow_release", "Quét đơn theo trạng thái ký quỹ và mốc giải ngân.")
ix("idx_sub_orders_order_id", "Lấy các đơn con của một đơn cha.")
ix("idx_sub_orders_vendor_payout", "Màn tài chính HTX: đơn theo trạng thái chi trả.")
ix("idx_sub_orders_vendor_status", "Danh sách đơn của HTX theo trạng thái.")
ix("uq_sub_orders_code", "Mã đơn con là duy nhất.")
ix("uq_sub_orders_id_buyer", "Làm đích cho khoá ngoại ghép (id, buyer_id) từ bảng khác, đảm bảo bản ghi con cùng khách với đơn con (migration 0043).")
ix("uq_sub_orders_id_vendor", "Làm đích cho khoá ngoại ghép (id, vendor_id), chẳng hạn từ `shipping_adjustments` và `payout_item_sub_orders` (migration 0040).")
ix("idx_order_items_buyer_id", "Tra dòng hàng theo khách (RLS).")
ix("idx_order_items_order_id", "Lấy dòng hàng của đơn cha.")
ix("idx_order_items_sub_order_id", "Lấy dòng hàng của đơn con.")
ix("idx_order_items_vendor_id", "Tra dòng hàng theo HTX (RLS).")
ix("idx_order_state_history_order_id", "Dựng dòng thời gian của đơn cha theo thứ tự thời gian.")
ix("idx_order_state_history_sub_order_id", "Dựng dòng thời gian của đơn con.")
ix("idx_stock_reservations_order_id", "Tìm giữ chỗ của một đơn khi thanh toán/huỷ.")
ix("idx_stock_reservations_status_expires", "Quét giữ chỗ ACTIVE đã hết hạn.")
ix("idx_stock_reservations_variant_id", "Tra giữ chỗ theo biến thể.")
ix("idx_payments_buyer_id", "Tra thanh toán theo khách.")
ix("idx_payments_order_id", "Lấy các lượt thanh toán của đơn.")
ix("idx_payments_provider_txn", "Tra theo cổng và mã giao dịch phía cổng khi đối soát.")
ix("uq_payments_numeric_payment_code", "Mã số gửi cổng duy nhất để IPN tìm đúng bản ghi.")
ix("idx_refunds_buyer_id", "Tra hoàn tiền theo khách.")
ix("idx_refunds_order_id", "Tra hoàn tiền theo đơn.")
ix("idx_refunds_vendor_id", "Tra hoàn tiền theo HTX.")
ix("uq_refunds_refund_code", "Mã hoàn tiền duy nhất.")
ix("idx_webhook_events_order_id", "Tra sự kiện theo đơn.")
ix("idx_webhook_events_payment_id", "Tra sự kiện theo thanh toán.")
ix("uq_webhook_events_source_external_id", "Chống xử lý lặp sự kiện: mỗi (cổng, id sự kiện) một bản ghi.")
ix("idx_financial_ledger_bank_ref", "Đối chiếu bút toán với sao kê ngân hàng theo mã tham chiếu.")
ix("idx_financial_ledger_bucket_seq", "Tìm bút toán mới nhất của một bucket để lấy số dư trước.")
ix("idx_financial_ledger_order_id", "Lấy sổ cái của một đơn và kiểm tra tính toàn vẹn băm.")
ix("idx_financial_ledger_payment_id", "Lấy bút toán theo thanh toán.")
ix("uq_financial_ledger_dedupe_key", "Idempotency: không ghi hai lần cùng một nghiệp vụ.")
ix("uq_financial_ledger_entry_hash", "Mỗi giá trị băm chỉ xuất hiện một lần, hỗ trợ truy vết chuỗi.")
ix("uq_financial_ledger_sequence_no", "Số thứ tự duy nhất và tra theo thứ tự.")
ix("idx_vendor_ledger_sub_order_id", "Tra bút toán sổ phụ theo đơn con.")
ix("idx_vendor_ledger_vendor_seq", "Lấy bút toán và số dư mới nhất của một HTX.")
ix("uq_vendor_ledger_dedupe_key", "Idempotency của sổ phụ.")
ix("uq_vendor_ledger_sequence_no", "Số thứ tự duy nhất.")
ix("idx_carrier_reconciliations_carrier_status", "Lọc bảng kê theo hãng và trạng thái.")
ix("idx_carrier_reconciliations_settled_at", "Lọc/sắp theo ngày tất toán.")
ix("uq_carrier_reconciliations_code", "Mã bảng kê duy nhất.")
ix("idx_shipping_adjustments_created_by", "Hỗ trợ khoá ngoại created_by_user_id (tránh quét toàn bảng khi xoá/sửa user).")
ix("idx_shipping_adjustments_resolved_by", "Hỗ trợ khoá ngoại resolved_by_user_id, chỉ lập chỉ mục dòng đã có người xử lý.")
ix("idx_shipping_adjustments_status_created", "Hàng đợi xử lý của tài chính: theo trạng thái, mới nhất trước.")
ix("idx_shipping_adjustments_sub_order", "Tra chênh lệch theo đơn con.")
ix("idx_shipping_adjustments_vendor_status", "HTX xem chênh lệch của mình theo trạng thái.")
ix("uq_shipping_adjustments_shipment", "Mỗi vận đơn tối đa một bản ghi chênh lệch.")
ix("idx_payout_batches_approved_by", "Hỗ trợ khoá ngoại approved_by_user_id (chỉ dòng đã duyệt).")
ix("idx_payout_batches_created_by", "Hỗ trợ khoá ngoại created_by_user_id.")
ix("idx_payout_batches_locked_by", "Hỗ trợ khoá ngoại locked_by_user_id (chỉ dòng đã khoá).")
ix("idx_payout_batches_status", "Danh sách kỳ theo trạng thái và ngày cuối kỳ.")
ix("uq_payout_batches_code", "Mã kỳ duy nhất.")
ix("uq_payout_batches_live_period", "Không được có hai kỳ còn hiệu lực (khác CANCELLED) trùng đúng cùng khoảng ngày; kỳ đã huỷ không tính.")
ix("idx_payout_items_approved_by", "Hỗ trợ khoá ngoại approved_by_user_id (chỉ dòng đã duyệt).")
ix("idx_payout_items_batch_status", "Lấy dòng của kỳ theo trạng thái (đếm dòng chờ).")
ix("idx_payout_items_source_application", "Hỗ trợ khoá ngoại source_application_id (chỉ dòng có hồ sơ gốc).")
ix("idx_payout_items_vendor", "HTX xem lịch sử chi trả của mình.")
ix("uq_payout_items_batch_vendor", "Mỗi HTX chỉ một dòng trong một kỳ.")
ix("uq_payout_items_id_vendor", "Đích của khoá ngoại ghép (payout_item_id, vendor_id) từ `payout_item_sub_orders`.")
ix("uq_payout_items_payment_order_code", "Mã lệnh chi duy nhất khi đã có (chỉ xét dòng có mã).")
ix("idx_payout_item_sub_orders_vendor", "Hỗ trợ khoá ngoại vendor_id và RLS vendor.")
ix("uq_payout_item_sub_orders_sub_order", "Một đơn con chỉ được chi trả một lần trong toàn hệ thống.")
ix("idx_banks_public_order", "Danh sách ngân hàng đang hoạt động theo thứ tự hiển thị (chỉ bản ghi is_active = true).")
ix("uq_banks_code", "Mã ngân hàng duy nhất; seed upsert theo mã (đồng thời là ràng buộc UNIQUE).")
ix("idx_tax_exports_period", "Danh sách lần kết xuất theo quý, mới nhất trước.")
ix("idx_tax_exports_requested_by", "Hỗ trợ khoá ngoại requested_by_user_id.")
ix("idx_tax_validation_issues_period_status", "Lọc vấn đề theo quý và trạng thái (đếm OPEN).")
ix("idx_tax_validation_issues_resolved_by", "Hỗ trợ khoá ngoại resolved_by_user_id (chỉ dòng đã đóng).")
ix("idx_tax_validation_issues_vendor", "Tra vấn đề theo HTX.")
ix("uq_tax_validation_issues_open", "Chỉ cho một vấn đề OPEN cho mỗi (HTX, quý, nhóm, mã lỗi); vấn đề đã đóng không bị ràng buộc nên có thể phát sinh lại.")

# ---------------------------------------------------------------- ghi chú FK
FKN.update({
    "orders_buyer_id_fkey": "Không xoá được người dùng còn đơn hàng.",
    "orders_cart_id_fkey": "Xoá giỏ thì đơn vẫn còn, cart_id thành NULL (giỏ được dọn sau khi đặt).",
    "orders_applied_platform_voucher_id_fkey": "Xoá voucher sàn thì đơn giữ nguyên, tham chiếu thành NULL; mã vẫn còn ở cột snapshot.",
    "sub_orders_order_id_fkey": "Xoá đơn cha kéo theo xoá mọi đơn con.",
    "sub_orders_vendor_id_fkey": "Không xoá được HTX còn đơn con.",
    "sub_orders_buyer_id_fkey": "Không xoá được khách còn đơn con.",
    "sub_orders_vendor_voucher_id_fkey": "Xoá voucher HTX thì đơn con giữ nguyên, tham chiếu thành NULL.",
    "order_items_order_id_fkey": "Xoá đơn cha kéo theo xoá dòng hàng.",
    "order_items_sub_order_id_fkey": "Xoá đơn con kéo theo xoá dòng hàng.",
    "order_items_product_id_fkey": "Không xoá được sản phẩm đã từng được bán (đã có trong đơn).",
    "order_items_variant_id_fkey": "Không xoá được biến thể đã từng được bán.",
    "order_state_history_vendor_id_fkey": "Xoá HTX thì lịch sử vẫn còn, vendor_id thành NULL.",
    "order_state_history_order_id_fkey": "Xoá đơn cha thì lịch sử bị xoá theo.",
    "order_state_history_sub_order_id_fkey": "Xoá đơn con thì lịch sử bị xoá theo.",
    "stock_reservations_order_id_fkey": "Xoá đơn cha kéo theo xoá giữ chỗ.",
    "stock_reservations_sub_order_id_fkey": "Xoá đơn con kéo theo xoá giữ chỗ.",
    "stock_reservations_variant_id_fkey": "Không xoá được biến thể còn giữ chỗ.",
    "payments_order_id_fkey": "Xoá đơn cha kéo theo xoá thanh toán.",
    "refunds_order_id_fkey": "Đơn đã có hoàn tiền thì không xoá được (khác `payments` dùng CASCADE).",
    "refunds_sub_order_id_fkey": "Đơn con đã có hoàn tiền thì không xoá được.",
    "refunds_payment_id_fkey": "Thanh toán đã bị hoàn thì không xoá được.",
    "refunds_voucher_id_fkey": "Xoá voucher thì hoàn tiền giữ nguyên, voucher_id thành NULL.",
    "webhook_events_order_id_fkey": "Xoá đơn thì sự kiện webhook vẫn được giữ làm chứng cứ, order_id thành NULL.",
    "webhook_events_payment_id_fkey": "Xoá thanh toán thì sự kiện vẫn được giữ, payment_id thành NULL.",
    "financial_ledger_entries_webhook_event_id_fkey": "Không xoá được sự kiện webhook đã sinh bút toán.",
    "fk_shipping_adjustments_shipment_vendor": "Khoá ghép đảm bảo vận đơn thuộc đúng HTX ghi ở bản ghi này; không xoá được vận đơn đã có chênh lệch.",
    "fk_shipping_adjustments_sub_order_vendor": "Khoá ghép đảm bảo đơn con thuộc đúng HTX ghi ở bản ghi này.",
    "payout_items_batch_id_fkey": "Kỳ còn dòng thì không xoá được; khi huỷ kỳ mã xoá dòng trước (trigger cho phép admin xoá).",
    "payout_items_source_application_id_fkey": "Không xoá được hồ sơ HTX đã làm nguồn tài khoản thụ hưởng.",
    "fk_payout_item_sub_orders_item_vendor": "Khoá ghép: dòng chi trả và HTX của bản ghi phải khớp; không xoá được dòng chi trả còn chi tiết.",
    "fk_payout_item_sub_orders_sub_order_vendor": "Khoá ghép: đơn con và HTX của bản ghi phải khớp; không xoá được đơn con đã được chi.",
})

# ---------------------------------------------------------------- RLS
RLS_NOTE = "Role `boilerplate_owner` (chủ schema, chạy migration) luôn qua (`CURRENT_USER = 'boilerplate_owner'` → true). Với role `boilerplate_app`, chế độ truy cập lấy từ biến phiên `app.access_mode`."
def rls(t, using, check, who="boilerplate_app, boilerplate_owner"):
    RLS[t] = (using, check)

rls("orders", "admin: mọi dòng; customer: chỉ dòng có `buyer_id` = `app.user_id`; vendor/public: không thấy (HTX đọc qua `sub_orders`).", "giống USING.")
rls("sub_orders", "admin: mọi dòng; vendor: `vendor_id` = `app.vendor_id`; customer: `buyer_id` = `app.user_id`.", "giống USING.")
rls("order_items", "admin: mọi dòng; vendor: `vendor_id` = `app.vendor_id`; customer: `buyer_id` = `app.user_id`.", "chỉ admin hoặc customer (đúng khách); vendor chỉ đọc, không ghi.")
rls("order_state_history", "admin: mọi dòng; vendor: `vendor_id` = `app.vendor_id`; customer: `buyer_id` = `app.user_id`.", "giống USING (vendor được ghi lịch sử của mình).")
rls("stock_reservations", "admin: mọi dòng; vendor: `vendor_id` = `app.vendor_id`; customer: `buyer_id` = `app.user_id`.", "chỉ admin hoặc customer; vendor chỉ đọc.")
rls("payments", "admin: mọi dòng; customer: `buyer_id` = `app.user_id`; vendor không thấy.", "giống USING.")
rls("refunds", "admin: mọi dòng; vendor: `vendor_id` = `app.vendor_id`; customer: `buyer_id` = `app.user_id`.", "chỉ admin: ghi hoàn tiền phải qua chế độ admin (backend chạy `runAsAdmin`).")
rls("webhook_events", "chỉ admin (webhook xử lý qua `runAsAdmin`).", "giống USING.")
rls("financial_ledger_entries", "admin: mọi dòng; vendor: `vendor_id` = `app.vendor_id`; customer: `buyer_id` = `app.user_id`.", "chỉ admin: mọi bút toán mới phải ghi ở chế độ admin.")
rls("vendor_ledger_entries", "admin: mọi dòng; vendor: `vendor_id` = `app.vendor_id`.", "chỉ admin.")
rls("carrier_reconciliations", "chỉ admin. Policy chỉ áp cho role `boilerplate_app` (không liệt kê `boilerplate_owner`, nhưng biểu thức vẫn có nhánh owner).", "giống USING.")
rls("shipping_adjustments", "admin: mọi dòng; vendor: `vendor_id` = `app.vendor_id` (chỉ đọc bản ghi của mình).", "chỉ admin ghi.")
rls("payout_batches", "chỉ admin (bộ phận tài chính sàn).", "giống USING.")
rls("payout_items", "admin: mọi dòng; vendor: đọc dòng có `vendor_id` = `app.vendor_id`.", "chỉ admin ghi.")
rls("payout_item_sub_orders", "admin: mọi dòng; vendor: đọc dòng có `vendor_id` = `app.vendor_id`.", "chỉ admin ghi.")
rls("banks", "admin: mọi dòng; chế độ `public` hoặc `vendor`: chỉ dòng `is_active = true`. Policy chỉ áp cho role `boilerplate_app`, không có nhánh owner.", "chỉ admin được thêm/sửa.")
rls("tax_exports", "chỉ admin.", "giống USING.")
rls("tax_validation_issues", "chỉ admin.", "giống USING.")

TRG_NOTE = {
    "set_homepage_updated_at": "đặt `NEW.updated_at := statement_timestamp()` trước mỗi UPDATE (hàm dùng chung, tên cũ do tạo cho trang chủ).",
    "deny_non_admin_delete": "nếu role là `boilerplate_app` và `app.access_mode` khác `admin` thì RAISE EXCEPTION `only admin mode may delete from <bảng>` (insufficient_privilege); chỉ chế độ admin được xoá.",
}

# ---------------------------------------------------------------- helpers
def clean_sql(s):
    s = re.sub(r"::(?:text|bpchar|name|regclass|uuid)(\[\])?", "", s)
    s = s.replace("ARRAY[", "[")
    # bỏ ngoặc bao ngoài thừa: ((a)) -> a (chỉ đơn giản hoá nhẹ)
    s = re.sub(r"\(\(([^()]*)\)\)", r"(\1)", s)
    s = re.sub(r"\(\(([^()]*)\)\)", r"(\1)", s)
    return s

def esc(s):
    return str(s).replace("|", "\\|").replace("\n", " ")

def short_type(t):
    return {"timestamp with time zone": "timestamptz", "character(3)": "char(3)"}.get(t, t)

def clean_default(d):
    if d is None:
        return "—"
    d = re.sub(r"::(?:text|bpchar|regclass)", "", d)
    return f"`{d}`"

ACT = {"a": "NO ACTION", "r": "RESTRICT", "c": "CASCADE", "n": "SET NULL", "d": "SET DEFAULT", " ": ""}

def build_table(idx, t):
    tb = catalog[t]
    cols = tb["columns"]
    cons = tb["constraints"] or []
    colnames = [c["name"] for c in cols]
    # kiểm đủ ý nghĩa
    missing = [c for c in colnames if c not in COL[t]]
    extra = [c for c in COL[t] if c not in colnames]
    if missing or extra:
        sys.exit(f"{t}: thiếu ý nghĩa {missing}, thừa {extra}")
    pk = next((k for k in cons if k["type"] == "p"), None)
    pkcols = set(pk["cols"]) if pk else set()
    uqs = [k for k in cons if k["type"] == "u"]
    uqidx = [i for i in tb["indexes"] if "CREATE UNIQUE INDEX" in i["def"] and not i["name"].endswith("_pkey")]
    fks = [k for k in cons if k["type"] == "f"]
    cks = [k for k in cons if k["type"] == "c"]
    byname = {c["name"]: c for c in cols}

    # ràng buộc theo cột
    def col_cons(cn):
        out = []
        if cn in pkcols:
            out.append("PK" + (" (ghép)" if len(pkcols) > 1 else ""))
        for k in fks:
            if cn in k["cols"]:
                if len(k["cols"]) == 1:
                    out.append(f"FK → {k['ref_table']}.{k['ref_cols'][0]}")
                else:
                    out.append(f"FK ghép → {k['ref_table']}({', '.join(k['ref_cols'])})")
        for i in uqidx:
            m = re.search(r"\(([^)]*)\)", i["def"])
            cl = [x.strip() for x in m.group(1).split(",")]
            partial = " WHERE " in i["def"]
            if cn in cl:
                if len(cl) == 1 and not partial:
                    out.append("UQ")
                elif partial:
                    out.append(f"UQ một phần ({', '.join(cl)})")
                else:
                    out.append(f"UQ ghép ({', '.join(cl)})")
        for k in cks:
            if cn in k["cols"]:
                out.append(f"CHECK `{k['name']}`")
        return "; ".join(out) if out else "—"

    L = []
    L.append(f"### 3.{idx} `{t}` — {TBL[t]['vn']}\n")
    L.append(f"**Mục đích.** {TBL[t]['purpose']}\n")
    L.append(f"**Module sở hữu.** {TBL[t]['module']}\n")
    L.append(f"**Vòng đời bản ghi.** {TBL[t]['life']}\n")
    L.append(f"**Số cột:** {len(cols)}.\n")
    L.append("**Các cột**\n")
    L.append("| # | Cột | Kiểu | NULL | Mặc định | Ràng buộc (PK/FK/UQ/CHECK) | Ý nghĩa |")
    L.append("|---|-----|------|------|----------|----------------------------|---------|")
    for n, c in enumerate(cols, 1):
        L.append(
            f"| {n} | `{c['name']}` | `{short_type(c['type'])}` | {'NOT NULL' if c['not_null'] else 'NULL'} | {clean_default(c['default'])} | {esc(col_cons(c['name']))} | {esc(COL[t][c['name']])} |"
        )
    L.append("")

    # FK
    L.append("**Khoá ngoại**\n")
    if fks:
        L.append("| Cột | Tham chiếu | Bắt buộc? | ON DELETE | ON UPDATE | Bản số | Giải thích (khi cha bị xoá, bản ghi con ra sao) |")
        L.append("|-----|------------|-----------|-----------|-----------|--------|------------------------------------------------|")
        for k in sorted(fks, key=lambda k: colnames.index(k["cols"][0])):
            nn = all(byname[c]["not_null"] for c in k["cols"])
            # 1-1 nếu tập cột FK trùng PK hoặc có unique index chỉ trên các cột đó
            is11 = set(k["cols"]) == pkcols
            for i in uqidx:
                m = re.search(r"\(([^)]*)\)", i["def"])
                cl = [x.strip() for x in m.group(1).split(",")]
                if set(cl) <= set(k["cols"]) and " WHERE " not in i["def"]:
                    is11 = True
            if is11:
                card = "1–1" if nn else "1–(0..1)"
            else:
                card = "n–1" if nn else "n–(0..1)"
            if len(k["cols"]) > 1:
                card += " (ghép)"
            ref = f"`{k['ref_table']}`({', '.join(k['ref_cols'])})"
            if k["ref_table"] not in GROUP_SET:
                ref += " (bảng ngoài nhóm)"
            note = FKN.get(k["name"])
            dflt = {
                "r": "Chặn xoá cha khi còn bản ghi con tham chiếu.",
                "a": "Chặn xoá cha khi còn bản ghi con tham chiếu.",
                "c": "Xoá cha kéo theo xoá bản ghi con.",
                "n": "Xoá cha thì cột này của con thành NULL, bản ghi con vẫn còn.",
            }[k["on_delete"]]
            expl = f"{dflt} {note}" if note and note not in dflt else dflt
            L.append(
                f"| {', '.join('`'+c+'`' for c in k['cols'])} | {ref} | {'Bắt buộc' if nn else 'Tuỳ chọn'} | {ACT[k['on_delete']]} | {ACT[k['on_update']]} | {card} | {esc(expl)} |"
            )
        L.append("")
        L.append("Tên ràng buộc: " + ", ".join(f"`{k['name']}`" for k in sorted(fks, key=lambda k: colnames.index(k["cols"][0]))) + ".\n")
    else:
        L.append("Bảng không có khoá ngoại.\n")
    # cột uuid giống FK nhưng không có FK
    nofk = [c for c in colnames if c.endswith("_id") and c != "id" and not any(c in k["cols"] for k in fks)]
    if nofk:
        L.append("Cột `*_id` không có khoá ngoại ở mức DB: " + ", ".join(f"`{c}`" for c in nofk) + ".\n")

    # CHECK
    L.append("**Ràng buộc CHECK**\n")
    if cks:
        L.append("| Tên | Biểu thức | Ý nghĩa |")
        L.append("|-----|-----------|---------|")
        for k in sorted(cks, key=lambda k: k["name"]):
            if k["name"] not in CK:
                sys.exit(f"thiếu CHECK {k['name']}")
            L.append(f"| `{k['name']}` | `{esc(clean_sql(k['def']))}` | {esc(CK[k['name']])} |")
        L.append("")
    else:
        L.append("Không có.\n")

    # Index
    L.append("**Chỉ mục và UNIQUE**\n")
    L.append("| Tên | Cột | Loại | Mục đích |")
    L.append("|-----|-----|------|----------|")
    for i in sorted(tb["indexes"], key=lambda i: (not i["name"].endswith("_pkey"), i["name"])):
        d = i["def"]
        m = re.search(r"USING (\w+) \(([^)]*)\)(?: WHERE (.*))?$", d)
        method, cl, where = m.group(1), m.group(2), m.group(3)
        kind = "unique" if "CREATE UNIQUE" in d else method
        if kind == "unique" and method != "btree":
            kind = f"unique {method}"
        if where:
            kind += f", partial (WHERE {clean_sql(where)})"
        if i["name"].endswith("_pkey"):
            purpose = "Chỉ mục của khoá chính."
        else:
            if i["name"] not in IX:
                sys.exit(f"thiếu chỉ mục {i['name']}")
            purpose = IX[i["name"]]
        L.append(f"| `{i['name']}` | {esc(cl)} | {esc(kind)} | {esc(purpose)} |")
    L.append("")
    extra_uq = [k for k in uqs]
    if extra_uq:
        L.append("Ràng buộc UNIQUE khai báo: " + ", ".join(f"`{k['name']}` ({', '.join(k['cols'])})" for k in extra_uq) + ".\n")

    # RLS
    L.append("**RLS (Row Level Security)**\n")
    L.append(f"ENABLE ROW LEVEL SECURITY: {'có' if tb['rls'] else 'không'}; FORCE ROW LEVEL SECURITY: {'có' if tb['force_rls'] else 'không'}.\n")
    L.append("| Tên policy | Lệnh | Vai trò | Quy tắc (USING: được đọc/sửa/xoá dòng nào) | WITH CHECK (được ghi dòng nào) |")
    L.append("|------------|------|---------|---------------------------------------------|---------------------------------|")
    for p in tb["policies"]:
        u, ckk = RLS[t]
        L.append(f"| `{p['name']}` | {p['cmd']} | {', '.join(p['roles'])} | {esc(u)} | {esc(ckk)} |")
    L.append("")
    L.append(RLS_NOTE + "\n")

    # Triggers
    L.append("**Triggers**\n")
    trs = tb["triggers"] or []
    if trs:
        L.append("| Tên | Thời điểm | Hàm | Tác dụng |")
        L.append("|-----|-----------|-----|----------|")
        for tr in trs:
            m = re.search(r"(BEFORE|AFTER) (\w+) ON .* EXECUTE FUNCTION (\w+)\(\)", tr["def"])
            L.append(f"| `{tr['name']}` | {m.group(1)} {m.group(2)}, mỗi dòng | `{m.group(3)}()` | {esc(TRG_NOTE[m.group(3)])} |")
        L.append("")
    else:
        L.append("Không có trigger.\n")
    return "\n".join(L), len(cols)


# ---------------------------------------------------------------- văn bản chung
TITLE = group["title"]
# thêm đặc tả riêng cho sổ cái (chuỗi băm) vào sau bảng financial_ledger_entries
HASH_SECTION = """
**Cách các bút toán nối với nhau thành chuỗi băm (hash chain).** Mã nguồn: `FinancialLedgerService.appendFinancialEntry` và `computeEntryHash` trong `financial-ledger.service.ts`.

1. Trong một transaction, hàm lấy khoá tư vấn toàn cục `pg_advisory_xact_lock(2026101701)`, nên mọi lần ghi sổ cái tài chính được tuần tự hoá trên toàn hệ thống. Trước đó nó tra `dedupe_key`: nếu đã có bút toán cùng khoá thì trả bút toán cũ, không ghi thêm.
2. Lấy bút toán có `sequence_no` lớn nhất của toàn bảng (không phân biệt bucket hay đơn hàng). `prev_entry_hash` của bút toán mới bằng `entry_hash` của bút toán đó; nếu bảng còn trống thì dùng giá trị gốc là chuỗi 64 ký tự `0`. Nghĩa là chuỗi băm là một chuỗi duy nhất, tuyến tính, chung cho mọi bucket.
3. Số dư: lấy `balance_after_minor` của bút toán mới nhất cùng `account_bucket` làm `balance_before_minor` (0 nếu chưa có); `balance_after_minor` = `balance_before_minor` + `amount_minor` nếu CREDIT, trừ nếu DEBIT.
4. Mã giao dịch `transaction_ref` = `TXN-` + ngày UTC (YYYYMMDD) + `-` + (sequence_no lớn nhất hiện có + 1) đệm đủ 6 chữ số.
5. `entry_hash` = SHA-256 (UTF-8, ghi hex 64 ký tự) của chuỗi nối bằng dấu `|` theo đúng thứ tự: `transaction_ref | entry_type | direction | account_bucket | amount_minor | balance_before_minor | balance_after_minor | order_id (hoặc rỗng) | payment_id (hoặc rỗng) | dedupe_key | prev_entry_hash`. Các cột khác (sub_order_id, vendor_id, buyer_id, description, occurred_at...) không nằm trong băm.
6. Kiểm tra toàn vẹn: `getOrderLedgerEntriesWithIntegrityCheck` lấy các bút toán của một đơn theo `sequence_no`, tính lại băm từ chính các cột đã lưu và so với `entry_hash`; nếu có dòng nào lệch thì `allHashesValid = false`. Hàm này chỉ kiểm từng dòng có khớp băm của chính nó không, chưa đi so `prev_entry_hash` của dòng sau với `entry_hash` của dòng trước, và chỉ xét các dòng của một đơn. Việc dò toàn chuỗi chưa thấy trong mã nguồn.

Tính bất biến: không có mã nào UPDATE hoặc DELETE bảng này, và nếu một dòng bị sửa tay thì băm sẽ không còn khớp. Tuy vậy cơ sở dữ liệu không có trigger hay REVOKE cấm sửa (xem `apps/api/src/core/database/sql/99-grants.sql`), nên "append-only" là quy ước của ứng dụng cộng với băm để phát hiện, chưa phải cưỡng chế ở DB.

**Bút toán điển hình theo nghiệp vụ** (mỗi dòng là một hàng của bảng; tên bucket và chiều đúng như mã):

| Nghiệp vụ | Bút toán |
|-----------|----------|
| Khách trả tiền thành công qua cổng | CREDIT `PLATFORM_ESCROW` (PAYMENT_IN_ESCROW) |
| Chi trả đơn con cho HTX (khi duyệt chi) | DEBIT `PLATFORM_ESCROW` (ESCROW_RELEASE_TO_VENDOR) bằng payable; CREDIT `PLATFORM_PROMOTION_EXPENSE` (VOUCHER_SUBSIDY) nếu có giảm giá sàn; CREDIT `VENDOR_PAYABLE` bằng vendor_net_earning; CREDIT `PLATFORM_REVENUE` bằng hoa hồng (PLATFORM_COMMISSION); CREDIT `PLATFORM_SHIPPING_CLEARING` bằng phí vận chuyển (SHIPPING_CLEARING); sau đó DEBIT `VENDOR_PAYABLE` và CREDIT `PLATFORM_BANK` (PAYOUT_OUT) |
| Hoàn tiền cho khách | DEBIT `PLATFORM_ESCROW` và CREDIT `CUSTOMER_REFUND` (REFUND_OUT) |
| COD: hãng thu tiền | DEBIT `CARRIER_RECEIVABLE` và CREDIT `COD_CLEARING` (COD_COLLECTED_BY_CARRIER) |
| COD: tất toán bảng kê | DEBIT `PLATFORM_BANK`, DEBIT `PLATFORM_SHIPPING_CLEARING` (cước hãng khấu trừ), CREDIT `CARRIER_RECEIVABLE` (CARRIER_RECONCILIATION_SETTLED / SHIPPING_CLEARING); từng đơn: DEBIT `COD_CLEARING` và CREDIT `PLATFORM_ESCROW` (COD_ESCROW_ALLOCATED) |
"""

OVERVIEW = """
## 2. Tổng quan quan hệ

Trục chính của nhóm là chuỗi **đơn hàng cha → đơn con → dòng hàng**. Một `orders` có nhiều (1–n) `sub_orders` (mỗi Hợp tác xã một đơn con) và mỗi `sub_orders` có nhiều `order_items`. Các bảng `order_items`, `stock_reservations` và `order_state_history` cũng mang luôn `order_id` của đơn cha và `vendor_id`, `buyer_id` để Row Level Security lọc được mà không phải nối bảng. Quan hệ từ đơn cha xuống đơn con, dòng hàng, giữ chỗ, lịch sử và thanh toán đều CASCADE; mọi quan hệ tới `users`, `vendors`, `products`, `product_variants` đều RESTRICT.

Về thanh toán: một `orders` có 0..n `payments` (đơn COD không có; mỗi lần đổi phương thức sinh thêm một bản ghi và bản cũ thành CANCELLED). Cổng gọi IPN về được lưu ở `webhook_events` (n–1 tới `payments` và `orders`, nullable, khi cha bị xoá thì đặt NULL để giữ chứng cứ). `refunds` tham chiếu `orders` (bắt buộc), `sub_orders` và `payments` (tuỳ chọn), tối đa một yêu cầu cho mỗi đơn con.

Về sổ cái: `financial_ledger_entries` là sổ cái toàn sàn, mỗi dòng tuỳ chọn trỏ tới `orders`, `sub_orders`, `payments`, `vendors`, `users`, `webhook_events` (mọi FK đều RESTRICT, nên không thể xoá dữ liệu đã có bút toán); `refund_id` không có FK. `vendor_ledger_entries` là sổ phụ theo `vendors`, tuỳ chọn trỏ `orders`/`sub_orders`. Hai sổ này chỉ nối với bảng khác bằng khoá ngoại một chiều (không bảng nào trỏ ngược vào sổ cái).

Về đối soát và chi trả: `carrier_reconciliations` không có khoá ngoại ra; bảng `shipments` (ngoài nhóm) trỏ vào nó qua `reconciliation_id`, nghĩa là một bảng kê có nhiều vận đơn. `shipping_adjustments` có quan hệ 1–1 với `shipments` (khoá ghép shipment_id + vendor_id) và n–1 với `sub_orders`. `payout_batches` (1) – (n) `payout_items` (mỗi HTX một dòng trong một kỳ) – (n) `payout_item_sub_orders` – (1) `sub_orders` (mỗi đơn con chỉ nằm trong tối đa một dòng chi trả). Hai khoá ngoại ghép (cùng `vendor_id`) buộc dòng chi trả, đơn con và chi tiết thuộc cùng một HTX. `banks` là danh mục tra cứu, hiện chỉ được đọc theo `code` bởi hồ sơ/tài khoản nhận tiền (bảng ngoài nhóm), không có FK vào nhóm này. `tax_exports` (trỏ `users`) và `tax_validation_issues` (trỏ `vendors`, `users`) **không có khoá ngoại với nhau**; chúng chỉ cùng chia sẻ khái niệm quý `period_quarter`.

**Dòng tiền từ đặt hàng tới chi trả.**

1. Khách đặt hàng: `orders` (tổng tiền) và `sub_orders` (số phải trả, hoa hồng 8% và thu nhập ròng từng HTX) được tính xong ngay lúc tạo; kho bị trừ và ghi vào `stock_reservations`.
2. Thanh toán trước: cổng báo thành công qua `webhook_events`, `payments` thành SUCCEEDED, tiền vào quỹ tạm giữ bằng bút toán CREDIT `PLATFORM_ESCROW` trong `financial_ledger_entries`. COD: hãng thu hộ, ghi DEBIT `CARRIER_RECEIVABLE` / CREDIT `COD_CLEARING`; khi tất toán `carrier_reconciliations` mới chuyển sang escrow.
3. Giao hàng xong và qua 4 cổng (đã giao, dòng tiền xác thực, giữ 72 giờ hoặc khách đã xác nhận, không bị đóng băng khiếu nại), `sub_orders.payout_status` thành ELIGIBLE.
4. Kế toán lập `payout_batches`, các đơn con vào `payout_items` và `payout_item_sub_orders` (payout_status PROCESSING), khoá số liệu, duyệt chi: mỗi đơn con ghi bút toán giải ngân (escrow → `VENDOR_PAYABLE`, hoa hồng → `PLATFORM_REVENUE`, rồi chi từ `PLATFORM_BANK`) vào `financial_ledger_entries` và SALE/COMMISSION/PAYOUT vào `vendor_ledger_entries`; `sub_orders` thành PAID/RELEASED.
5. Nhánh phụ: hoàn tiền (`refunds`) trừ vào escrow; chênh lệch cước (`shipping_adjustments`) và nợ cước chuyển hoàn ghi nợ vào sổ phụ HTX; kiểm tra dữ liệu thuế (`tax_validation_issues`) chạy theo quý trước khi kết xuất `tax_exports`.
"""

CONVENTIONS = """
## 4. Quy ước chung

- **Khoá chính uuid.** Hầu hết các bảng dùng `id uuid` mặc định `gen_random_uuid()`; ngoại lệ là `payout_item_sub_orders` dùng khoá chính ghép (payout_item_id, sub_order_id). Các cột `sequence_no` của hai sổ cái là `bigint` lấy từ sequence (bigserial) và là thứ tự nghiệp vụ, không phải khoá chính.
- **Thời gian.** Mọi mốc thời gian là `timestamptz` (timestamp with time zone), lưu UTC; `created_at` mặc định `now()`. Cột ngày thuần (`payout_batches.period_start`, `period_end`) là `date`, hiểu theo giờ Việt Nam (UTC+7). `updated_at` có trigger tự gán ở `shipping_adjustments`, `payout_batches`, `payout_items`, `banks`, `tax_validation_issues`; các bảng còn lại do ứng dụng gán.
- **Tiền `*_minor`.** Mọi số tiền là `bigint` đơn vị nhỏ nhất của tiền tệ. Tiền tệ duy nhất là VND (đơn vị nhỏ nhất là 1 đồng), nên `120000` nghĩa là 120.000 ₫, không có phần thập phân. Phép chia (hoa hồng, chia tỷ lệ voucher) luôn làm tròn xuống (`floor`). Hầu hết bảng có CHECK không âm; riêng bảng sổ cái số tiền phải > 0 và chiều CREDIT/DEBIT quyết định dấu. Cột tiền tệ: `currency` (text, mặc định `'VND'`) ở `orders`, `payments`, `financial_ledger_entries` và `currency_code` (char(3), mặc định `'VND'`) ở `shipping_adjustments`, `payout_batches`, `payout_items`.
- **Tỷ lệ `*_bps`.** `commission_rate_bps` tính theo điểm cơ bản (1 bps = 0,01%; 800 = 8%).
- **Enum bằng text + CHECK.** Không dùng kiểu enum của Postgres. Mỗi tập giá trị là cột `text` kèm CHECK `col IN (...)`; thêm giá trị cần migration. Kiểu union tương ứng ở các file Drizzle (`OrderStatus`, `SubOrderStatus`, `PaymentStatus`, ...) giữ cho TypeScript đồng bộ.
- **jsonb.** Dùng cho ảnh chụp dữ liệu (`delivery_address_snapshot`, `bank_transfer_snapshot`, `statement_counterparty`, `refund_bank_snapshot`, `counterparty_snapshot`), phản hồi/payload gốc (`raw_init_response`, `webhook_events.payload`) và siêu dữ liệu (`metadata`). Không có CHECK cấu trúc ở DB; hình dạng nằm ở kiểu TypeScript.
- **Snapshot thay vì tham chiếu sống.** Giá, tên sản phẩm, địa chỉ giao, tài khoản thụ hưởng, mã voucher được chép vào bản ghi tại thời điểm giao dịch để chứng từ không đổi khi dữ liệu gốc sửa.
- **Idempotency.** `orders` (buyer_id, idempotency_key), `webhook_events` (source, external_event_id), cả hai sổ cái (`dedupe_key`) và `uq_payout_item_sub_orders_sub_order` đảm bảo thao tác lặp không tạo bản ghi/bút toán hai lần.
- **Sổ cái append-only.** `financial_ledger_entries` và `vendor_ledger_entries` chỉ INSERT; sửa sai bằng bút toán đảo. `financial_ledger_entries` thêm chuỗi băm SHA-256 tuyến tính. Tính chất này là quy ước của ứng dụng, chưa có trigger/REVOKE ở DB.
- **Tên ràng buộc.** `ck_<bảng>_<tên>` cho CHECK, `uq_<bảng>_<tên>` cho UNIQUE INDEX, `idx_<bảng>_<tên>` cho chỉ mục thường, `<bảng>_<cột>_fkey` hoặc `fk_<bảng>_<tên>` cho khoá ngoại.
- **RLS.** Cả 18 bảng đều ENABLE và FORCE ROW LEVEL SECURITY; một policy `<bảng>_access_policy` (FOR ALL) dựa vào biến phiên `app.access_mode` (`admin`, `vendor`, `customer`, `public`) cùng `app.vendor_id`, `app.user_id`. Phần ghi (WITH CHECK) của hầu hết bảng tài chính chỉ cho admin, nên mọi ghi tài chính đi qua `TransactionManager.runAsAdmin`.
- **Quy ước xoá.** RESTRICT là mặc định (dữ liệu tài chính không bị xoá lan); CASCADE chỉ dùng từ đơn cha/đơn con xuống dòng hàng, giữ chỗ, lịch sử, thanh toán; SET NULL dùng cho tham chiếu phụ (voucher, giỏ, webhook).
"""


def build_diff(per_table_counts):
    return f"""
## 5. Điều chỉnh so với bản cũ

Bản cũ của tài liệu này dựng sơ đồ Mermaid thủ công với mỗi bảng chỉ liệt kê vài cột và không có phần từ điển dữ liệu. Đối chiếu với `reports/schema/schema-catalog.json` (nhóm này có {sum(per_table_counts.values())} cột trong {len(per_table_counts)} bảng) cho thấy các sai khác sau, đã sửa trong bản này:

| Bảng / chủ đề | Bản cũ ghi | Thực tế trong schema |
|---------------|-----------|----------------------|
| `banks` | `code` là PK, có cột `bin`. | PK là `id uuid`; `code` là UNIQUE (`uq_banks_code`). Không có cột `bin`. Có `name`, `short_name`, `sort_order`, `is_active`, `created_at`, `updated_at`. |
| `shipping_adjustments` | Cột `delta_minor`; không có shipment/sub_order. | Cột là `adjustment_minor` (= actual_fee_minor − declared_fee_minor). Có `shipment_id` (UNIQUE, khoá ghép tới `shipments`), `sub_order_id` (khoá ghép tới `sub_orders`), `vendor_id`, các cột cân nặng/kích thước/cước khai báo và thực tế, người xử lý, v.v. (23 cột). |
| `payout_batches` | `created_by`, `total_amount_minor`. | `created_by_user_id`, `total_net_minor`; thêm `batch_code`, `period_start/end`, `item_count`, `locked_*`, `approved_*`, `paid_at`, `note`... (17 cột). |
| `payout_item_sub_orders` | `id` PK, `payout_item_id` và `sub_order_id` không phải FK. | Không có cột `id`; PK ghép (`payout_item_id`, `sub_order_id`); `sub_order_id` UNIQUE; hai khoá ngoại ghép cùng `vendor_id` tới `payout_items` và `sub_orders`; chỉ 5 cột. |
| `tax_exports` | `generated_by`; quan hệ `tax_exports ||--o{{ tax_validation_issues`. | Cột là `requested_by_user_id`. Hai bảng không có khoá ngoại với nhau. Chưa có mã nào ghi vào `tax_exports` (file xuất được trả trực tiếp, ghi nhận bằng `audit_logs`). |
| `carrier_reconciliations` | Chỉ `carrier_code`, `status`, `total_cod_minor`. | Cột tiền là `total_cod_collected_minor`, `total_shipping_fee_deducted_minor`, `net_expected_payout_minor`, `actual_received_amount_minor`, `discrepancy_amount_minor`, cùng `reconciliation_code`, `bank_transfer_reference`, `settled_at`... (15 cột). |
| Sổ cái `financial_ledger_entries` | Mô tả chuỗi băm là `prev_hash` → `entry_hash`, như là kế toán kép bất biến. | Cột là `prev_entry_hash`. Chuỗi băm là một chuỗi tuyến tính trên toàn bảng theo `sequence_no`, không theo bucket hay đơn hàng. Bất biến do ứng dụng giữ; DB không có trigger/REVOKE chặn UPDATE/DELETE. Băm không bao gồm mọi cột (xem mục 3.9). |
| Sổ phụ `vendor_ledger_entries` | Gộp cùng nhóm "hash chain". | Không có cột băm; chỉ có `sequence_no`, `dedupe_key` và số dư trước/sau theo từng HTX. |
| `refunds` | Chỉ mô tả "hoàn toàn phần hoặc một phần". | Có phân bổ chịu phí giữa HTX và sàn (`prorata_basis_minor`, `vendor_borne_minor`, `platform_borne_minor`) kèm 8 CHECK; đích hoàn (`refund_destination_type`), voucher, ảnh chụp tài khoản nhận; `SUCCEEDED` hiện chỉ là bút toán sổ cái. |
| `payout_items` | Chỉ nêu "gom sub_orders ELIGIBLE". | Lấy đơn con có `payout_status` HOLDING hoặc ELIGIBLE đã qua điều kiện (đã giao, 72 giờ hoặc khách xác nhận, COD đã đối soát, không có hoàn tiền mở); mã `APPROVED`/`FAILED` có trong CHECK nhưng chưa được ghi; `deduction_amount_minor` luôn 0. |
| Quan hệ thiếu trong sơ đồ cũ | Thiếu nhiều cạnh. | Bổ sung: `webhook_events` → `orders`; sổ cái → `payments`, `vendors`, `users`, `webhook_events`; `refunds` → `payments`, `platform_vouchers`; `orders`/`sub_orders` → voucher; `payout_items` → `vendor_applications`; các khoá ngoại tới `users` cho người duyệt, khoá, tạo. `refund_id` ở hai sổ cái không có khoá ngoại. |
| Tên Nghị định 91 | "Thuế NĐ 91" được gắn vào cả nhóm. | Mã nguồn chỉ dựa vào Nghị định 91/2022/NĐ-CP ở mức đặc tả nghiệp vụ; trong code các bảng chỉ tên `tax_*` và tỷ lệ khấu trừ hộ kinh doanh (VAT 1%, TNCN 0,5% = 100 và 50 bps, `HOUSEHOLD_VAT_BPS`, `HOUSEHOLD_PIT_BPS`) là hằng số chờ kế toán xác nhận (`TODO(plan10-finance-tax-rates)`). |

Điểm cần nhắc người đọc khi dùng từ điển này cho báo cáo: (1) vài giá trị CHECK được khai báo nhưng chưa có mã nào ghi (`payout_items.status` APPROVED/FAILED, `carrier_reconciliations.status` DRAFT/DISCREPANCY, `webhook_events.status` IGNORED, `sub_orders.cancel_initiator` SYSTEM_SLA/ADMIN, `sub_orders.payout_status` ON_HOLD); (2) `tax_exports` chưa có dữ liệu; (3) các số liệu trạng thái SUCCEEDED của `refunds` chưa phản ánh tiền thật chuyển ra.
"""


def main():
    out = []
    out.append(f"# {CODE}: {TITLE}\n")
    out.append(f"- **Mã sơ đồ:** {CODE}")
    out.append("- **Nhóm:** Cơ sở dữ liệu và ERD (Database), ERD 3")
    out.append(f"- **Số lượng bảng:** {len(TABLES)} bảng ({', '.join('`'+t+'`' for t in TABLES)})")
    out.append("- **Nguồn:** `reports/schema/schema-catalog.json` (dump từ PostgreSQL đã chạy đủ migration; kiểu dữ liệu, giá trị mặc định, khoá, CHECK, chỉ mục, RLS, trigger lấy nguyên từ đây); các file Drizzle `apps/api/src/core/database/schema/` (`orders.ts`, `sub-orders.ts`, `order-items.ts`, `order-state-history.ts`, `stock-reservations.ts`, `payments.ts`, `refunds.ts`, `webhook-events.ts`, `financial-ledger-entries.ts`, `vendor-ledger-entries.ts`, `carrier-reconciliations.ts`, `shipping-adjustments.ts`, `payout-batches.ts`, `tax-exports.ts`, `banks.ts`); mã `apps/api/src/modules/` (checkout, payments, logistics, admin-finance, vendor-finance); `docs/feature/order-lifecycle.md`; `docs/ai/decisions` (DR-0003, 0052, 0053, 0057).")
    out.append("- **Cách tạo:** bảng cơ học do `reports/tools/dict/gen_dict_SD-32.py` sinh từ catalog; cột \"Ý nghĩa\" đối chiếu từ mã nguồn, chỗ nào không suy ra được ghi \"chưa rõ trong mã nguồn\".\n")
    out.append("---\n")
    out.append("## 1. Sơ đồ\n")
    out.append(f"![ERD 3: {TITLE}](../image/{CODE}.png)\n")
    out.append(f"*Hình {CODE}. Sơ đồ thực thể kết hợp (ERD 3) {len(TABLES)} bảng: đơn hàng, kho, thanh toán, sổ cái, đối soát, chi trả và thuế.*  ")
    out.append(f"*Nguồn: sinh từ schema thực tế (`schema-catalog.json`). File nguồn drawio: [{CODE}.drawio](../drawio/{CODE}.drawio).*\n")
    out.append("**Cách đọc sơ đồ.**\n")
    out.append("- Mỗi hộp là một bảng; trong hộp, cột có nhãn `PK` là khoá chính, `FK` là khoá ngoại, `UQ` là có ràng buộc duy nhất. Dấu `?` sau tên cột nghĩa là cột cho phép NULL.")
    out.append("- Đường nối có chân chim (`─<`) thể hiện khoá ngoại **bắt buộc** (NOT NULL): mỗi bản ghi phía chân chim phải có đúng một bản ghi cha. Đường có vòng tròn trước chân chim (`─o<`) là khoá ngoại **tuỳ chọn** (cột nullable): bản ghi con có thể không có cha.")
    out.append("- Hộp nét đứt màu xám là bảng thuộc sơ đồ khác (ví dụ `users`, `vendors`, `products`, `shipments`), chỉ hiện để thấy hướng tham chiếu, cột của chúng xem ở sơ đồ tương ứng.")
    out.append("- Chi tiết kiểu dữ liệu, giá trị mặc định, hành vi ON DELETE và ý nghĩa từng cột có ở mục 3.\n")
    out.append(OVERVIEW)
    out.append("## 3. Từ điển dữ liệu\n")
    counts = {}
    for n, t in enumerate(TABLES, 1):
        txt, c = build_table(n, t)
        counts[t] = c
        out.append(txt)
        if t == "financial_ledger_entries":
            out.append(HASH_SECTION)
        out.append("---\n")
    out.append(CONVENTIONS)
    out.append(build_diff(counts))
    out.append("\n---\n")
    out.append("**Kiểm tra số cột:** " + "; ".join(f"`{t}` {c}" for t, c in counts.items()) + f". Tổng {sum(counts.values())} cột trong {len(counts)} bảng, khớp catalog.\n")
    (ROOT / f"docs/{CODE}.md").write_text("\n".join(out), encoding="utf-8")
    for t in TABLES:
        assert counts[t] == len(catalog[t]["columns"])
    print("ok", counts, sum(counts.values()))


if __name__ == "__main__":
    main()


# The report has one version: drop any "so với bản cũ" section.
import subprocess as _sp, sys as _sys, os as _os
_sp.run([_sys.executable, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "strip_history.py"),
         _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "docs", "SD-32.md")], check=True)
