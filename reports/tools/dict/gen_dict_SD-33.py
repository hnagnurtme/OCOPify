#!/usr/bin/env python3
"""Sinh reports/docs/SD-33.md: phần cơ học (cột, kiểu, mặc định, FK, CHECK, chỉ mục, RLS, trigger)
đọc trực tiếp từ schema-catalog.json; phần "Ý nghĩa" lấy từ các từ điển bên dưới (đã đối chiếu mã nguồn).
Script dừng với lỗi nếu thiếu mô tả cho bất kỳ cột / ràng buộc / chỉ mục nào."""
import json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[3]
CAT = json.load(open(ROOT / 'reports/schema/schema-catalog.json'))
GRP = [g for g in json.load(open(ROOT / 'reports/tools/groups.json'))['groups'] if g['code'] == 'SD-33'][0]
OUT = ROOT / 'reports/docs/SD-33.md'
TABLES = {t['name']: t for t in CAT}
ACT = {'a': 'NO ACTION', 'r': 'RESTRICT', 'c': 'CASCADE', 'n': 'SET NULL', 'd': 'SET DEFAULT'}

# ---------------------------------------------------------------- mô tả bảng
T = {}
T['shipments'] = dict(
    vn='Vận đơn',
    purpose='Mỗi dòng là một vận đơn của một đơn con (`sub_orders`) giao qua hãng vận chuyển. Vận đơn chiều đi (`FORWARD`) mang hàng từ HTX tới người mua và là nơi lưu trạng thái giao hàng, thu hộ COD (tiền mặt khi nhận hàng) và ảnh chụp địa chỉ gửi/nhận tại thời điểm đặt. Vận đơn chiều về (`RETURN`) do bàn phân xử tạo ra để thu hồi hàng từ người mua về HTX sau khi duyệt tranh chấp "kèm thu hồi" (DR-0057). Hàng giao thất bại quay về HTX (RTO) vẫn là vận đơn `FORWARD` đi theo trạng thái `RETURNING`/`RETURNED`.',
    module='`apps/api/src/modules/logistics` (cập nhật trạng thái: `services/mock-carrier.service.ts`, `shipment-returns.service.ts`, `carrier-reconciliation.service.ts`); tạo vận đơn chiều đi trong `modules/checkout/checkout.service.ts`; tạo vận đơn thu hồi trong `modules/disputes/disputes.repository.ts` (`insertReturnShipment`). Schema: `core/database/schema/shipments.ts`.',
    life='Tạo cùng lúc với đơn con khi khách đặt hàng (trạng thái `READY_TO_PICK`, `cod_status = UNCOLLECTED`, mã vận đơn dạng `GHTK-OCOP-<mã đơn>-<số kiện>`). Hãng báo trạng thái thì `shipping_status` chuyển dần `PICKED` → `IN_TRANSIT` → `OUT_FOR_DELIVERY` → `DELIVERED`; giao hụt lần thứ 3 thì tự sang `RETURNING`, hãng báo về thì `RETURNED` và HTX xác nhận nhận lại hàng (điền `return_received_at`, `return_condition`). Khi giao thành công và COD đã thu, vận đơn được gom vào một phiên đối soát (`reconciliation_id`). Bản ghi không bị xoá: khoá ngoại phía cha đều `RESTRICT`; vận đơn bị huỷ chuyển `CANCELLED`.')
T['carrier_call_logs'] = dict(
    vn='Nhật ký cuộc gọi của hãng vận chuyển',
    purpose='Lưu các cuộc gọi của bưu tá tới người nhận trong lần giao hụt của một vận đơn, làm bằng chứng cho cán bộ khi thẩm định cước hoàn hàng (RTO). Bảng không lưu số điện thoại (ghi chú trong mã nguồn: "No phone numbers are stored") và chỉ nhân viên sàn đọc được.',
    module='`apps/api/src/modules/disputes` (`disputes.job.ts` ghi, `disputes.repository.ts` `insertCarrierCalls`/`findCarrierCalls` đọc). Schema: `core/database/schema/disputes.ts`.',
    life='Được ghi hàng loạt đúng lúc tác vụ nền (chu kỳ 10 phút) mở bản thẩm định RTO cho một vận đơn hoàn: mỗi lần giao thất bại lưu trong `shipments.delivery_attempts` thành một dòng nhật ký (nguồn `MOCK_CARRIER`, thời lượng 0). Sau khi ghi không có luồng nào sửa hay xoá; bảng chỉ thêm. Không có trigger chặn xoá nhưng khoá ngoại về vận đơn/thẩm định là `RESTRICT`.')
T['rto_assessments'] = dict(
    vn='Thẩm định hàng hoàn (RTO)',
    purpose='Mỗi vận đơn giao thất bại và được hãng chuyển hoàn về HTX có đúng một bản thẩm định để cán bộ phân xử quy lỗi: lỗi khách (khách bom hàng, cước hai chiều bị trừ vào tiền hoàn nếu đơn trả trước) hay lỗi hãng (hoàn 100%, hãng bồi thường cước). Bảng lưu số lần giao hụt, hai khoản cước, số tiền khách bị thu và tiền hãng bồi thường.',
    module='`apps/api/src/modules/disputes` (`disputes.job.ts` mở bản thẩm định, `rto-assessments.service.ts` `applyVerdict` chốt kết luận, `disputes.repository.ts`). Schema: `core/database/schema/disputes.ts`.',
    life='Tạo bởi tác vụ nền khi vận đơn `FORWARD` sang `RETURNING`/`RETURNED` mà chưa có bản thẩm định (`status = PENDING`, `decide_by_at` = ngày hàng về + 3 ngày). Cán bộ chọn `CUSTOMER_FAULT` hoặc `CARRIER_FAULT`; quá hạn mà chưa quyết, hệ thống tự kết luận lỗi khách (`assessed_by_actor = SYSTEM_CRON`, DR-0057 A4). Sau kết luận các cột `assessed_*` và số tiền được điền. Không xoá được (trigger chặn xoá với người không phải quản trị).')
T['disputes'] = dict(
    vn='Tranh chấp / khiếu nại đơn hàng',
    purpose='Mỗi dòng là một khiếu nại chất lượng của người mua về một đơn con, mở cùng lúc với yêu cầu hoàn tiền (`refunds`). Bảng giữ lý do, số tiền yêu cầu và duyệt, cờ "fast-track" (ca nhỏ tự hoàn sau 2 giờ), các mốc hạn xử lý và người/hệ thống đã ra quyết định. Các khoá ngoại kép ghim người mua và HTX trùng với đơn con.',
    module='`apps/api/src/modules/disputes` (`disputes.service.ts`, `dispute-retrieval.service.ts`, `disputes.job.ts`, `disputes.repository.ts`); mở hồ sơ trong `modules/payments/refunds/dispute-intake.ts` (`openDisputeForRefund`) cùng transaction với yêu cầu hoàn tiền. Schema: `core/database/schema/disputes.ts`.',
    life='Khách yêu cầu hoàn tiền (trong 72 giờ kể từ `delivered_at`) → tạo dòng `PENDING` với `decide_by_at` = lúc mở + 7 ngày; ca fast-track có thêm `auto_resolve_at` = lúc mở + 2 giờ. Kết thúc: cán bộ hoặc tác vụ nền `SYSTEM_CRON` duyệt không thu hồi (`APPROVED_NO_RETURN`), duyệt kèm thu hồi (tạo vận đơn `RETURN`, sang `RETRIEVING`, rồi `APPROVED_WITH_RETURN` khi HTX nhận lại hàng) hoặc bác (`REJECTED`, bắt buộc có ghi chú). HTX báo hàng không khớp thì ca quay về `PENDING`. Không xoá được với người không phải quản trị.')
T['dispute_evidence'] = dict(
    vn='Bằng chứng của tranh chấp',
    purpose='Các tệp/đường dẫn minh chứng đính kèm một tranh chấp (ảnh sản phẩm, ảnh bao bì, nhãn hạn dùng, video mở hộp, ảnh chụp chat...). Mỗi bằng chứng ghi bên nào nộp, và là đúng một trong hai: tệp đã tải lên `media_assets` hoặc một URL ngoài.',
    module='`apps/api/src/modules/disputes` (đọc: `disputes.repository.ts`); ghi lúc mở hồ sơ trong `modules/payments/refunds/dispute-intake.ts`. Schema: `core/database/schema/disputes.ts`.',
    life='Khi người mua gửi yêu cầu hoàn tiền kèm ảnh, mỗi URL hợp lệ (`https://`, hoặc `http://` dưới miền media công khai khi chạy MinIO cục bộ) thành một dòng `submitted_by_side = BUYER`; đuôi `.mp4/.mov/.webm/.m4v` được gán `UNBOXING_VIDEO`, còn lại `OTHER`. Bảng chỉ thêm; trigger chặn xoá với người không phải quản trị.')
T['chat_conversations'] = dict(
    vn='Cuộc hội thoại chat khách – HTX',
    purpose='Mỗi cặp (khách hàng, HTX) có đúng một cuộc hội thoại. Bảng giữ bản xem trước tin cuối, thời điểm tin cuối, sản phẩm đang hỏi và số tin chưa đọc của mỗi phía để vẽ danh sách hộp thư mà không phải đếm lại bảng tin nhắn.',
    module='`apps/api/src/modules/chat` (`chat.service.ts`). Schema: `core/database/schema/chat.ts`.',
    life='Tạo lần đầu khi khách mở chat với một HTX (xem trước "Bắt đầu cuộc trò chuyện" hoặc "[Hỏi về: <sản phẩm>]"). Mỗi tin gửi đi cập nhật `last_message_preview`, `last_message_at`, `last_product_id` và tăng bộ đếm chưa đọc của phía nhận; khi phía nhận mở hội thoại, bộ đếm của họ về 0. Bị xoá theo khi khách hoặc HTX bị xoá (`CASCADE`).')
T['chat_messages'] = dict(
    vn='Tin nhắn chat',
    purpose='Từng tin nhắn trong một cuộc hội thoại: văn bản, hình ảnh, nhãn dán hoặc thẻ sản phẩm, kèm cảm xúc (reaction) và cờ đã đọc.',
    module='`apps/api/src/modules/chat` (`chat.service.ts`). Schema: `core/database/schema/chat.ts`.',
    life='Thêm khi khách hoặc HTX gửi tin; `is_read` chuyển `true` khi phía còn lại mở hội thoại; `reactions` được sửa tại chỗ khi ai đó thả/gỡ cảm xúc. Bị xoá theo hội thoại hoặc theo tài khoản người gửi (`CASCADE`).')
T['support_tickets'] = dict(
    vn='Phiếu hỗ trợ sau bán',
    purpose='Phiếu khiếu nại/hỏi đáp mà khách mở tới một HTX (sản phẩm hỏng, hỏi hạn dùng, yêu cầu trả hàng...). HTX xử lý; khi cần sàn phân xử thì phiếu được nâng lên `ESCALATED`. `order_ref` là văn bản tự do, không phải khoá ngoại, vì nhiều phiếu không gắn đơn (ghi chú trong schema).',
    module='`apps/api/src/modules/vendors` (`support-tickets.service.ts`, `support-tickets.repository.ts`, `support-tickets.mapper.ts`); bàn phân xử đọc qua `modules/disputes/disputes.repository.ts`. Schema: `core/database/schema/support-tickets.ts`.',
    life='Khách tạo phiếu (`OPEN`) kèm tin nhắn đầu tiên. Máy trạng thái trong mã: `OPEN` → `IN_PROGRESS`/`RESOLVED`/`ESCALATED`; `IN_PROGRESS` → `RESOLVED`/`ESCALATED`; `RESOLVED` → `CLOSED`/`OPEN` (mở lại); `ESCALATED` → `RESOLVED`/`CLOSED` và chỉ nền tảng được thực hiện; `CLOSED` là trạng thái cuối. Trigger ở CSDL cưỡng chế các luật này đối với vai trò ứng dụng không phải quản trị.')
