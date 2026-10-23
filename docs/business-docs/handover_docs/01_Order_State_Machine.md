# Sơ đồ Chuyển trạng thái Đơn hàng (Order State Machine)

Tài liệu này mô tả vòng đời của một Đơn hàng con (Sub-order) trên nền tảng OCOPify. Sơ đồ quy định các trạng thái tiêu chuẩn từ khi khởi tạo giỏ hàng cho đến khi dòng tiền được phân bổ (Payout) hoặc hoàn trả (Refund).

```mermaid
stateDiagram-v2
    [*] --> TAO_DON_MOI: Khách tạo Master Order

    TAO_DON_MOI --> CHO_THANH_TOAN: Đơn Online (VietQR/Ví - Giữ chỗ 15p)
    CHO_THANH_TOAN --> DON_BI_HUY: Quá 15p / Khách hủy (Nhả tồn kho)
    CHO_THANH_TOAN --> DA_THANH_TOAN: Webhook IPN Thành công
    DA_THANH_TOAN --> CHO_XAC_NHAN: Sinh mã vận đơn

    TAO_DON_MOI --> CHO_XAC_NHAN: Đơn COD (Tự động duyệt giỏ & Sinh mã vận đơn)

    CHO_XAC_NHAN --> DON_BI_HUY: Quá 24h HTX không xác nhận (Auto-cancel)
    CHO_XAC_NHAN --> DON_BI_HUY: HTX chủ động báo hết hàng

    CHO_XAC_NHAN --> CHO_LAY_HANG: HTX bấm "Xác nhận đơn"

    CHO_LAY_HANG --> DON_BI_HUY: Khách hủy (Kiểm tra API Bưu chính)

    CHO_LAY_HANG --> DANG_GIAO_HANG: Webhook báo `picking`

    DANG_GIAO_HANG --> GIAO_THAT_BAI_TAM_THOI: Webhook báo `delivery_fail` (Lần 1, 2)
    GIAO_THAT_BAI_TAM_THOI --> DANG_GIAO_HANG: Phát lại
    GIAO_THAT_BAI_TAM_THOI --> CHUYEN_HOAN_RTO: Giao thất bại 3 lần

    DANG_GIAO_HANG --> GIAO_THANH_CONG: Webhook báo `delivered`

    CHUYEN_HOAN_RTO --> [*]: Hoàn tiền khách - Cấn trừ cước 2 chiều
    DON_BI_HUY --> [*]: Hoàn tiền (Rollback Voucher)

    GIAO_THANH_CONG --> KY_QUY_ESCROW: Kích hoạt đồng hồ đếm ngược 72h

    KY_QUY_ESCROW --> KHIEU_NAI: Khách mở Khiếu nại (Dispute)
    KY_QUY_ESCROW --> DA_DOI_SOAT: Hết 72h / Khách bấm "Đã nhận & Hài lòng"

    KHIEU_NAI --> CHO_THU_HOI: Cán bộ Duyệt khiếu nại (Đơn > 150k)
    KHIEU_NAI --> HOAN_TIEN_TRANH_CHAP: Cán bộ Duyệt khiếu nại (Đơn <= 150k)
    KHIEU_NAI --> DA_DOI_SOAT: Cán bộ Bác bỏ khiếu nại

    CHO_THU_HOI --> HOAN_TIEN_TRANH_CHAP: Webhook bưu cục báo thu hồi thành công

    HOAN_TIEN_TRANH_CHAP --> [*]: Hoàn tiền về ví khách
    DA_DOI_SOAT --> CHI_TRA_PAYOUT: Chốt sổ đối soát vào Ngày 1 & 15
    CHI_TRA_PAYOUT --> [*]: Giao dịch hoàn tất
```

## Quy tắc Nghiệp vụ Kỹ thuật (Technical Business Rules)

