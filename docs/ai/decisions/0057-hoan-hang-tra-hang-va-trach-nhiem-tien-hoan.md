---
id: DR-0057
title: Hàng hoàn (RTO) và hàng thu hồi chỉ chốt tiền khi hàng về tới HTX; HTX chịu tiền hoàn do lỗi mình, sàn chịu cước bom hàng COD
status: Đã chốt
date: 2026-11-24
lane: payments
author: Solution Architect / Opus 5.5
scope: apps/api/src/modules/logistics, apps/api/src/modules/disputes, apps/api/src/modules/payments/refunds, apps/api/src/modules/payments/ledger, apps/api/src/modules/vendor-finance, apps/api/src/modules/checkout
---

## Bối cảnh

Rà vòng đời đơn hàng ([docs/feature/order-lifecycle.md](../../feature/order-lifecycle.md)) cho thấy code lệch spec ở ba chỗ có dòng tiền:

1. Hãng báo `RETURNED` thì đơn con thành `CANCELLED`, không cộng kho, không hoàn tiền đơn trả trước (`logistics/services/mock-carrier.service.ts:178-188`).
2. Duyệt "kèm thu hồi" hoàn tiền ngay lúc duyệt, ca kẹt ở `RETRIEVING` (`payments/refunds/refund.service.ts:353-384`). Spec US-7.2 ghi "chỉ hoàn tiền sau khi bưu cục xác nhận thu hồi hàng thành công".
3. Tiền hoàn chỉ trừ `PLATFORM_ESCROW`, không trừ sổ HTX (`payments/ledger/financial-ledger.service.ts:385-424`). Spec 7.1 ghi "toàn bộ tiền hoàn do lỗi của HTX do HTX chịu".

Spec ([OCOPify_Functional_Specification.md](../../business-docs/OCOPify_Functional_Specification.md) §7.1, §7.2; [07_COD_Logistics_Reconciliation_Spec.md](../../business-docs/handover_docs/07_COD_Logistics_Reconciliation_Spec.md) §3, §5) trả lời phần lớn. Các chỗ spec bỏ ngỏ được người chốt trong phiên ngày 2026-11-24 theo khuyến nghị; DR này ghi lại cả hai nguồn.

## Quyết định

### A. Hàng hoàn do giao thất bại (RTO)

| #   | Quyết định                                                                                                                                                                                                                                      | Nguồn                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| A1  | Giao thất bại lần thứ 3 thì vận đơn tự sang `RETURNING`. Với GHN (DR-0050) hãng tự làm; mock carrier phải giả lập đúng như vậy                                                                                                                  | Spec 7.2                                                |
| A2  | Hãng báo `RETURNED` chưa đóng đơn con. HTX bấm "Đã nhận lại hàng hoàn" thì đơn con thành **`RETURNED`** (không phải `CANCELLED`), cộng lại kho, giữ kho `RELEASED` lý do `RTO_RETURNED`. Không ghi `cancel_initiator`, không tính vào tỷ lệ huỷ | Spec 7.2, COD spec §3; khuyến nghị 1c                   |
| A3  | Đơn trả trước: khi hãng báo `RETURNED`, tạo hoàn tiền `PENDING` lý do `RTO_RETURNED`. Tiền chốt khi có kết luận RTO: `CUSTOMER_FAULT` hoàn `payable − cước chiều đi − cước chiều về`; `CARRIER_FAULT` hoàn 100%, hãng chịu cước                 | Spec 7.2; khuyến nghị 1b                                |
| A4  | Bàn phân xử có **3 ngày** kể từ `RETURNED` để kết luận. Quá hạn, hệ thống mặc định `CUSTOMER_FAULT` (actor `SYSTEM_CRON`)                                                                                                                       | Khuyến nghị 1b                                          |
| A5  | Cước chiều về = **50% cước chiều đi** cho tới khi hãng trả cước thật (GHN `Fee` trong webhook)                                                                                                                                                  | Spec 7.2                                                |
| A6  | Đơn COD lỗi khách: không thu được cước, **sàn chịu** cước hai chiều. HTX không bị ghi nợ cước RTO trong ca này. Thay `isVendorLiableForRto` cho khớp                                                                                            | Spec 7.2 "HTX không phải chịu ship oan"; khuyến nghị 1a |
| A7  | Khách có **2 lần `CUSTOMER_FAULT` trong 12 tháng trượt** thì mất quyền COD (`isCodEligible = false`) cho tới khi hết cửa sổ                                                                                                                     | Khuyến nghị 1a                                          |