T['support_ticket_messages'] = dict(
    vn='Tin nhắn trong phiếu hỗ trợ',
    purpose='Luồng trao đổi theo thứ tự thời gian của một phiếu hỗ trợ. Tách thành bảng riêng thay vì một cột văn bản vì khi phiếu `ESCALATED` sàn cần biết ai đã nói gì, theo thứ tự (ghi chú trong schema).',
    module='`apps/api/src/modules/vendors` (`support-tickets.service.ts` `replyAsVendor`, `createAsCustomer`). Schema: `core/database/schema/support-tickets.ts`.',
    life='Dòng đầu tiên được ghi cùng lúc tạo phiếu (nội dung = mô tả phiếu, bên `CUSTOMER`); sau đó khách, HTX hoặc nền tảng trả lời thêm. Phiếu `CLOSED` không nhận tin mới. Bảng chỉ thêm; xoá theo phiếu cha (`CASCADE`).')
T['user_notifications'] = dict(
    vn='Thông báo của người dùng',
    purpose='Hộp thông báo trong ứng dụng của từng tài khoản: cập nhật vòng đời đơn hàng, khuyến mãi (voucher) và thông báo hệ thống (đình chỉ gian hàng, từ chối sản phẩm...). Mỗi thông báo có một hành động gợi ý và đường dẫn đích.',
    module='Ghi từ `apps/api/src/modules/user-profile/order-notification.helper.ts`, `modules/vendors/vendor-suspensions.service.ts`, `modules/products/product-rejection.ts`; đọc/đánh dấu đã đọc ở `modules/user-profile/user-profile.service.ts`. Schema: `core/database/schema/user-notifications.ts`.',
    life='Thêm khi có sự kiện (đơn được xác nhận, đóng gói, giao, giao thất bại, hoàn tiền, tranh chấp bị bác, đình chỉ...) với `is_read = false`; người dùng đọc thì `is_read = true`, `read_at` = lúc đọc. Bị xoá theo tài khoản (`CASCADE`).')
T['outbox_events'] = dict(
    vn='Hàng đợi sự kiện outbox',
    purpose='Cài đặt mẫu Transactional Outbox: sự kiện cần xử lý bất đồng bộ (gửi email đơn hàng, huỷ phiên thanh toán ở cổng) được ghi trong cùng transaction với nghiệp vụ gốc, rồi một worker nền lấy ra xử lý, thử lại có lùi thời gian. `dedupe_key` đảm bảo một sự kiện không bị ghi hai lần.',
    module='`apps/api/src/modules/checkout` (`checkout.service.ts`, `payment-webhook.service.ts`, `order-expiration.worker.ts` ghi; `outbox-worker.service.ts` xử lý). Schema: `core/database/schema/outbox-events.ts`.',
    life='Ghi `PENDING` (`attempts = 0`, `next_retry_at = now()`). Worker chọn các dòng đến hạn, chuyển `PROCESSING` và tăng `attempts`; thành công thì `PROCESSED` + `processed_at`; lỗi thì ghi `last_error`, đặt `next_retry_at` sau min(300, 2^lần_thử × 10) giây và về `PENDING`, hết `max_attempts` (5) thì `FAILED`. Bảng không có khoá ngoại: `aggregate_id` trỏ đa hình.')
T['vendor_ai_quotas'] = dict(
    vn='Hạn mức lượt dùng Trợ lý AI của HTX',
    purpose='Mỗi HTX có đúng một quỹ lượt dùng Trợ lý AI (vai trò VENDOR_STRATEGIST): tổng lượt được cấp, đã dùng và còn lại, cùng gói hiện hành. Mặc định tài khoản mới có 10 lượt miễn phí (`FREE_STARTER`).',
    module='`apps/api/src/modules/ai-assistant/ai-assistant.repository.ts`; cộng lượt khi thanh toán xong ở `modules/checkout/payment-webhook.service.ts`. Schema: `core/database/schema/vendor-ai-quotas.ts`.',
    life='Tạo lười (lazy) lần đầu HTX gọi AI hoặc mua gói, với 10 lượt. Mỗi lần dùng AI: `used_credits + 1`, `remaining_credits - 1` (chỉ khi còn > 0). Khi một lần mua gói hoàn tất: `current_plan_code` = gói vừa mua, `total_granted_credits` và `remaining_credits` cùng cộng số lượt của gói. Không xoá được với người không phải quản trị.')
T['vendor_ai_purchases'] = dict(
    vn='Lịch sử mua gói lượt AI',
    purpose='Hoá đơn mua thêm gói lượt Trợ lý AI của HTX qua VietQR/PayOS; độc lập với sổ cái đơn hàng. Lưu bản chụp tên gói, số lượt, giá tại thời điểm mua, mã tham chiếu chuyển khoản và khoá idempotency chống tạo trùng.',
    module='`apps/api/src/modules/ai-assistant/ai-assistant.repository.ts` (`initiateVendorAiPurchase`, `completeVendorAiPurchase`, `cancelVendorAiPurchase`); xác nhận thanh toán ở `modules/checkout/payment-webhook.service.ts`. Schema: `core/database/schema/vendor-ai-quotas.ts`.',
    life='HTX chọn gói → tạo dòng `PENDING` (`transfer_reference` = mã đơn PayOS dạng số). Webhook thanh toán thành công → `COMPLETED` và cộng lượt vào `vendor_ai_quotas`; huỷ → `CANCELLED`. Không có khoá ngoại tới `vendor_ai_quotas`: hai bảng chỉ gặp nhau qua `vendor_id`. Không xoá được với người không phải quản trị.')

# ---------------------------------------------------------------- ý nghĩa cột
C = {}
def cols(tbl, **kw):
    C[tbl] = kw

cols('shipments',
 id='Mã định danh vận đơn (UUID tự sinh).',
 sub_order_id='Đơn con (`sub_orders`) mà vận đơn phục vụ. Mỗi đơn con có tối đa một vận đơn `FORWARD` (`uq_shipments_forward_sub_order`) và có thể có thêm vận đơn `RETURN`.',
 order_id='Đơn tổng (`orders`) chứa đơn con; lưu trực tiếp để chính sách RLS xác định người mua mà không phải nối qua `sub_orders`.',
 vendor_id='HTX gửi hàng (chủ đơn con). Cùng `id` tạo thành cặp duy nhất `uq_shipments_id_vendor` để các bảng khác ghim vận đơn về cùng một HTX.',
 carrier_code='Mã hãng vận chuyển. Không có CHECK danh sách; luồng đặt hàng hiện ghi `GHTK`, tiền tố mã vận đơn cũng là `GHTK-OCOP-`.',
 tracking_code='Mã vận đơn, duy nhất toàn hệ thống (`uq_shipments_tracking_code`). Vận đơn chiều đi sinh theo mã đơn và số thứ tự kiện.',
 shipping_status='Trạng thái giao hàng, xem mục CHECK `ck_shipments_shipping_status`.',
 cod_status='Trạng thái thu hộ COD: `UNCOLLECTED` chưa thu, `COLLECTED` hãng đã thu tiền, `FAILED` thu thất bại.',
 cod_amount_minor='Số tiền COD hãng phải thu của người nhận, tính theo đơn vị nhỏ nhất của tiền tệ (VND không có phần lẻ nên bằng số đồng). Bằng số phải trả của đơn con nếu thanh toán COD, bằng 0 nếu đã trả trước và với vận đơn thu hồi.',
 shipping_fee_minor='Cước vận chuyển (đơn vị nhỏ nhất) của vận đơn; là cước chiều đi dùng để tính cước RTO. Vận đơn thu hồi tạm lấy bằng cước chiều đi (DR-0057 C3).',
 weight_grams='Khối lượng kiện tính bằng gam; lấy từ tổng khối lượng của đơn con, mặc định 500 g.',
 reconciliation_id='Phiên đối soát COD với hãng (`carrier_reconciliations`) đã gom vận đơn này; NULL khi chưa đối soát. Dịch vụ đối soát chỉ gom vận đơn `COLLECTED` chưa có phiên.',
 cod_collected_at='Thời điểm hãng thu được tiền COD; NULL nếu chưa thu hoặc thu thất bại.',
 delivered_at='Thời điểm hãng báo giao thành công. Là mốc bắt đầu cửa sổ 72 giờ để khách yêu cầu hoàn tiền (DR-0057 B1).',
 sender_address_snapshot='Ảnh chụp địa chỉ người gửi (JSON: name, phone, addressLine, wardName, districtName?, provinceName, fullAddressText) tại lúc tạo vận đơn, không đổi khi hồ sơ HTX đổi sau này. Với vận đơn thu hồi là địa chỉ người nhận của vận đơn chiều đi.',
 recipient_address_snapshot='Ảnh chụp địa chỉ người nhận (cùng cấu trúc JSON với địa chỉ gửi). Với vận đơn thu hồi là địa chỉ gửi của vận đơn chiều đi (tức HTX).',
 carrier_notes='Ghi chú của hãng (lần cập nhật gần nhất). Vận đơn thu hồi tạo ra với ghi chú "Vận đơn thu hồi hàng theo phán quyết tranh chấp".',
 delivery_attempts='Mảng JSON các lần giao thất bại, mỗi phần tử `{attemptNo, occurredAt, reason}`. Cột cho phép NULL nhưng mặc định `[]`. Đủ 3 lần thất bại thì vận đơn chiều đi tự chuyển `RETURNING`.',
 created_at='Thời điểm tạo bản ghi.',
 updated_at='Thời điểm sửa gần nhất, ứng dụng tự gán khi cập nhật (bảng này không có trigger `updated_at`).',
 direction='Chiều vận đơn: `FORWARD` mang hàng tới người mua; `RETURN` là vận đơn thu hồi từ người mua về HTX theo phán quyết tranh chấp.',
 returned_at='Thời điểm hãng báo đã chuyển hoàn kiện về HTX (trạng thái `RETURNED`). Là mốc tính hạn 3 ngày thẩm định RTO.',
 return_received_at='Thời điểm HTX xác nhận đã nhận lại kiện hoàn/thu hồi. Phải cùng NULL hoặc cùng khác NULL với `return_condition`.',
 return_condition='Tình trạng hàng HTX ghi nhận khi nhận lại: `RESELLABLE` còn bán được (cộng lại kho), `DISCARDED` huỷ bỏ (không cộng kho), `MISMATCH` hàng không khớp mô tả khiếu nại (ca tranh chấp quay lại bàn phân xử).')

cols('carrier_call_logs',
 id='Mã định danh dòng nhật ký.',
 shipment_id='Vận đơn mà cuộc gọi thuộc về.',
 rto_assessment_id='Bản thẩm định RTO sử dụng cuộc gọi này làm bằng chứng. Cho phép NULL về thiết kế; tác vụ nền hiện luôn điền. Khoá ngoại kép bảo đảm bản thẩm định thuộc cùng vận đơn.',
 carrier_code='Mã hãng đã gọi, sao từ `shipments.carrier_code`; không được rỗng.',
 source='Nguồn dữ liệu: `MOCK_CARRIER` (hãng giả lập, mặc định, ghi chú mã nguồn "TODO Q53"), `CARRIER_API` (lấy từ API hãng thật), `MANUAL` (cán bộ nhập tay).',
 called_at='Thời điểm cuộc gọi; hiện lấy từ thời điểm lần giao thất bại tương ứng.',
 outcome='Kết quả cuộc gọi, xem CHECK `ck_carrier_call_logs_outcome`.',
 duration_seconds='Thời lượng cuộc gọi tính bằng giây; mã nguồn hiện ghi 0 vì hãng giả lập không có số liệu.',
 note='Ghi chú tự do; hiện chứa nguyên lý do giao thất bại hãng báo.',
 created_at='Thời điểm ghi dòng nhật ký.')