1. **Xử lý Thanh toán trễ (IPN Delay):** Trường hợp Webhook IPN báo thành công nhưng đơn hàng đã chuyển sang trạng thái `DON_BI_HUY` (do quá 15 phút), hệ thống sẽ phát sinh ngoại lệ (Exception). Tiến trình cần kiểm tra lại tồn kho: nếu đủ tồn kho, tiến hành khôi phục đơn hàng; nếu hết tồn kho, hệ thống tự động kích hoạt API Hoàn tiền 100% cho khách hàng.
2. **Ràng buộc Hủy đơn (Race Condition Prevention):** Khi khách hàng thực hiện lệnh "Hủy đơn" tại trạng thái `CHO_LAY_HANG`, Backend bắt buộc gọi API `Cancel Order` của bưu cục trước. Nếu bưu cục xác nhận đơn chưa bị lấy (chưa `picking`), lệnh hủy mới thành công.
3. **Cơ chế Phạt SLA:** Mọi đơn hàng chuyển sang `DON_BI_HUY` xuất phát từ trạng thái `CHO_XAC_NHAN` đều được ghi nhận vào chỉ số Tỷ lệ Hủy đơn của Hợp tác xã (HTX) để xử lý kỷ luật.

4. **Tách Sub-order tại Checkout:** Master Order và các Sub-order được tạo ngay khi khách bấm "Đặt hàng" (trước thanh toán). Sau Webhook IPN chỉ chuyển trạng thái và sinh mã vận đơn. Khi huỷ ở `CHO_XAC_NHAN`/`CHO_LAY_HANG`, hệ thống phải huỷ cả mã vận đơn đã tạo.
5. **Nghiệp vụ Đơn hàng COD & Điều kiện Payout:** Đối với đơn hàng chọn COD, đơn bỏ qua bước chờ thanh toán trực tuyến và tiến thẳng vào `CHO_XAC_NHAN`. Vận đơn được theo dõi độc lập qua 5 trục trạng thái (Order, Shipment, COD, Reconciliation, Payout). Doanh thu chỉ được giải ngân khi thỏa mãn đủ 4 cổng an toàn: Đã giao + Đã thu COD + Bưu cục đã chuyển tiền về ngân hàng Sàn + Hết 72h không khiếu nại. Chi tiết xem [07_COD_Logistics_Reconciliation_Spec.md](07_COD_Logistics_Reconciliation_Spec.md).

## Mô hình Dữ liệu: Tách 5 Trục Trạng thái Độc lập

Các trạng thái ở sơ đồ trên là trạng thái **hiển thị gộp**. Khi lưu trữ trong cơ sở dữ liệu, hệ thống tách thành 5 trục độc lập:

| Trục                    | Bảng & Thuộc tính                | Giá trị lưu trữ                                                                                                                   | Ý nghĩa                          |
| :---------------------- | :------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :------------------------------- |
| **Giao nhận / Vận đơn** | `shipments.shipping_status`      | `READY_TO_PICK`, `PICKED`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, `RETURNING`, `RETURNED`, `CANCELLED` | Hành trình vận chuyển vật lý     |
| **Thu hộ COD**          | `shipments.cod_status`           | `UNCOLLECTED`, `COLLECTED`, `FAILED`                                                                                              | Tình trạng thu tiền mặt bưu tá   |
| **Ký quỹ Sàn**          | `sub_orders.escrow_status`       | `HOLDING`, `FROZEN`, `RELEASED`, `REFUNDED`                                                                                       | Quỹ bảo chứng người tiêu dùng    |
| **Đối soát Bưu cục**    | `carrier_reconciliations.status` | `DRAFT`, `MATCHED`, `DISCREPANCY`, `SETTLED`                                                                                      | Chốt bảng kê chuyển tiền bưu cục |
| **Giải ngân HTX**       | `sub_orders.payout_status`       | `HOLDING`, `ELIGIBLE`, `PROCESSING`, `PAID`, `ON_HOLD`                                                                            | Lệnh chuyển tiền về ví HTX       |