### B. Trả hàng và khiếu nại

| #   | Quyết định                                                                                                                                                                                           | Nguồn                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| B1  | API chỉ nhận yêu cầu hoàn khi đơn con `DELIVERED`, trong **72 giờ** từ `delivered_at`, escrow `HOLDING`. Khách đã bấm "Đã nhận và hài lòng" (`COMPLETED`) thì mất quyền                              | Spec 7.1                                            |
| B2  | Duyệt "kèm thu hồi": hoàn tiền giữ `PROCESSING`, escrow giữ `FROZEN`, ca sang `RETRIEVING`, tạo vận đơn chiều về                                                                                     | Spec US-7.2                                         |
| B3  | Vận đơn chiều về tới HTX: HTX bấm "Đã nhận lại hàng", chọn **còn bán được** (cộng kho) hoặc **huỷ bỏ** (không cộng kho). Khi đó hoàn tiền `SUCCEEDED`, đơn con `RETURNED`, ca `APPROVED_WITH_RETURN` | COD spec §5; khuyến nghị 2b                         |
| B4  | HTX thấy hàng không đúng mô tả: bấm "Hàng không khớp khiếu nại", ca quay về bàn phân xử, tiền vẫn bị giữ                                                                                             | Khuyến nghị 2a                                      |
| B5  | HTX không phản hồi trong **48 giờ** từ lúc hàng về: hệ thống xác nhận thay theo B3, lựa chọn "huỷ bỏ"                                                                                                | Mở rộng của khuyến nghị 2a, để tiền khách không kẹt |
| B6  | Khách không giao hàng cho bưu tá trong **48 giờ** từ lúc tạo vận đơn thu hồi: bác khiếu nại, hoàn tiền `FAILED`, đơn con về `DELIVERED`, escrow `HOLDING`                                            | Khuyến nghị 2c                                      |
| B7  | Quá **7 ngày** từ lúc mở mà bàn phân xử chưa quyết: tự duyệt, áp quy tắc như cán bộ duyệt (≤150k không thu hồi, >150k thu hồi)                                                                       | Spec 7.1                                            |
| B8  | Cán bộ được duyệt **một phần**: nhập số tiền ≤ giá trị thực trả của đơn con. Phần còn lại vẫn giải ngân cho HTX                                                                                      | Spec 7.1                                            |

### C. Ai chịu tiền hoàn

| #   | Quyết định                                                                                                                                                  | Nguồn                                     |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| C1  | Hoàn tiền do lỗi HTX (hư hại kể cả do vận chuyển, cận date, thiếu/sai hàng): **HTX chịu toàn bộ** số tiền hoàn. Sàn trả lại hoa hồng tương ứng phần bị hoàn | Spec 7.1; khuyến nghị 4a                  |
| C2  | Hư hại do vận chuyển giữ nguyên là lỗi HTX như spec. Đòi bồi thường hãng là việc ngoài hệ thống                                                             | Spec 7.1; câu 4b không có khuyến nghị đổi |
| C3  | Cước thu hồi hàng ghi nợ HTX, cấn trừ vào kỳ chi trả kế tiếp (cùng khuôn `SHIPPING_DEBT_RETURN`)                                                            | Spec 7.1, chức năng cấn trừ cước          |
| C4  | Không hoàn tiền trên đơn con escrow `RELEASED` qua luồng khách. B1 đã bảo đảm điều này vì escrow giữ ≥ 72 giờ và cửa sổ khiếu nại cũng 72 giờ               | Spec 7.1 + escrow 72h                     |

## Vì sao