cols('rto_assessments',
 id='Mã định danh bản thẩm định.',
 shipment_id='Vận đơn hoàn được thẩm định. Duy nhất (`uq_rto_assessments_shipment`): mỗi vận đơn một bản thẩm định.',
 sub_order_id='Đơn con của vận đơn; ghim cùng HTX qua khoá ngoại kép.',
 vendor_id='HTX nhận hàng hoàn; ghim trùng chủ vận đơn và chủ đơn con qua hai khoá ngoại kép.',
 status='Kết luận thẩm định, xem CHECK `ck_rto_assessments_status`.',
 delivery_attempts='Số lần giao thất bại tại thời điểm mở bản thẩm định (độ dài `shipments.delivery_attempts`).',
 outbound_fee_minor='Cước chiều đi (đơn vị nhỏ nhất) — bằng `shipments.shipping_fee_minor` lúc mở.',
 return_fee_minor='Cước chiều về — bằng 50% cước chiều đi (làm tròn xuống) cho tới khi hãng báo cước thật (DR-0057 A5).',
 customer_charge_minor='Số tiền cước thực tế trừ vào tiền hoàn của khách khi kết luận lỗi khách (đơn trả trước); 0 khi đơn COD vì sàn chịu cước. NULL khi chưa kết luận hoặc kết luận lỗi hãng.',
 carrier_compensation_minor='Tiền hãng phải bồi thường khi kết luận lỗi hãng (bằng tổng hai cước); NULL ở các trường hợp còn lại.',
 currency_code='Mã tiền tệ ISO 4217, 3 ký tự; luôn VND trong mã nguồn.',
 note='Ghi chú của cán bộ, hoặc câu mặc định của hệ thống khi tự kết luận quá hạn.',
 assessed_at='Thời điểm kết luận; NULL khi còn `PENDING`.',
 assessed_by_user_id='Cán bộ phân xử đã kết luận; chỉ có khi `assessed_by_actor = USER`.',
 created_at='Thời điểm mở bản thẩm định.',
 updated_at='Thời điểm sửa gần nhất (trigger tự cập nhật).',
 decide_by_at='Hạn kết luận: `shipments.returned_at` + 3 ngày. Quá hạn, hệ thống kết luận lỗi khách. NULL nếu vận đơn chưa có `returned_at`.',
 assessed_by_actor='Ai kết luận: `USER` (cán bộ) hoặc `SYSTEM_CRON` (tác vụ nền tự quy lỗi khách khi quá hạn); NULL khi chưa kết luận.')

cols('disputes',
 id='Mã định danh tranh chấp.',
 dispute_code='Mã hiển thị dạng `DSP-<mã đơn con>-<4 chữ số ngẫu nhiên>`; duy nhất, không rỗng.',
 sub_order_id='Đơn con bị khiếu nại. Không có khoá ngoại riêng mà đi qua hai khoá ngoại kép với `buyer_id` và `vendor_id`. Tối đa một tranh chấp đang mở trên mỗi đơn con.',
 vendor_id='HTX bán đơn con (bị khiếu nại).',
 buyer_id='Người mua gửi khiếu nại; cũng là khoá đếm hạn mức hoàn nhanh 2 ca/12 tháng.',
 refund_id='Yêu cầu hoàn tiền (`refunds`) sinh ra tranh chấp; duy nhất khi khác NULL (một hoàn tiền tối đa một tranh chấp). Cho phép NULL về thiết kế.',
 status='Trạng thái xử lý, xem CHECK `ck_disputes_status`.',
 reason_code='Lý do khiếu nại, xem CHECK `ck_disputes_reason_code`.',
 description='Mô tả của người mua; sao từ ghi chú của yêu cầu hoàn tiền.',
 claimed_amount_minor='Số tiền người mua yêu cầu hoàn (đơn vị nhỏ nhất, > 0); sao từ số tiền của yêu cầu hoàn.',
 approved_amount_minor='Số tiền được duyệt hoàn (0 ≤ x ≤ số yêu cầu); NULL khi chưa quyết. Bắt buộc có khi `APPROVED_NO_RETURN`, `APPROVED_WITH_RETURN` hoặc `RETRIEVING`. Cho phép duyệt một phần (DR-0057 B8).',
 currency_code='Mã tiền tệ ISO 4217, 3 ký tự; mặc định VND.',
 is_fast_track='Cờ ca "hoàn nhanh": yêu cầu ≤ 150.000 đ, không cần trả hàng, người mua còn hạn mức (chưa đủ 2 lần/12 tháng) và lý do không phải `NEAR_EXPIRY`. Tác vụ nền tự hoàn tiền lúc `auto_resolve_at`.',
 is_near_expiry_exception='Cờ ngoại lệ hàng cận date (được hoàn nhanh dù hết hạn mức). Mã nguồn hiện luôn ghi `false` vì chưa có dữ liệu hạn dùng theo lô để chứng minh (ghi chú TODO Q52).',
 auto_resolve_at='Thời điểm tác vụ nền tự duyệt hoàn: lúc mở + 2 giờ cho ca fast-track; NULL với ca thường.',
 return_shipment_id='Vận đơn thu hồi (`direction = RETURN`) tạo sau khi duyệt kèm thu hồi; phải thuộc cùng HTX. Bắt buộc khác NULL khi `RETRIEVING`.',
 decided_at='Thời điểm có quyết định; NULL khi còn `PENDING`.',
 decided_by_actor='Ai quyết định: `USER` (cán bộ phân xử) hoặc `SYSTEM_CRON` (tác vụ nền tự duyệt/hoàn/bác theo hạn).',
 decided_by_user_id='Cán bộ đã quyết định; chỉ có (và bắt buộc có) khi `decided_by_actor = USER`.',
 decision_note='Ghi chú quyết định; bắt buộc không rỗng khi `REJECTED`. Tác vụ nền ghi câu mặc định kèm căn cứ DR/Q.',
 created_at='Thời điểm mở tranh chấp; là mốc đếm cửa sổ hạn mức 12 tháng.',
 updated_at='Thời điểm sửa gần nhất (trigger tự cập nhật).',
 decide_by_at='Hạn quyết định: lúc mở + 7 ngày; quá hạn chưa quyết thì hệ thống tự duyệt (≤ 150.000 đ không thu hồi, lớn hơn thì kèm thu hồi; spec 7.1, DR-0057 B7).',
 retrieval_pick_by_at='Hạn người mua giao hàng cho bưu tá thu hồi (48 giờ sau khi tạo vận đơn thu hồi); quá hạn ca bị bác (DR-0057 B6).',
 vendor_review_by_at='Hạn HTX kiểm hàng thu hồi (48 giờ sau khi hàng về); quá hạn hệ thống xác nhận thay, chọn huỷ bỏ (DR-0057 B5).')

cols('dispute_evidence',
 id='Mã định danh bằng chứng.',
 dispute_id='Tranh chấp mà bằng chứng thuộc về.',
 kind='Loại bằng chứng, xem CHECK `ck_dispute_evidence_kind`.',
 submitted_by_side='Bên nộp: `BUYER` người mua, `VENDOR` HTX, `PLATFORM` sàn. Mã nguồn hiện chỉ ghi `BUYER`; việc ghi hai bên còn lại chưa thấy trong mã.',
 submitted_by_user_id='Tài khoản nộp; NULL cho phép (giữ bằng chứng khi tài khoản bị xoá).',
 media_asset_id='Tệp đã tải lên (`media_assets`). Đúng một trong `media_asset_id` hoặc `external_url` được điền.',
 external_url='URL ngoài, phải bắt đầu bằng `http://` hoặc `https://`. Đúng một trong `media_asset_id` hoặc `external_url` được điền; mã nguồn hiện ghi tất cả bằng chứng bằng cột này.',
 caption='Chú thích của người nộp; chưa thấy mã nguồn ghi cột này.',
 created_at='Thời điểm nộp.')

cols('chat_conversations',
 id='Mã định danh hội thoại.',
 customer_id='Tài khoản khách hàng (`users`) trong hội thoại. Cặp (khách, HTX) duy nhất.',
 vendor_id='HTX (`vendors`) trong hội thoại.',
 last_product_id='Sản phẩm khách đang hỏi gần nhất (cập nhật khi gửi thẻ/hỏi về sản phẩm); NULL nếu chưa có hoặc sản phẩm bị xoá.',
 last_message_preview='Bản xem trước tin cuối: văn bản đã cắt khoảng trắng, hoặc nhãn thay thế như "[Hình ảnh]", "[Nhãn dán OCOP]", "[Thẻ sản phẩm: …]"; rỗng ban đầu.',
 last_message_at='Thời điểm tin cuối; dùng sắp xếp danh sách hội thoại.',
 customer_unread_count='Số tin khách chưa đọc (≥ 0); về 0 khi khách mở hội thoại.',
 vendor_unread_count='Số tin HTX chưa đọc (≥ 0); tăng 1 mỗi khi khách gửi tin, về 0 khi HTX mở hội thoại.',
 created_at='Thời điểm tạo hội thoại.',
 updated_at='Thời điểm sửa gần nhất, ứng dụng tự gán.')

cols('chat_messages',
 id='Mã định danh tin nhắn.',
 conversation_id='Hội thoại chứa tin nhắn.',
 sender_role='Vai trò người gửi: `CUSTOMER` hoặc `VENDOR`.',
 sender_user_id='Tài khoản người gửi (`users`).',
 message_type='Loại tin: `TEXT` văn bản, `IMAGE` hình ảnh, `STICKER` nhãn dán, `PRODUCT_CARD` thẻ sản phẩm.',
 content='Nội dung văn bản đã cắt khoảng trắng; NULL nếu tin không có chữ.',
 sticker_id='Mã nhãn dán khi `message_type = STICKER`; NULL còn lại.',
 media_urls='Mảng JSON các URL ảnh đính kèm (chuỗi); mặc định `[]`.',
 product_payload='Ảnh chụp sản phẩm đính kèm (JSON: id, slug, name, thumbnailUrl, priceMinor, ocopStarRating); NULL nếu không đính kèm.',
 order_code_ref='Mã đơn hàng khách đính kèm vào tin (văn bản tự do, không phải khoá ngoại); NULL nếu không có.',
 is_read='Phía nhận đã đọc tin này chưa; chuyển `true` khi phía nhận mở hội thoại.',
 created_at='Thời điểm gửi.',
 reactions='Mảng JSON cảm xúc, mỗi phần tử `{emoji, userId, userRole, userName?, createdAt}`; mặc định `[]`.')

cols('support_tickets',
 id='Mã định danh phiếu.',
 vendor_id='HTX nhận phiếu. Không đổi được sau khi tạo (trigger).',
 customer_user_id='Khách mở phiếu; bắt buộc có theo quyết định DR-0025 Q30 để luôn truy ra người mở. Không đổi được sau khi tạo (trigger).',
 order_ref='Mã đơn do khách nhập, văn bản tự do, không phải khoá ngoại; NULL khi phiếu không gắn đơn.',
 product_id='Sản phẩm liên quan; NULL nếu không có hoặc sản phẩm bị xoá.',
 category='Loại phiếu: `COMPLAINT`, `RETURN`, `RTO`, `INQUIRY` (xem CHECK).',
 subject='Tiêu đề phiếu, không rỗng.',
 description='Nội dung ban đầu khách mô tả, không rỗng.',
 status='Trạng thái xử lý, xem CHECK `ck_support_tickets_status`.',
 resolution_note='Ghi chú giải quyết khi HTX/sàn đổi trạng thái; NULL nếu chưa có.',
 resolved_at='Thời điểm chuyển `RESOLVED`; dịch vụ đặt lại NULL nếu phiếu chuyển sang trạng thái khác.',
 created_at='Thời điểm tạo phiếu.',
 updated_at='Thời điểm sửa gần nhất, ứng dụng tự gán (`touch` khi có tin mới).',
 deleted_at='Cột xoá mềm; truy vấn của bàn phân xử lọc `deleted_at IS NULL`. Chưa thấy mã nguồn nào gán giá trị cho cột này.')

