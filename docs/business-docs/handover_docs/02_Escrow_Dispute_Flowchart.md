# Sơ đồ Luồng Ký quỹ & Khiếu nại (Escrow & Dispute Flow)

Tài liệu mô tả quy trình quản lý dòng tiền Ký quỹ (Escrow 72h) và các kịch bản phân xử tự động dựa trên giá trị đơn hàng, đảm bảo tính minh bạch và giới hạn rủi ro tài chính cho các bên tham gia.

```mermaid
flowchart TD
    Start([Bưu chính báo Delivered]) --> T1{Đồng hồ Escrow 72h}

    %% Kịch bản Suôn sẻ
    T1 -- Khách bấm 'Đã nhận & Hài lòng' --> Payout[Giải phóng tiền về Ví HTX]
    T1 -- Hết 72h không có khiếu nại --> Payout

    %% Kịch bản Khiếu nại
    T1 -- Khách mở Khiếu nại --> Freeze[Đóng băng tiền trong Escrow]

    Freeze --> SLA_PhanXu{SLA Phân xử<br/>(Tối đa 7 ngày)}
    SLA_PhanXu -- Hết 7 ngày Sàn chưa xử lý --> AutoApprove[Tự động Duyệt Khiếu nại]

    SLA_PhanXu -- Cán bộ kiểm tra --> C1{Quyết định của<br/>Cán bộ}

    C1 -- Bác bỏ khiếu nại --> Payout
    C1 -- Chấp thuận khiếu nại --> C2{Giá trị thực trả<br/>của đơn con?}
    AutoApprove --> C2

    %% Luồng Hoàn không trả hàng
    C2 -- <= 150.000đ --> R1[Hoàn tiền không thu hồi hàng]
    R1 --> CheckLimit{Khách đã vượt<br/>hạn mức 2 lần/12 tháng?}
    CheckLimit -- Chưa vượt hạn mức --> DoRefund1(Gọi API Hoàn tiền về ví khách)
    CheckLimit -- Lỗi cận Date < 50% --> DoRefund1
    CheckLimit -- Đã vượt hạn mức (Từ chối) --> R2

    %% Luồng Thu hồi
    C2 -- > 150.000đ --> R2[Bắt buộc thu hồi hàng]
    R2 --> CheckDateOption{Phân loại Lỗi}
    CheckDateOption -- Lỗi Date / HTX từ chối nhận lại --> DoRefund1
    CheckDateOption -- Lỗi khác (Tiến hành thu hồi) --> B1(Bưu tá đến thu hồi)
    B1 --> B2(Hàng trả về tới xưởng)
    B2 --> DoRefund2(API Hoàn tiền 100% về ví khách)

    %% Hạch toán Payout
    DoRefund1 --> PayoutNoFee(Hạch toán âm tiền hàng HTX)
    DoRefund2 --> PayoutFee(Hạch toán âm tiền hàng + Cấn trừ cước thu hồi vào HTX)

    Payout --> P1[Khóa sổ Đối soát: Ngày 1 và 15]
    PayoutNoFee --> P1
    PayoutFee --> P1

    P1 --> End([Lệnh Payout Doanh thu cho HTX])
```

## Chú giải Nghiệp vụ (Business Rules)

1. **SLA Phân xử (Dispute SLA):** Nhằm tránh việc giam tiền của HTX vô thời hạn, thời gian tối đa để bộ phận CSKH xử lý khiếu nại là 7 ngày. Quá hạn, hệ thống ưu tiên bảo vệ người tiêu dùng và tự động hoàn tiền.
2. **Quy tắc Hoàn tiền giá trị nhỏ (≤ 150.000đ):** Áp dụng chính sách hoàn tiền không thu hồi hàng để tối ưu chi phí vận hành. Giới hạn 2 lần/12 tháng gần nhất/khách hàng. Trừ trường hợp khiếu nại do "Hàng cận date", khách hàng luôn được hoàn tiền mà không tính vào hạn mức này.
3. **Chi phí Chuyển hoàn (RTO) và Thu hồi:** Toàn bộ cước phí phát sinh do bưu tá thu hồi hàng lỗi sẽ được cấn trừ vào kỳ Payout tiếp theo của HTX.
4. **Điều kiện Giải ngân Payout cho Đơn COD:** Đơn hàng COD bắt buộc phải thỏa mãn 4 cổng kiểm soát: (1) Đã giao hàng (`DELIVERED`) + (2) Bưu tá đã thu tiền mặt (`COLLECTED`) + (3) Bưu cục đã chuyển tiền về tài khoản ngân hàng của Sàn (`SETTLED`) + (4) Quá 72h không có khiếu nại.
5. **Cơ chế Hoàn tiền Đa kênh khi Khách chưa có STK:** Hỗ trợ nhập trực tiếp STK ngay trong modal khiếu nại (tự lưu vào hồ sơ ngân hàng), giữ tiền an toàn tại Escrow (`REFUND_PENDING_BANK_INFO`), hoặc xuất Voucher mua hàng 100% vào Ví Voucher. Chi tiết xem [07_COD_Logistics_Reconciliation_Spec.md](07_COD_Logistics_Reconciliation_Spec.md).