- Mọi lựa chọn ở cột "Spec" là để code khớp spec đã ký; không có lý do kỹ thuật để lệch.
- Chốt tiền khi hàng về tới HTX (A2, A3, B3) là điểm duy nhất cả hai phía có bằng chứng vật lý. Hoàn trước khi hàng về để sàn gánh rủi ro khách không trả hàng.
- Sàn chịu cước bom hàng COD (A6) vì spec cấm bắt HTX chịu cước oan, còn khách COD không có tiền nằm ở sàn để trừ. Khoá COD (A7) giới hạn thiệt hại của sàn.
- Hạn mặc định (A4, B5, B6, B7) tồn tại để không ca nào treo tiền vô thời hạn.

## Phương án đã loại và vì sao

| Phương án                                                     | Vì sao loại                                                                                                                                                                   |
| :------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Giữ `CANCELLED` cho đơn con hàng hoàn                         | Spec có trạng thái "Đã chuyển hoàn" riêng; `CANCELLED` lẫn với huỷ trước giao và làm báo cáo tỷ lệ huỷ phải đoán                                                              |
| Hoàn tiền RTO ngay khi hãng báo `RETURNED`, chưa chờ kết luận | Không trừ được cước khi lỗi khách; phải truy thu sau                                                                                                                          |
| HTX chịu cước bom hàng COD                                    | Trái spec 7.2                                                                                                                                                                 |
| Sàn không trả lại hoa hồng phần bị hoàn                       | HTX vừa mất tiền hàng vừa trả hoa hồng cho một giao dịch không thành; công thức `splitRefund` có sẵn (sàn trả lại `floor(số tiền × tỷ lệ hoa hồng)`) đúng với C1 nên được giữ |
| Truy thu HTX sau khi đã chi trả                               | Không cần nếu chặn đúng 72 giờ (C4); thêm nợ xấu                                                                                                                              |

## Phạm vi ảnh hưởng

- File chạm: xem [plan/13-vong-doi-don-hang-khop-spec.md](../../../plan/13-vong-doi-don-hang-khop-spec.md).
- Có đổi hợp đồng API / schema: **có**. Cột chiều vận đơn, lý do hoàn `RTO_RETURNED`, mốc nhận hàng hoàn, mốc hạn RTO, endpoint HTX nhận hàng, trường số tiền duyệt. Nghiệp vụ đã chốt; chi tiết migration duyệt theo từng pha của plan 13.
- Phụ thuộc DR-0050 (GHN, đang `Đề xuất`): mọi xử lý sự kiện vận đơn đi qua một hàm chung, để adapter GHN dùng lại.

## Ghi chú thi công (2026-11-24)

- Doanh thu HTX chỉ ghi sổ lúc chi trả (`recordSubOrderEscrowRelease`). Hoàn toàn bộ trước chi trả để escrow `REFUNDED`, đơn không vào kỳ chi trả: C1 đúng mà không cần bút toán trừ HTX. Chỉ hoàn một phần (B8) mới cần trừ ở kỳ chi trả và ghi dòng `REFUND` vào sổ HTX. Không thêm loại bút toán mới.
- Migration `0051_order_lifecycle_returns.sql` gồm: `shipments.direction`, `returned_at`, `return_received_at`, `return_condition`; lý do hoàn `RTO_RETURNED`; `rto_assessments.decide_by_at`, `assessed_by_actor`; `disputes.decide_by_at`, `retrieval_pick_by_at`, `vendor_review_by_at`.
- Thẩm định RTO vẫn do job mở (mỗi 10 phút); hạn 3 ngày tính từ `shipments.returned_at`.
- Cước thu hồi (C3) tạm bằng cước chiều đi.
- Chưa có hạn tự xác nhận khi HTX không bấm "Đã nhận lại hàng hoàn" (A2); tiền RTO không phụ thuộc bước này.

## Docs đã cập nhật kèm

- [x] `docs/feature/order-lifecycle.md`
- [x] `plan/13-vong-doi-don-hang-khop-spec.md`
- [ ] `docs/ai/LANES.md` (khi bắt đầu thi công)