cols('support_ticket_messages',
 id='Mã định danh tin nhắn.',
 ticket_id='Phiếu chứa tin nhắn.',
 author_user_id='Tài khoản người viết; NULL cho phép (giữ lịch sử khi tài khoản bị xoá).',
 author_side='Bên viết: `CUSTOMER`, `VENDOR` hoặc `PLATFORM`.',
 body='Nội dung tin, không rỗng.',
 media='Mảng JSON tệp đính kèm, mỗi phần tử `{type: IMAGE|VIDEO, url}`; mặc định `[]`. Các hàm thêm tin hiện hành chưa ghi cột này.',
 created_at='Thời điểm viết; dùng sắp xếp luồng trao đổi.')

cols('user_notifications',
 id='Mã định danh thông báo.',
 user_id='Tài khoản nhận thông báo.',
 category='Nhóm thông báo: `ORDER`, `PROMOTION`, `SYSTEM`; mặc định `ORDER`.',
 title='Tiêu đề, không rỗng.',
 content='Nội dung, không rỗng.',
 action_type='Hành động gợi ý: `VIEW_ORDER`, `USE_VOUCHER`, `EXPLORE_VENDOR`; mặc định `VIEW_ORDER`.',
 action_link='Đường dẫn đích trong ứng dụng (ví dụ `/orders/<mã đơn>`), không rỗng.',
 reference_id='Khoá tham chiếu tự do dùng nhận biết sự kiện nguồn (ví dụ `<mã đơn con>:CONFIRMED`); NULL cho phép. Không có ràng buộc duy nhất.',
 is_read='Đã đọc chưa; mặc định `false`.',
 read_at='Thời điểm đọc; NULL khi chưa đọc.',
 created_at='Thời điểm tạo thông báo.')

cols('outbox_events',
 id='Mã định danh sự kiện.',
 event_type='Loại sự kiện (kiểu TS `OutboxEventType`): `ORDER_PLACED_BUYER_EMAIL`, `ORDER_PAID_BUYER_RECEIPT_EMAIL`, `SUB_ORDER_NEW_VENDOR_EMAIL`, `ORDER_CANCELLED_BUYER_EMAIL`, `CANCEL_GATEWAY_PAYMENT_INTENT`. CSDL không có CHECK cho cột này.',
 aggregate_type='Loại thực thể gốc, văn bản tự do; mã nguồn dùng `ORDER` và `PAYMENT`.',
 aggregate_id='UUID của thực thể gốc; không có khoá ngoại vì trỏ đa hình theo `aggregate_type`.',
 dedupe_key='Khoá chống trùng, duy nhất (ví dụ `OUTBOX:ORDER_PLACED_EMAIL:<id đơn>`); ghi lần hai thì bị bỏ qua (`ON CONFLICT DO NOTHING`).',
 payload='Dữ liệu JSON worker cần (email, tên, mã đơn, tổng tiền, nhà cung cấp cổng thanh toán, mã giao dịch...).',
 status='Trạng thái xử lý, xem CHECK `ck_outbox_events_status`.',
 attempts='Số lần đã thử xử lý (≥ 0).',
 max_attempts='Số lần thử tối đa (> 0), mặc định 5; chạm ngưỡng thì `FAILED`.',
 next_retry_at='Thời điểm sớm nhất worker được thử lại (lùi min(300, 2^lần × 10) giây sau mỗi lỗi).',
 last_error='Thông điệp lỗi của lần xử lý gần nhất; NULL khi chưa lỗi hoặc đã thành công.',
 processed_at='Thời điểm xử lý thành công; NULL khi chưa xong.',
 created_at='Thời điểm ghi sự kiện.',
 updated_at='Thời điểm sửa gần nhất, ứng dụng tự gán.')

cols('vendor_ai_quotas',
 id='Mã định danh quỹ lượt.',
 vendor_id='HTX sở hữu quỹ; duy nhất (một quỹ mỗi HTX).',
 current_plan_code='Gói hiện hành: `FREE_STARTER` (mặc định), `AI_PACK_30`, `AI_PACK_100`, `AI_PACK_300`. Được gán bằng gói vừa mua gần nhất.',
 total_granted_credits='Tổng số lượt đã cấp từ trước tới nay (≥ 0); mặc định 10, cộng dồn khi mua gói.',
 used_credits='Số lượt đã dùng (≥ 0); +1 mỗi lần gọi Trợ lý AI.',
 remaining_credits='Số lượt còn lại (≥ 0). Mã ứng dụng duy trì bằng tổng cấp trừ đã dùng; CSDL không có CHECK ép đẳng thức này.',
 created_at='Thời điểm tạo quỹ.',
 updated_at='Thời điểm sửa gần nhất (trigger tự cập nhật).')

cols('vendor_ai_purchases',
 id='Mã định danh giao dịch mua.',
 vendor_id='HTX mua gói.',
 purchased_by_user_id='Tài khoản (thành viên HTX) thực hiện việc mua.',
 plan_code='Mã gói mua: `AI_PACK_30`, `AI_PACK_100`, `AI_PACK_300` (không gồm gói miễn phí).',
 plan_name='Tên gói tại thời điểm mua (bản chụp): "Gói Cơ Bản", "Gói Tiêu Chuẩn", "Gói Tăng Trưởng".',
 credits_added='Số lượt gói cộng thêm (> 0): 30, 100 hoặc 300 theo danh mục gói trong mã.',
 price_minor='Giá gói (đơn vị nhỏ nhất, > 0): 49.000, 129.000, 299.000 đ theo danh mục gói trong mã.',
 currency_code='Mã tiền tệ ISO 4217, 3 ký tự; mặc định VND.',
 payment_method='Phương thức thanh toán; hiện chỉ `VIETQR` (qua cổng PayOS).',
 transfer_reference='Mã tham chiếu chuyển khoản: mã đơn PayOS dạng số, ghi dưới dạng chuỗi; webhook tra giao dịch bằng cột này.',
 status='Trạng thái giao dịch: `PENDING` chờ thanh toán, `COMPLETED` đã thanh toán và đã cộng lượt, `CANCELLED` đã huỷ. Mặc định của CSDL là `COMPLETED` nhưng mã luôn tạo bản ghi `PENDING`.',
 idempotency_key='Khoá chống tạo trùng do client gửi; duy nhất theo cặp (`vendor_id`, `idempotency_key`).',
 created_at='Thời điểm tạo giao dịch (bảng không có `updated_at`).')

# ---------------------------------------------------------------- ý nghĩa CHECK / UNIQUE
K = {
 # shipments
 'ck_shipments_amounts_non_negative': 'Số tiền COD, cước và khối lượng không âm.',
 'ck_shipments_cod_status': 'COD chỉ có ba trạng thái: `UNCOLLECTED` (chưa thu), `COLLECTED` (đã thu), `FAILED` (thu thất bại).',
 'ck_shipments_direction': 'Chiều vận đơn: `FORWARD` (đi tới người mua), `RETURN` (thu hồi về HTX).',
 'ck_shipments_return_condition': 'Tình trạng hàng nhận lại: NULL (chưa nhận) hoặc `RESELLABLE` (còn bán được, cộng kho), `DISCARDED` (huỷ bỏ, không cộng kho), `MISMATCH` (không khớp mô tả khiếu nại).',
 'ck_shipments_return_received': '`return_received_at` và `return_condition` phải cùng NULL hoặc cùng có giá trị: xác nhận nhận lại hàng luôn kèm tình trạng hàng.',
 'ck_shipments_shipping_status': 'Chín trạng thái giao hàng: `READY_TO_PICK` chờ bưu tá lấy hàng; `PICKED` đã lấy; `IN_TRANSIT` đang trung chuyển; `OUT_FOR_DELIVERY` đang giao tới người nhận; `DELIVERED` giao thành công; `DELIVERY_FAILED` giao thất bại (một lần); `RETURNING` đang chuyển hoàn về HTX (tự sang sau lần giao hụt thứ 3); `RETURNED` hãng báo đã hoàn về; `CANCELLED` bị huỷ.',
 # carrier_call_logs
 'ck_carrier_call_logs_carrier_code': 'Mã hãng không được rỗng hoặc chỉ gồm khoảng trắng.',
 'ck_carrier_call_logs_duration': 'Thời lượng cuộc gọi không âm.',
 'ck_carrier_call_logs_outcome': 'Kết quả cuộc gọi: `ANSWERED` khách nghe máy; `NO_ANSWER` không nghe máy/máy bận; `CUSTOMER_REFUSED` khách từ chối nhận; `WRONG_ADDRESS` sai địa chỉ; `RESCHEDULED` hẹn giao lại; `UNREACHABLE` không liên lạc được/thuê bao; `OTHER` khác. Khi sinh từ lần giao hụt, kết quả được suy từ từ khoá trong lý do của hãng.',
 'ck_carrier_call_logs_source': 'Nguồn dữ liệu: `MOCK_CARRIER` (hãng giả lập), `CARRIER_API` (API hãng thật), `MANUAL` (nhập tay).',
 # rto
 'ck_rto_assessments_amounts': 'Số lần giao thất bại, hai khoản cước, tiền thu khách và tiền hãng bồi thường đều không âm (hai cột sau cho phép NULL).',
 'ck_rto_assessments_assessment': 'Bốn điều kiện đồng thời: (1) `status = PENDING` khi và chỉ khi `assessed_at` NULL; (2) `assessed_at` NULL khi và chỉ khi `assessed_by_actor` NULL; (3) `assessed_by_actor` chỉ nhận `USER` hoặc `SYSTEM_CRON`; (4) có `assessed_by_user_id` khi và chỉ khi actor là `USER`.',
 'ck_rto_assessments_carrier_fault': 'Kết luận `CARRIER_FAULT` bắt buộc có `carrier_compensation_minor`.',
 'ck_rto_assessments_customer_fault': 'Kết luận `CUSTOMER_FAULT` bắt buộc có `customer_charge_minor` (có thể bằng 0).',
 'ck_rto_assessments_status': 'Trạng thái: `PENDING` chờ thẩm định; `CUSTOMER_FAULT` lỗi khách (trừ cước vào tiền hoàn nếu trả trước, COD thì sàn chịu cước); `CARRIER_FAULT` lỗi hãng (hoàn 100%, ghi nhận tiền hãng bồi thường); `CLOSED` có trong ràng buộc nhưng mã nguồn hiện chưa ghi giá trị này (chưa rõ trong mã nguồn).',
 # disputes
 'ck_disputes_amounts': 'Số tiền yêu cầu phải dương; số tiền duyệt (nếu có) nằm trong khoảng từ 0 đến số tiền yêu cầu.',
 'ck_disputes_approved_amount': 'Khi trạng thái là `APPROVED_NO_RETURN`, `APPROVED_WITH_RETURN` hoặc `RETRIEVING` thì bắt buộc có `approved_amount_minor`.',
 'ck_disputes_code': 'Mã tranh chấp không được rỗng.',
 'ck_disputes_decision': 'Bốn điều kiện: `status = PENDING` khi và chỉ khi `decided_at` NULL; `decided_at` NULL khi và chỉ khi `decided_by_actor` NULL; actor chỉ nhận `USER` hoặc `SYSTEM_CRON`; có `decided_by_user_id` khi và chỉ khi actor là `USER`.',
 'ck_disputes_fast_track': 'Ca fast-track bắt buộc có `auto_resolve_at`.',
 'ck_disputes_reason_code': 'Lý do: `QUALITY_ISSUE` chất lượng không đạt; `DAMAGED` hư hỏng; `WRONG_ITEM` giao sai hàng; `MISSING_ITEM` thiếu hàng; `NEAR_EXPIRY` cận hạn dùng; `OTHER` khác.',
 'ck_disputes_rejection_note': 'Ca `REJECTED` phải có ghi chú quyết định không rỗng.',
 'ck_disputes_retrieving_shipment': 'Ca `RETRIEVING` phải có `return_shipment_id`.',
 'ck_disputes_status': 'Trạng thái: `PENDING` chờ phán quyết; `APPROVED_NO_RETURN` duyệt hoàn tiền, khách không phải trả hàng; `RETRIEVING` đã duyệt kèm thu hồi, vận đơn thu hồi đang chạy, tiền vẫn giữ; `APPROVED_WITH_RETURN` duyệt kèm thu hồi và HTX đã nhận lại hàng (DR-0057 B3), vẫn tính là ca đang mở theo chỉ mục `uq_disputes_open_sub_order`; `REJECTED` bị bác.',
 'uq_chat_conversations_customer_vendor': 'Mỗi cặp (khách, HTX) chỉ có một hội thoại.',
 # evidence
 'ck_dispute_evidence_kind': 'Loại bằng chứng: `PRODUCT_PHOTO` ảnh sản phẩm; `PACKAGING_PHOTO` ảnh bao bì; `EXPIRY_LABEL` ảnh nhãn hạn dùng; `UNBOXING_VIDEO` video mở hộp; `CHAT_SCREENSHOT` ảnh chụp đoạn chat; `OTHER` khác.',
 'ck_dispute_evidence_side': 'Bên nộp: `BUYER`, `VENDOR`, `PLATFORM`.',
 'ck_dispute_evidence_source': 'Đúng một trong `media_asset_id` hoặc `external_url` được điền (không cả hai, không để trống cả hai).',
 'ck_dispute_evidence_url': 'URL ngoài, nếu có, phải bắt đầu bằng `http://` hoặc `https://`.',
 # chat
 'ck_chat_conversations_customer_unread': 'Bộ đếm chưa đọc của khách không âm.',
 'ck_chat_conversations_vendor_unread': 'Bộ đếm chưa đọc của HTX không âm.',
 'ck_chat_messages_message_type': 'Loại tin: `TEXT` văn bản, `IMAGE` hình ảnh, `STICKER` nhãn dán, `PRODUCT_CARD` thẻ sản phẩm.',
 'ck_chat_messages_sender_role': 'Người gửi chỉ là `CUSTOMER` hoặc `VENDOR`.',
 # support
 'ck_support_tickets_category': 'Loại phiếu: `COMPLAINT` khiếu nại; `RETURN` yêu cầu trả hàng; `RTO` liên quan hàng giao thất bại hoàn về; `INQUIRY` hỏi đáp (mã nguồn không định nghĩa chi tiết thêm ngoài tên gọi).',
 'ck_support_tickets_description': 'Mô tả không rỗng.',
 'ck_support_tickets_status': 'Trạng thái: `OPEN` mới mở; `IN_PROGRESS` HTX đang xử lý; `RESOLVED` đã giải quyết (khách có thể mở lại); `CLOSED` đã đóng, không đổi trạng thái được nữa; `ESCALATED` đã nâng lên sàn phân xử, chỉ nền tảng được đưa ra khỏi trạng thái này.',
 'ck_support_tickets_subject': 'Tiêu đề không rỗng.',
 'ck_support_ticket_messages_body': 'Nội dung tin không rỗng.',
 'ck_support_ticket_messages_side': 'Bên viết: `CUSTOMER`, `VENDOR`, `PLATFORM`.',
 # notifications
 'ck_user_notifications_action_link': 'Đường dẫn đích không rỗng.',
 'ck_user_notifications_action_type': 'Hành động: `VIEW_ORDER` xem đơn; `USE_VOUCHER` dùng voucher; `EXPLORE_VENDOR` xem gian hàng/khám phá HTX.',
 'ck_user_notifications_category': 'Nhóm: `ORDER` đơn hàng; `PROMOTION` khuyến mãi; `SYSTEM` hệ thống.',
 'ck_user_notifications_content': 'Nội dung không rỗng.',
 'ck_user_notifications_title': 'Tiêu đề không rỗng.',
 # outbox
 'ck_outbox_events_attempts_non_negative': 'Số lần đã thử không âm và số lần tối đa phải dương.',
 'ck_outbox_events_status': 'Trạng thái: `PENDING` chờ xử lý hoặc chờ thử lại; `PROCESSING` worker đang xử lý; `PROCESSED` xong; `FAILED` hết số lần thử.',
 # ai
 'ck_vendor_ai_quotas_plan_code': 'Gói: `FREE_STARTER` miễn phí 10 lượt; `AI_PACK_30`, `AI_PACK_100`, `AI_PACK_300` là các gói trả phí (30/100/300 lượt).',
 'ck_vendor_ai_quotas_remaining': 'Lượt còn lại không âm: không thể dùng lượt vượt quỹ.',
 'ck_vendor_ai_quotas_total_granted': 'Tổng lượt được cấp không âm.',
 'ck_vendor_ai_quotas_used': 'Lượt đã dùng không âm.',
 'uq_vendor_ai_quotas_vendor_id': 'Mỗi HTX chỉ có một quỹ lượt AI.',
 'ck_vendor_ai_purchases_credits_positive': 'Số lượt cộng thêm phải dương.',
 'ck_vendor_ai_purchases_payment_method': 'Hiện chỉ cho phép `VIETQR`.',
 'ck_vendor_ai_purchases_plan_code': 'Chỉ mua được ba gói trả phí `AI_PACK_30`, `AI_PACK_100`, `AI_PACK_300`.',
 'ck_vendor_ai_purchases_price_minor': 'Giá phải dương.',
 'ck_vendor_ai_purchases_status': 'Trạng thái: `COMPLETED` hoàn tất, `PENDING` chờ thanh toán, `CANCELLED` đã huỷ.',
}

# ---------------------------------------------------------------- giải thích FK  (name -> (cardinality or None, explanation))
F = {
 'shipments_sub_order_id_fkey': ('n–1 (đơn con có tối đa 1 vận đơn `FORWARD` và có thể thêm vận đơn `RETURN`)', 'Không xoá được đơn con còn vận đơn; muốn xoá phải xử lý vận đơn trước (thực tế đơn hàng không bị xoá).'),
 'shipments_order_id_fkey': (None, 'Không xoá được đơn tổng còn vận đơn.'),
 'shipments_vendor_id_fkey': (None, 'Không xoá được HTX còn vận đơn.'),
 'shipments_reconciliation_id_fkey': (None, 'Xoá phiên đối soát thì vận đơn vẫn còn, `reconciliation_id` về NULL (coi như chưa đối soát).'),
 'carrier_call_logs_shipment_id_fkey': (None, 'Không xoá được vận đơn còn nhật ký cuộc gọi.'),
 'fk_carrier_call_logs_assessment_shipment': (None, 'Khoá kép (`rto_assessment_id`, `shipment_id`) trỏ `rto_assessments(id, shipment_id)`: bắt buộc bản thẩm định thuộc đúng vận đơn của dòng nhật ký. Khi `rto_assessment_id` NULL ràng buộc không kiểm tra. Không xoá được bản thẩm định còn nhật ký.'),
 'fk_rto_assessments_shipment_vendor': ('1–1 (`uq_rto_assessments_shipment`)', 'Khoá kép (`shipment_id`, `vendor_id`) trỏ `shipments(id, vendor_id)`: vận đơn phải thuộc đúng HTX ghi trên bản thẩm định. Không xoá được vận đơn còn bản thẩm định.'),
 'fk_rto_assessments_sub_order_vendor': (None, 'Khoá kép (`sub_order_id`, `vendor_id`) trỏ `sub_orders(id, vendor_id)`: đơn con phải thuộc đúng HTX. Không xoá được đơn con còn bản thẩm định.'),
 'rto_assessments_assessed_by_user_id_fkey': (None, 'Không xoá được tài khoản cán bộ đã kết luận một bản thẩm định (giữ vết trách nhiệm).'),
 'rto_assessments_vendor_id_fkey': (None, 'Không xoá được HTX còn bản thẩm định.'),
 'disputes_buyer_id_fkey': (None, 'Không xoá được người mua còn tranh chấp.'),
 'disputes_decided_by_user_id_fkey': (None, 'Không xoá được tài khoản cán bộ đã quyết định một tranh chấp.'),
 'disputes_refund_id_fkey': ('1–0..1 (`uq_disputes_refund`: một hoàn tiền tối đa một tranh chấp)', 'Không xoá được yêu cầu hoàn tiền còn tranh chấp tham chiếu.'),
 'disputes_vendor_id_fkey': (None, 'Không xoá được HTX còn tranh chấp.'),
 'fk_disputes_return_shipment_vendor': (None, 'Khoá kép (`return_shipment_id`, `vendor_id`) trỏ `shipments(id, vendor_id)`: vận đơn thu hồi phải cùng HTX. Khi `return_shipment_id` NULL không kiểm tra. Không xoá được vận đơn thu hồi đang được tranh chấp tham chiếu.'),
 'fk_disputes_sub_order_buyer': (None, 'Khoá kép (`sub_order_id`, `buyer_id`) trỏ `sub_orders(id, buyer_id)`: người mua của tranh chấp phải đúng người mua của đơn con. Không xoá được đơn con còn tranh chấp.'),
 'fk_disputes_sub_order_vendor': (None, 'Khoá kép (`sub_order_id`, `vendor_id`) trỏ `sub_orders(id, vendor_id)`: HTX của tranh chấp phải đúng HTX của đơn con. Không xoá được đơn con còn tranh chấp.'),
 'dispute_evidence_dispute_id_fkey': (None, 'Không xoá được tranh chấp còn bằng chứng (và trigger cũng chặn xoá bằng chứng với người không phải quản trị).'),
 'dispute_evidence_media_asset_id_fkey': (None, 'Không xoá được tệp media còn được dùng làm bằng chứng. Khi cột NULL (dùng URL ngoài) không kiểm tra.'),
 'dispute_evidence_submitted_by_user_id_fkey': (None, 'Xoá tài khoản người nộp thì bằng chứng được giữ, `submitted_by_user_id` về NULL.'),
 'chat_conversations_customer_id_fkey': (None, 'Xoá tài khoản khách thì toàn bộ hội thoại của khách (và tin nhắn bên dưới) bị xoá theo.'),
 'chat_conversations_vendor_id_fkey': (None, 'Xoá HTX thì toàn bộ hội thoại của HTX bị xoá theo.'),
 'chat_conversations_last_product_id_fkey': (None, 'Xoá sản phẩm thì hội thoại giữ nguyên, `last_product_id` về NULL.'),
 'chat_messages_conversation_id_fkey': (None, 'Xoá hội thoại thì mọi tin nhắn bị xoá theo.'),
 'chat_messages_sender_user_id_fkey': (None, 'Xoá tài khoản người gửi thì các tin do tài khoản đó gửi bị xoá theo.'),
 'support_tickets_vendor_id_fkey': (None, 'Xoá HTX thì mọi phiếu hỗ trợ của HTX (và tin nhắn của phiếu) bị xoá theo.'),
 'support_tickets_customer_user_id_fkey': (None, 'Không xoá được tài khoản khách còn phiếu hỗ trợ.'),
 'support_tickets_product_id_fkey': (None, 'Xoá sản phẩm thì phiếu giữ nguyên, `product_id` về NULL.'),
 'support_ticket_messages_ticket_id_fkey': (None, 'Xoá phiếu thì mọi tin nhắn của phiếu bị xoá theo.'),
 'support_ticket_messages_author_user_id_fkey': (None, 'Xoá tài khoản người viết thì tin nhắn được giữ, `author_user_id` về NULL.'),
 'user_notifications_user_id_fkey': (None, 'Xoá tài khoản thì mọi thông báo của tài khoản bị xoá theo.'),
 'vendor_ai_quotas_vendor_id_fkey': ('1–1 (`uq_vendor_ai_quotas_vendor_id`)', 'Không xoá được HTX còn quỹ lượt AI.'),
 'vendor_ai_purchases_vendor_id_fkey': (None, 'Không xoá được HTX còn lịch sử mua gói AI.'),
 'vendor_ai_purchases_purchased_by_user_id_fkey': (None, 'Không xoá được tài khoản đã thực hiện giao dịch mua.'),
}

# ---------------------------------------------------------------- mục đích chỉ mục
I = {
 'idx_shipments_carrier_shipping_status': 'Lọc vận đơn theo hãng và trạng thái (màn hình đối soát/giám sát hãng).',
 'idx_shipments_cod_status': 'Tìm vận đơn theo trạng thái thu hộ COD.',
 'idx_shipments_order_id': 'Tra vận đơn của một đơn tổng; hỗ trợ chính sách RLS của khách.',
 'idx_shipments_reconciliation_id': 'Lấy các vận đơn thuộc một phiên đối soát.',
 'idx_shipments_sub_order_id': 'Tra vận đơn của một đơn con.',
 'idx_shipments_vendor_id': 'Danh sách vận đơn của HTX; hỗ trợ RLS của vendor.',
 'uq_shipments_forward_sub_order': 'Mỗi đơn con chỉ có một vận đơn chiều đi; vận đơn `RETURN` không bị giới hạn.',
 'uq_shipments_id_vendor': 'Mục tiêu của các khoá ngoại kép ghim bản ghi con về cùng HTX với vận đơn.',
 'uq_shipments_tracking_code': 'Mã vận đơn không trùng.',
 'idx_carrier_call_logs_assessment': 'Lấy nhật ký cuộc gọi của một bản thẩm định (chỉ dòng có bản thẩm định).',
 'idx_carrier_call_logs_shipment_called': 'Lấy nhật ký cuộc gọi của một vận đơn theo thời gian.',
 'idx_rto_assessments_assessed_by': 'Tra các bản thẩm định do một cán bộ kết luận, và hỗ trợ kiểm tra khoá ngoại.',
 'idx_rto_assessments_decide_by': 'Tác vụ nền tìm bản thẩm định `PENDING` đã quá hạn kết luận.',
 'idx_rto_assessments_status_created': 'Danh sách thẩm định theo trạng thái, mới nhất trước.',
 'idx_rto_assessments_sub_order': 'Tra thẩm định của một đơn con.',
 'idx_rto_assessments_vendor': 'Danh sách thẩm định của HTX theo trạng thái.',
 'uq_rto_assessments_id_shipment': 'Mục tiêu của khoá ngoại kép từ `carrier_call_logs` để ghim bản thẩm định về vận đơn.',
 'uq_rto_assessments_shipment': 'Mỗi vận đơn có tối đa một bản thẩm định.',
 'idx_disputes_auto_resolve': 'Tác vụ nền tìm ca fast-track còn `PENDING` đến hạn tự hoàn.',
 'idx_disputes_buyer_created': 'Lịch sử tranh chấp của một người mua; đếm hạn mức hoàn nhanh 12 tháng.',
 'idx_disputes_decide_by': 'Tác vụ nền tìm ca `PENDING` quá hạn 7 ngày để tự duyệt.',
 'idx_disputes_decided_by': 'Tra các ca do một cán bộ quyết định; hỗ trợ khoá ngoại.',
 'idx_disputes_retrieving_deadlines': 'Tác vụ nền tìm ca `RETRIEVING` quá hạn giao hàng thu hồi hoặc hạn HTX kiểm hàng.',
 'idx_disputes_return_shipment': 'Từ vận đơn thu hồi tra ngược về tranh chấp.',
 'idx_disputes_status_created': 'Hàng đợi của bàn phân xử theo trạng thái, mới nhất trước.',
 'idx_disputes_vendor': 'Danh sách tranh chấp của HTX theo thời gian.',
 'uq_disputes_code': 'Mã tranh chấp không trùng.',
 'uq_disputes_open_sub_order': 'Mỗi đơn con chỉ có một tranh chấp đang mở (`PENDING`, `APPROVED_WITH_RETURN`, `RETRIEVING`); sau khi bị bác hoặc duyệt không thu hồi mới mở lại được.',
 'uq_disputes_refund': 'Mỗi yêu cầu hoàn tiền chỉ gắn với một tranh chấp (giúp tác vụ bổ sung hồ sơ chạy lặp an toàn).',
 'idx_dispute_evidence_dispute': 'Lấy bằng chứng của một tranh chấp theo thứ tự nộp.',
 'idx_dispute_evidence_media_asset': 'Tra bằng chứng theo tệp media; hỗ trợ khoá ngoại (chỉ dòng có tệp).',
 'idx_dispute_evidence_submitted_by': 'Tra bằng chứng theo người nộp; hỗ trợ khoá ngoại (chỉ dòng có người nộp).',
 'idx_chat_conversations_customer_last_msg': 'Hộp thư của khách, sắp theo tin mới nhất.',
 'idx_chat_conversations_vendor_last_msg': 'Hộp thư của HTX, sắp theo tin mới nhất.',
 'uq_chat_conversations_customer_vendor': 'Mỗi cặp (khách, HTX) một hội thoại; cũng dùng tìm hội thoại sẵn có.',
 'idx_chat_messages_conversation_created': 'Tải tin nhắn của hội thoại theo thời gian.',
 'idx_chat_messages_unread': 'Tìm tin chưa đọc trong hội thoại khi đánh dấu đã đọc.',
 'idx_support_tickets_category': 'Đếm/lọc phiếu của HTX theo loại.',
 'idx_support_tickets_customer': 'Danh sách phiếu của khách, theo thời gian.',
 'idx_support_tickets_vendor_status': 'Danh sách phiếu của HTX theo trạng thái và thời gian.',
 'idx_support_ticket_messages_ticket': 'Tải luồng tin nhắn của phiếu theo thứ tự.',
 'idx_user_notifications_user_created': 'Danh sách thông báo của người dùng, mới nhất trước.',
 'idx_user_notifications_user_unread': 'Đếm/lọc thông báo chưa đọc (chỉ lập chỉ mục dòng `is_read = false`).',
 'idx_outbox_events_aggregate': 'Tra sự kiện outbox của một thực thể gốc.',
 'idx_outbox_events_pending_retry': 'Worker quét sự kiện theo trạng thái và `next_retry_at` đến hạn.',
 'uq_outbox_events_dedupe_key': 'Chống ghi trùng sự kiện.',
 'uq_vendor_ai_quotas_vendor_id': 'Một quỹ lượt cho mỗi HTX; cũng dùng tra quỹ theo HTX.',
 'idx_vendor_ai_purchases_vendor_created': 'Lịch sử mua gói của HTX, mới nhất trước.',
 'uq_vendor_ai_purchases_idempotency': 'Cùng khoá idempotency của một HTX chỉ tạo một giao dịch.',
}

# ---------------------------------------------------------------- RLS
RLS = {
 'shipments': 'Một chính sách `ALL` cho vai trò `boilerplate_app`: quản trị (`app.access_mode = admin`) toàn quyền; HTX (`vendor`) chỉ thấy/sửa vận đơn có `vendor_id` bằng `app.vendor_id` của phiên; khách (`customer`) chỉ thấy/sửa vận đơn thuộc đơn tổng có `buyer_id` bằng `app.user_id` của phiên. Vai trò `boilerplate_owner` (chạy migration) không bị chính sách áp (nhánh `CURRENT_USER = boilerplate_owner` luôn đúng, nhưng chính sách không gán cho vai trò này).',
 'carrier_call_logs': 'Một chính sách `ALL` cho `boilerplate_app` và `boilerplate_owner`: chủ sở hữu luôn qua; vai trò ứng dụng chỉ truy cập được khi `app.access_mode = admin`. HTX và khách không đọc được bảng này.',
 'rto_assessments': 'Chính sách `ALL`: đọc (USING) cho quản trị và cho HTX với bản ghi của chính mình (`vendor_id` = `app.vendor_id`); ghi (WITH CHECK) chỉ quản trị. Khách không truy cập được.',
 'disputes': 'Chính sách `ALL`: đọc (USING) cho quản trị, HTX với tranh chấp của mình (`vendor_id`) và khách với tranh chấp của mình (`buyer_id` = `app.user_id`); ghi (WITH CHECK) chỉ quản trị. Mọi thao tác ghi đi qua phiên quản trị của hệ thống.',
 'dispute_evidence': 'Chính sách `ALL`: đọc (USING) cho quản trị, HTX và khách có quan hệ với tranh chấp cha (tra qua `disputes`); ghi (WITH CHECK) chỉ quản trị.',
 'chat_conversations': 'Chính sách `ALL`: quản trị toàn quyền; HTX chỉ hội thoại có `vendor_id` bằng `app.vendor_id`; khách chỉ hội thoại có `customer_id` bằng `app.user_id` (cùng điều kiện cho đọc và ghi).',
 'chat_messages': 'Chính sách `ALL`: quản trị toàn quyền; HTX và khách chỉ thao tác tin nhắn của hội thoại mà mình là một bên (tra qua `chat_conversations`).',
 'support_tickets': 'Một chính sách `ALL` cho `boilerplate_app`: quản trị toàn quyền; HTX chỉ phiếu có `vendor_id` của mình; khách chỉ phiếu có `customer_user_id` = `app.user_id`.',
 'support_ticket_messages': 'Một chính sách `ALL` cho `boilerplate_app`: quản trị toàn quyền; HTX và khách chỉ thao tác tin nhắn của phiếu thuộc về mình (tra qua `support_tickets`).',
 'user_notifications': 'Chính sách `ALL`: quản trị và mọi phiên ở chế độ `vendor` truy cập tất cả dòng; khách (`customer`) chỉ dòng có `user_id` = `app.user_id`. Chế độ `vendor` không bị giới hạn theo `app.vendor_id` (mã nguồn có luồng HTX/quản trị ghi thông báo cho tài khoản khác, ví dụ đình chỉ gian hàng, từ chối sản phẩm).',
 'outbox_events': 'Chính sách `ALL`: mọi phiên ứng dụng ở chế độ `admin`, `customer` hoặc `vendor` đều đọc/ghi được (vì sự kiện được ghi từ luồng đặt hàng, thanh toán của khách và HTX); phiên không đặt `app.access_mode` bị từ chối.',
 'vendor_ai_quotas': 'Chính sách `ALL`: quản trị toàn quyền; HTX chỉ quỹ có `vendor_id` = `app.vendor_id`. Khách không truy cập được.',
 'vendor_ai_purchases': 'Chính sách `ALL`: quản trị toàn quyền; HTX chỉ giao dịch có `vendor_id` của mình. Khách không truy cập được.',
}
RLS['shipments'] = 'Một chính sách `ALL` cho vai trò `boilerplate_app`: quản trị (`app.access_mode = admin`) toàn quyền; HTX (`vendor`) chỉ thấy/sửa vận đơn có `vendor_id` bằng `app.vendor_id` của phiên; khách (`customer`) chỉ thấy/sửa vận đơn thuộc đơn tổng có `buyer_id` bằng `app.user_id` của phiên. Điều kiện cho đọc (USING) và ghi (WITH CHECK) giống nhau.'

TRG = {
 'trg_disputes_updated_at': 'Trước mỗi `UPDATE` tự gán `updated_at` (hàm dùng chung `set_homepage_updated_at()`).',
 'trg_disputes_deny_non_admin_delete': 'Trước mỗi `DELETE`, từ chối nếu phiên là vai trò ứng dụng `boilerplate_app` mà không ở chế độ `admin` (hàm `deny_non_admin_delete()`): dữ liệu tranh chấp không bị xoá bởi HTX/khách.',
 'trg_dispute_evidence_deny_non_admin_delete': 'Như trên, áp cho bằng chứng tranh chấp.',
 'trg_rto_assessments_updated_at': 'Trước mỗi `UPDATE` tự gán `updated_at`.',
 'trg_rto_assessments_deny_non_admin_delete': 'Chặn `DELETE` với phiên không phải quản trị.',
 'trg_support_tickets_escalation_guard': 'Trước mỗi `UPDATE`, với phiên `boilerplate_app` không phải quản trị: (1) không cho đổi trạng thái khỏi `ESCALATED`; (2) không cho đổi trạng thái khỏi `CLOSED`; (3) không cho đổi `vendor_id` hoặc `customer_user_id` ("phiếu không được đổi chủ"). Ném lỗi `insufficient_privilege`. Mục đích: cưỡng chế luật ở CSDL để đường ghi nào thêm sau này cũng không phá được (DR-0025 Q31).',
 'trg_vendor_ai_purchases_deny_non_admin_delete': 'Chặn `DELETE` với phiên không phải quản trị.',
 'trg_vendor_ai_quotas_updated_at': 'Trước mỗi `UPDATE` tự gán `updated_at`.',
 'trg_vendor_ai_quotas_deny_non_admin_delete': 'Chặn `DELETE` với phiên không phải quản trị.',
}

# ---------------------------------------------------------------- sinh
def esc(s):
    return str(s).replace('|', '\\|')

def parse_fk(defn):
    m = re.match(r'FOREIGN KEY \((.*?)\) REFERENCES (\w+)\((.*?)\)', defn)
    return [x.strip() for x in m.group(1).split(',')], m.group(2), [x.strip() for x in m.group(3).split(',')]

def idx_kind(d):
    uniq = 'UNIQUE' in d.split(' INDEX ')[0]
    part = ' WHERE ' in d
    if uniq and part: return 'unique, partial'
    if uniq: return 'unique'
    if part: return 'partial'
    return 'btree'

def idx_cols(d):
    m = re.search(r'USING (\w+) \((.*?)\)(?: WHERE (.*))?$', d)
    s = m.group(2)
    if m.group(1) != 'btree': s = m.group(1) + ': ' + s
    if m.group(3): s += ' — WHERE ' + m.group(3)
    return s

def sqlflat(s):
    return ' '.join(s.split())

counts = {}
out = []
def w(x=''): out.append(x)

names = GRP['tables']
w(f"# SD-33: {GRP['title']}")
w()
w('- **Mã sơ đồ:** SD-33')
w('- **Nhóm:** Cơ sở dữ liệu & ERD (Database)')
w(f'- **Số lượng bảng:** {len(names)} bảng (' + ', '.join(f'`{n}`' for n in names) + ')')
w('- **Nguồn đối chiếu:** `reports/schema/schema-catalog.json` (trích từ PostgreSQL đã chạy toàn bộ migration — kiểu, NULL, mặc định, ràng buộc, chỉ mục, RLS, trigger); các file Drizzle `apps/api/src/core/database/schema/{shipments,disputes,chat,support-tickets,user-notifications,vendor-ai-quotas,outbox-events}.ts`; mã nghiệp vụ trong `apps/api/src/modules/**`; `docs/ai/decisions` (DR-0025, DR-0046, DR-0047, DR-0057).')
w()
w('---')
w()
w('## 1. Sơ đồ')
w()
w(f"![{GRP['title']}](../image/SD-33.png)")
w()
w('*Hình 6.5. Sơ đồ thực thể – liên kết (ERD 4) — Vận đơn, Tranh chấp, RTO, Chat, Hỗ trợ, Thông báo, Outbox và Hạn mức AI (13 bảng).*  ')
w('*Nguồn: nhóm xây dựng từ schema PostgreSQL thực tế của dự án; bản nguồn có thể sửa: [`SD-33.drawio`](../drawio/SD-33.drawio).*')
w()
w('Cách đọc sơ đồ:')
w()
w('- Mỗi hộp là một bảng; cột được đánh dấu `PK` (khoá chính), `FK` (khoá ngoại), `UQ` (có ràng buộc duy nhất); dấu `?` sau tên cột nghĩa là cột cho phép NULL.')
w('- Đường nối có chân chim `─<` là khoá ngoại **bắt buộc** (NOT NULL): mỗi bản ghi con phải có đúng một bản ghi cha. Đường `─o<` (vòng tròn ở đầu cha) là khoá ngoại **tuỳ chọn** (cho phép NULL).')
w('- Hộp màu xám, viền nét đứt là bảng thuộc sơ đồ khác (`users`, `vendors`, `orders`, `sub_orders`, `products`, `refunds`, `media_assets`, `carrier_reconciliations`...), chỉ vẽ để thể hiện điểm nối.')
w('- Các khoá ngoại kép (hai cột cùng trỏ một bảng cha để ghim vendor/buyer, ví dụ `fk_disputes_sub_order_vendor`) được mô tả chi tiết ở mục 3.')
w()
w('---')
w()
w('## 2. Tổng quan quan hệ')
w()
w('Nhóm gồm bốn cụm chức năng, nối với phần còn lại của hệ thống chủ yếu qua `users`, `vendors`, `orders`/`sub_orders` và `refunds`.')
w()
w('**Vận đơn và hàng hoàn.** `shipments` là bảng trung tâm của cụm. Mỗi đơn con (`sub_orders`) có đúng một vận đơn chiều đi `FORWARD` (quan hệ 1–1 do chỉ mục duy nhất từng phần) và có thể có thêm các vận đơn thu hồi `RETURN` (1–n). Vận đơn tuỳ chọn thuộc một phiên đối soát COD (`carrier_reconciliations`, n–0..1, xoá phiên thì `reconciliation_id` về NULL). Khi hàng giao thất bại và quay về HTX, tác vụ nền tạo một `rto_assessments` cho vận đơn đó (1–1) và các dòng `carrier_call_logs` (1–n) tương ứng các lần giao hụt; mỗi dòng nhật ký thuộc một vận đơn và, nếu có, bản thẩm định của chính vận đơn đó (khoá kép đảm bảo điều này). Tiền hoàn do RTO được xử lý ở phân hệ thanh toán, không lưu trong cụm này.')
w()
w('**Tranh chấp.** Khi khách yêu cầu hoàn tiền vì chất lượng, hệ thống mở một `disputes` (n–1 tới `sub_orders`; tối đa một ca đang mở trên mỗi đơn con; 1–0..1 với `refunds`). Mỗi tranh chấp có nhiều `dispute_evidence` (1–n). Nếu bàn phân xử duyệt "kèm thu hồi", một vận đơn `RETURN` mới được tạo và gắn vào `disputes.return_shipment_id`; ca đi qua `RETRIEVING` cho tới khi HTX xác nhận nhận lại hàng. Các khoá ngoại kép bắt buộc người mua, HTX và vận đơn thu hồi cùng khớp với đơn con.')
w()
w('**Chat và hỗ trợ.** `chat_conversations` nối một khách (`users`) với một HTX (`vendors`), tối đa một hội thoại cho mỗi cặp, chứa nhiều `chat_messages` (1–n). `support_tickets` là phiếu hỗ trợ sau bán của một khách gửi tới một HTX, chứa nhiều `support_ticket_messages` (1–n); `order_ref` là văn bản tự do chứ không phải khoá ngoại. `user_notifications` thuộc một tài khoản (n–1 tới `users`).')
w()
w('**Outbox và hạn mức AI.** `outbox_events` không có khoá ngoại nào: nó trỏ đa hình tới thực thể gốc bằng `aggregate_type` + `aggregate_id` để worker gửi email/huỷ phiên thanh toán sau khi transaction nghiệp vụ commit. `vendor_ai_quotas` là quỹ lượt AI của HTX (1–1 với `vendors`), còn `vendor_ai_purchases` là các lần mua gói (n–1 với `vendors`, n–1 với `users` người mua); hai bảng này **không** có khoá ngoại với nhau — chúng chỉ liên hệ qua `vendor_id`, và khi một giao dịch mua hoàn tất, mã ứng dụng cộng lượt vào quỹ.')
w()
w('Luồng chính: (1) đặt hàng → `shipments` → giao thành công → khách khiếu nại trong 72 giờ → `disputes` + `dispute_evidence` → duyệt/bác (có thể kèm vận đơn `RETURN`); (2) giao thất bại 3 lần → `RETURNING`/`RETURNED` → `rto_assessments` + `carrier_call_logs` → kết luận lỗi khách/lỗi hãng; (3) mọi sự kiện vòng đời đơn sinh `user_notifications` và `outbox_events`.')
w()
w('---')
w()
w('## 3. Từ điển dữ liệu')
w()
w('Quy ước các bảng: cột "Ràng buộc" gộp PK/FK/UQ/CHECK áp dụng cho cột; kiểu và giá trị mặc định lấy nguyên văn từ catalog PostgreSQL (`::text`, `::jsonb`... là phép ép kiểu của PostgreSQL, không ảnh hưởng ý nghĩa).')
w()

total_cols = {}
for i, name in enumerate(names, 1):
    t = TABLES[name]
    meta = T[name]
    cm = C[name]
    cnames = [c['name'] for c in t['columns']]
    missing = [c for c in cnames if c not in cm]
    extra = [c for c in cm if c not in cnames]
    if missing or extra:
        sys.exit(f'{name}: thiếu mô tả cột {missing}, thừa {extra}')
    total_cols[name] = len(cnames)

    w(f'### 3.{i} `{name}` — {meta["vn"]}')
    w()
    w(f'**Mục đích.** {meta["purpose"]}')
    w()
    w(f'**Module sở hữu.** {meta["module"]}')
    w()
    w(f'**Vòng đời bản ghi.** {meta["life"]}')
    w()
    w(f'**Số cột:** {len(cnames)}.')
    w()

    # per-column constraint labels
    cons = t['constraints']
    label = {c: [] for c in cnames}
    for k in cons:
        if k['type'] == 'p':
            for c in k['cols']: label[c].append('PK')
        elif k['type'] == 'u':
            if len(k['cols']) == 1:
                label[k['cols'][0]].append(f'UQ `{k["name"]}`')
            else:
                for c in k['cols']: label[c].append(f'UQ `{k["name"]}` (cùng {", ".join(k["cols"])})')
        elif k['type'] == 'f':
            lc, rt, rc = parse_fk(k['def'])
            for c in lc:
                label[c].append(f'FK → `{rt}.{rc[lc.index(c)]}`' + (f' (khoá kép `{k["name"]}`)' if len(lc) > 1 else ''))
        elif k['type'] == 'c':
            for c in k['cols']: label[c].append(f'CHECK `{k["name"]}`')
    # unique indexes that are not constraints
    for ix in t['indexes']:
        d = ix['def']
        if 'UNIQUE' in d.split(' INDEX ')[0] and not ix['name'].endswith('_pkey') and not any(k['name'] == ix['name'] for k in cons):
            cl = idx_cols(d)
            cs = re.search(r'\((.*?)\)', d.split('USING')[1]).group(1).split(', ')
            tag = f'UQ `{ix["name"]}`' + (' (từng phần)' if ' WHERE ' in d else '') + (f' (cùng {", ".join(cs)})' if len(cs) > 1 else '')
            for c in cs: label[c].append(tag)

    w('| # | Cột | Kiểu | NULL | Mặc định | Ràng buộc (PK/FK/UQ/CHECK) | Ý nghĩa |')
    w('|---|---|---|---|---|---|---|')
    for n, c in enumerate(t['columns'], 1):
        default = f'`{esc(c["default"])}`' if c['default'] is not None else '—'
        w(f'| {n} | `{c["name"]}` | `{c["type"]}` | {"NOT NULL" if c["not_null"] else "NULL"} | {default} | {esc("; ".join(label[c["name"]]) or "—")} | {esc(cm[c["name"]])} |')
    w()

    fks = [k for k in cons if k['type'] == 'f']
    w('**Khoá ngoại**')
    w()
    if fks:
        w('| Tên | Cột | Tham chiếu | Bắt buộc? | ON DELETE | ON UPDATE | Bản số | Giải thích (khi xoá bản ghi cha) |')
        w('|---|---|---|---|---|---|---|---|')
        nn = {c['name']: c['not_null'] for c in t['columns']}
        for k in fks:
            lc, rt, rc = parse_fk(k['def'])
            if k['name'] not in F: sys.exit('thiếu FK ' + k['name'])
            card, expl = F[k['name']]
            req = 'Có' if all(nn[c] for c in lc) else ('Không (cột cho phép NULL)' if len(lc) == 1 else 'Không (có cột cho phép NULL; NULL thì bỏ qua kiểm tra)')
            card = card or 'n–1'
            w(f'| `{k["name"]}` | {", ".join(f"`{c}`" for c in lc)} | `{rt}({", ".join(rc)})` | {req} | {ACT[k["on_delete"]]} | {ACT[k["on_update"]]} | {card} | {esc(expl)} |')
    else:
        w('Bảng không có khoá ngoại. ' + ('`aggregate_id` trỏ đa hình tới thực thể gốc và không được CSDL kiểm tra.' if name == 'outbox_events' else ''))
    w()

    chk = [k for k in cons if k['type'] == 'c']
    uqc = [k for k in cons if k['type'] == 'u']
    w('**Ràng buộc CHECK và UNIQUE**')
    w()
    if chk or uqc:
        w('| Tên | Loại | Định nghĩa | Ý nghĩa |')
        w('|---|---|---|---|')
        for k in chk + uqc:
            if k['name'] not in K: sys.exit('thiếu ràng buộc ' + k['name'])
            w(f'| `{k["name"]}` | {"CHECK" if k["type"] == "c" else "UNIQUE"} | `{esc(sqlflat(k["def"]))}` | {esc(K[k["name"]])} |')
    else:
        w('Không có.')
    w()

    w('**Chỉ mục**')
    w()
    w('| Tên | Cột | Loại | Mục đích |')
    w('|---|---|---|---|')
    for ix in sorted(t['indexes'], key=lambda x: x['name']):
        if ix['name'].endswith('_pkey'):
            w(f'| `{ix["name"]}` | {idx_cols(ix["def"])} | unique (khoá chính) | Chỉ mục của khoá chính `id`. |')
            continue
        if ix['name'] not in I: sys.exit('thiếu chỉ mục ' + ix['name'])
        w(f'| `{ix["name"]}` | {esc(idx_cols(ix["def"]))} | {idx_kind(ix["def"])} | {esc(I[ix["name"]])} |')
    w()

    w('**RLS (Row Level Security)**')
    w()
    w(f'ENABLE: {"có" if t["rls"] else "không"}; FORCE: {"có" if t["force_rls"] else "không"} (FORCE nghĩa là chính chủ bảng cũng chịu chính sách, trừ nhánh dành riêng cho `boilerplate_owner` trong biểu thức).')
    w()
    w('| Chính sách | Lệnh | Vai trò | Quy tắc |')
    w('|---|---|---|---|')
    for p in t['policies']:
        w(f'| `{p["name"]}` | {p["cmd"]} | {", ".join(f"`{r}`" for r in p["roles"])} | {esc(RLS[name])} |')
    w()
    w('Biểu thức `USING` (điều kiện đọc/sửa/xoá hàng) và `WITH CHECK` (điều kiện hàng ghi vào) trong catalog đều bắt đầu bằng nhánh `CURRENT_USER = boilerplate_owner → true`.')
    w()

    w('**Trigger**')
    w()
    if t['triggers']:
        w('| Tên | Thời điểm | Hàm | Tác dụng |')
        w('|---|---|---|---|')
        for tr in t['triggers']:
            m = re.search(r'(BEFORE|AFTER) (\w+) ON .*? EXECUTE FUNCTION (\w+\(\))', tr['def'])
            if tr['name'] not in TRG: sys.exit('thiếu trigger ' + tr['name'])
            w(f'| `{tr["name"]}` | {m.group(1)} {m.group(2)} (mỗi hàng) | `{m.group(3)}` | {esc(TRG[tr["name"]])} |')
    else:
        w('Không có.')
    w()

w('---')
w()
w('## 4. Quy ước chung')
w()
w('- **Khoá chính:** mọi bảng có cột `id uuid` mặc định `gen_random_uuid()`; không dùng số tự tăng.')
w('- **Tiền tệ:** các cột `*_minor` là số nguyên `bigint` theo đơn vị nhỏ nhất của tiền tệ (VND không có phần lẻ nên bằng số đồng); mã tiền tệ `character(3)` theo ISO 4217, mặc định `VND`. Chưa có bảng nào trong nhóm lưu số thực dấu phẩy động cho tiền.')
w('- **Thời gian:** mọi mốc thời gian là `timestamp with time zone` (UTC trong CSDL). `created_at` mặc định `now()`; `updated_at` được trigger `set_homepage_updated_at()` gán (ở `disputes`, `rto_assessments`, `vendor_ai_quotas`) hoặc do mã ứng dụng gán (các bảng còn lại).')
w('- **Liệt kê giá trị bằng `text` + CHECK:** dự án không dùng kiểu `ENUM` của PostgreSQL; mỗi tập giá trị là cột `text` với ràng buộc `CHECK (... = ANY (ARRAY[...]))`, khai báo trùng bằng kiểu hợp (union) TypeScript. Thêm giá trị mới cần migration sửa CHECK.')
w('- **Xoá dữ liệu:** dữ liệu tài chính và hồ sơ trách nhiệm dùng `ON DELETE RESTRICT` (không xoá được cha khi còn con); dữ liệu phụ thuộc cá nhân (chat, thông báo, tin nhắn phiếu) dùng `CASCADE`; liên kết tuỳ chọn tới sản phẩm hay tài khoản người nộp dùng `SET NULL`. Các bảng tranh chấp, thẩm định RTO, bằng chứng, hạn mức/lịch sử mua AI còn có trigger `deny_non_admin_delete()` chặn xoá với vai trò ứng dụng không phải quản trị.')
w('- **Ghim chủ sở hữu bằng khoá ngoại kép:** để một bản ghi con không thể trỏ nhầm sang dữ liệu của HTX/khách khác, dự án tạo chỉ mục duy nhất phụ (`uq_shipments_id_vendor`, `uq_rto_assessments_id_shipment`, `uq_sub_orders_id_vendor`...) làm đích cho khoá ngoại gồm hai cột (ví dụ `fk_disputes_sub_order_vendor`).')
w('- **Ảnh chụp (snapshot) JSONB:** địa chỉ gửi/nhận (`shipments`), thẻ sản phẩm trong chat (`chat_messages.product_payload`), tên và giá gói AI (`vendor_ai_purchases`) được chép tại thời điểm phát sinh để không đổi khi dữ liệu gốc đổi.')
w('- **Hành vi tác nhân:** các quyết định của hệ thống tự động mang `SYSTEM_CRON` trong cột `decided_by_actor`/`assessed_by_actor`; khi đó cột `*_user_id` tương ứng phải NULL (được CHECK cưỡng chế).')
w('- **RLS:** mọi bảng bật `ENABLE` và `FORCE ROW LEVEL SECURITY`. Ứng dụng đặt biến phiên `app.access_mode` (`admin`/`vendor`/`customer`), `app.vendor_id`, `app.user_id` ở đầu mỗi transaction; chính sách so sánh với các biến này. Vai trò `boilerplate_owner` (chủ schema, dùng cho migration) luôn qua.')
w('- **Đơn vị và ngưỡng nghiệp vụ trong mã (có thể đổi):** ca hoàn nhanh ≤ 150.000 đ, tự hoàn sau 2 giờ, hạn mức 2 ca/12 tháng, hạn quyết định 7 ngày, thu hồi 48 giờ, thẩm định RTO 3 ngày; đều là hằng số trong `modules/disputes` và `modules/payments/refunds/dispute-intake.ts`, không lưu trong CSDL.')
w()
w('---')
w()
w('## 5. Điều chỉnh so với bản cũ')
w()
w('Bản cũ của tài liệu này (chỉ gồm một khối Mermaid và vài dòng giải thích) được thay hoàn toàn. Các điểm bản cũ sai hoặc thiếu so với schema thực tế:')
w()
w('1. **`rto_assessments` mô tả sai.** Bản cũ viết bảng này ghi kết quả kiểm tra hàng hoàn (`RESELLABLE`, `DISCARDED`, `MISMATCH`). Thực tế các giá trị đó nằm ở `shipments.return_condition`; `rto_assessments` quy lỗi (`PENDING`, `CUSTOMER_FAULT`, `CARRIER_FAULT`, `CLOSED`) và lưu số tiền cước.')
w('2. **`carrier_call_logs` mô tả sai.** Bản cũ nói nhật ký phục vụ "quy tắc 3 lần giao thất bại". Thực tế bảng lưu cuộc gọi của bưu tá tới khách làm bằng chứng cho bản thẩm định RTO; quy tắc 3 lần nằm ở `shipments.delivery_attempts` và mã `mock-carrier.service.ts`.')
w('3. **Quan hệ `vendor_ai_quotas ||--o{ vendor_ai_purchases` không tồn tại.** Hai bảng không có khoá ngoại với nhau; cả hai cùng trỏ `vendors` (`vendor_id`).')
w('4. **`outbox_events` mô tả quá rộng.** Bản cũ liệt kê "đồng bộ chỉ mục, đẩy thông báo"; kiểu sự kiện trong mã chỉ gồm bốn loại email đơn hàng và `CANCEL_GATEWAY_PAYMENT_INTENT`.')
w('5. **Thiếu nhiều khoá ngoại ở sơ đồ cũ.** Sơ đồ cũ chỉ vẽ 5 quan hệ nội bộ. Thực tế nhóm có 34 khoá ngoại, trong đó có bảy khoá ở `disputes`, bốn ở `rto_assessments` và nhiều khoá ngoại kép; sơ đồ cũ cũng không thể hiện `dispute_evidence.media_asset_id` cho phép NULL (đúng một trong `media_asset_id`/`external_url` được điền).')
w('6. **Mô tả bằng chứng hai phía.** Bản cũ nói bằng chứng từ cả `BUYER` và `VENDOR`; CHECK cho phép thêm `PLATFORM`, nhưng mã nguồn hiện chỉ ghi `BUYER`.')
w('7. **Cột bổ sung từ migration 0051 (DR-0057)** bản cũ không có: `shipments.direction/returned_at/return_received_at/return_condition`, `rto_assessments.decide_by_at/assessed_by_actor`, `disputes.decide_by_at/retrieval_pick_by_at/vendor_review_by_at`.')
w('8. **Cột/ràng buộc mới được bổ sung:** toàn bộ kiểu dữ liệu, mặc định, NULL, CHECK, chỉ mục, RLS và trigger (bản cũ chỉ liệt kê vài cột khoá).')
w('9. **Sơ đồ ERD không còn dùng Mermaid:** hình ở mục 1 được sinh từ schema thực (file `.drawio` đính kèm); mã Mermaid cũ bị bỏ.')
w()
w('Điểm còn chưa rõ trong mã nguồn: giá trị `CLOSED` của `rto_assessments.status` (chưa thấy nơi ghi); việc ghi `dispute_evidence.submitted_by_side = VENDOR/PLATFORM` và cột `caption`; cột `support_tickets.deleted_at` (không thấy nơi gán); `support_ticket_messages.media` (các hàm thêm tin chưa ghi); ý nghĩa chi tiết của hai loại phiếu `RETURN` và `RTO` ngoài tên gọi.')

OUT.write_text('\n'.join(out) + '\n', encoding='utf-8')
print('OK', OUT)
for n in names:
    print(n, total_cols[n])


# The report has one version: drop any "so với bản cũ" section.
import subprocess as _sp, sys as _sys, os as _os
_sp.run([_sys.executable, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "strip_history.py"),
         _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "..", "docs", "SD-33.md")], check=True)
