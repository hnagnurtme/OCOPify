# Đặc tả Nghiệp vụ Bưu chính COD, Đối soát & Dòng tiền Ký quỹ (COD Logistics & Reconciliation Spec)

Tài liệu này đặc tả toàn bộ vòng đời của Đơn hàng thanh toán khi nhận hàng (**COD - Cash On Delivery**), ma trận điều hướng bật/khóa COD theo cự ly và tính chất nông sản, quy trình đối soát bưu cục 3PL, xử lý hoàn tiền đa kênh và hạch toán sổ cái kép (Double-Entry Ledger) trên sàn TMĐT Nông sản OCOPify.

---

## 1. Nguyên tắc Nghiệp vụ Trọng yếu của Đơn hàng COD

1. **Tuân thủ Pháp luật Bưu chính & Thanh toán:** Tuân thủ Nghị định 52/2013/NĐ-CP, Nghị định 85/2021/NĐ-CP, Nghị định 52/2024/NĐ-CP và Luật BVQLNTD 2023. Sàn OCOPify không trực tiếp cử nhân sự thu tiền mặt mà ủy thác dịch vụ bưu chính thu hộ (COD) cho các đơn vị bưu chính được cấp phép (GHTK, GHN, Viettel Post, Mock Carrier).
2. **Bảo vệ Hợp tác xã trước Nguy cơ Thối rữa Nông sản (Location Matching Engine):**
   - **Hàng khô / Đặc sản chế biến (`shelfLifeDays > 14` ngày):** Hạn sử dụng dài 6-24 tháng $\rightarrow$ Cho phép COD toàn quốc.
   - **Hàng tươi sống (`shelfLifeDays <= 14` ngày):**
     - Giao Nội tỉnh hoặc Nội vùng (< 100km): Cho phép COD (giao nhanh trong ngày bằng xe máy/thùng xốp đá gel).
     - Giao Liên vùng / Khoảng cách xa (VD: Đà Lạt $\rightarrow$ Hà Nội): **Khóa nút COD, bắt buộc thanh toán trực tuyến 100% (VietQR, VNPay, MoMo, ZaloPay)** để triệt tiêu nguy cơ bom hàng làm hư hỏng sản phẩm của nông dân.
3. **Tách biệt Trạng thái Độc lập (Separation of Domain States):** Không gộp chung vào 1 cột trạng thái đơn mà phân tách 5 máy trạng thái: Order Status, Shipment Status, COD Collection Status, Reconciliation Status, và Vendor Payout Status.
4. **Điều kiện Giải ngân Payout 4 Cổng:** Tuyệt đối không tự động trả tiền cho HTX chỉ vì shipper báo `DELIVERED`. Tiền chỉ giải ngân khi: (1) Đã giao hàng + (2) Đã thu tiền mặt COD + (3) Bưu cục đã chuyển tiền về ngân hàng Sàn (`SETTLED`) + (4) Hết 72h trải nghiệm không có khiếu nại.
5. **Phân nhánh Hoàn tiền:** Hàng tươi dập nát xử lý _Refund Only_ (hoàn tiền ngay, khách tự tiêu hủy, không chuyển hoàn bưu cục). Hàng khô/thủ công xử lý _Return & Refund_ (thu hồi về kho HTX kiểm tra nguyên vẹn mới giải ngân hoàn tiền).

---

## 2. Ma trận Bật/Khóa COD (Location & Perishability Matrix)

```mermaid
flowchart TD
    Cart[Giỏ hàng Checkout] --> CheckType{Có sản phẩm tươi sống?<br>shelfLifeDays <= 14}

    CheckType -->|KHÔNG - Toàn bộ Hàng khô/Chế biến| AllowNationwide["✅ CHO PHÉP COD TOÀN QUỐC<br>(Trà, Mật ong, Hạt điều, Gốm sứ...)"]

    CheckType -->|CÓ - Chứa nông sản tươi sống| CheckDistance{Location Matching Engine<br>Kho HTX vs Người mua}

    CheckDistance -->|Cùng Tỉnh: vendorProvince === customerProvince| AllowLocal["✅ CHO PHÉP COD NỘI TỈNH<br>(Giao xe máy 1 - 3h, tươi nguyên)"]
    CheckDistance -->|Cùng Vùng: vendorRegion === customerRegion| AllowReg["✅ CHO PHÉP COD NỘI VÙNG<br>(Cự ly < 100km, giao trong ngày đá gel)"]
    CheckDistance -->|Khác Vùng: vendorRegion !== customerRegion| ForceOnline["❌ KHÓA COD - BẮT BUỘC ONLINE<br>(Khoảng cách 500 - 1.500km, vận chuyển 3-5 ngày.<br>Bắt buộc VietQR/VNPay/ZaloPay để bảo vệ HTX)"]
```

---

## 3. Sơ đồ Vòng đời Toàn diện Đơn hàng COD (Full COD Order Lifecycle)

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Người mua (Buyer)
    participant Web as Web OCOPify
    participant Backend as Backend OCOPify
    actor Vendor as HTX (Vendor)
    participant Carrier as Đơn vị Bưu chính (3PL)
    participant Ledger as Sổ Cái Kép (Ledger)

    Buyer->>Web: Chọn sản phẩm & Địa chỉ giao hàng
    Web->>Backend: Kiểm tra giỏ hàng qua Location Matching Engine
    alt Hàng tươi giao liên vùng
        Backend-->>Web: Khóa COD, hiển thị tooltip giải thích
        Buyer->>Web: Bắt buộc chọn VietQR / VNPay / MoMo / ZaloPay
    else Đủ điều kiện COD
        Backend-->>Web: Bật lựa chọn "Thanh toán khi nhận hàng (COD)"
        Buyer->>Web: Chọn COD & Bấm "Đặt hàng"
    end

    Backend->>Backend: Tạo Master Order (status: PROCESSING) & Sub-orders
    Backend->>Backend: Sinh thực thể Vận đơn (shipments: READY_TO_PICK, codStatus: UNCOLLECTED)
    Backend->>Vendor: Thông báo đơn hàng mới qua Zalo ZNS / Web

    Vendor->>Backend: HTX đóng gói xong -> Bấm "Sẵn sàng lấy hàng"
    Backend->>Carrier: Gọi API bưu chính lấy mã vận đơn AWB
    Carrier->>Vendor: Shipper ghé kho HTX lấy kiện hàng (shipments: PICKED)
    Carrier->>Carrier: Vận chuyển luân chuyển kho (shipments: IN_TRANSIT)

    Carrier->>Buyer: Shipper liên hệ giao hàng (shipments: OUT_FOR_DELIVERY)
    alt KỊCH BẢN 1: GIAO THÀNH CÔNG & THU TIỀN COD
        Buyer->>Carrier: Khách đồng kiểm & Trả 250.000₫ tiền mặt cho shipper
        Carrier->>Backend: Webhook báo delivered & COD COLLECTED
        Backend->>Backend: shipments.status = DELIVERED, codStatus = COLLECTED
        Backend->>Ledger: Bút toán 1: Nợ CARRIER_RECEIVABLE / Có COD_CLEARING (250.000₫)
        Note over Backend: Bắt đầu kích hoạt đồng hồ Escrow 72 giờ

        Note over Carrier,Backend: KỲ ĐỐI SOÁT BƯU CỤC (Theo định kỳ hoặc lệnh simulator)
        Carrier->>Backend: Chốt Bảng kê đối soát & Chuyển tiền vào TK Ngân hàng Sàn
        Backend->>Backend: carrier_reconciliations.status = SETTLED
        Backend->>Ledger: Bút toán 2: Nợ PLATFORM_BANK / Có CARRIER_RECEIVABLE (250.000₫)
        Backend->>Ledger: Bút toán 3: Nợ COD_CLEARING / Có PLATFORM_ESCROW (250.000₫)

        alt Không có khiếu nại sau 72 giờ (hoặc Khách bấm "Đã nhận & Hài lòng")
            Backend->>Backend: sub_orders.payoutStatus = ELIGIBLE
            Backend->>Ledger: Bút toán 4: Nợ PLATFORM_ESCROW (250.000₫) / Có VENDOR_PAYABLE (237.500₫ - 95%) + REVENUE (12.500₫ - 5%)
            Backend->>Vendor: Bút toán 5: Chuyển tiền vào Ví đối soát HTX (VietQR Payout)
        else Khách gửi Khiếu nại / Trả hàng trong 72h
            Backend->>Backend: Đóng băng quỹ: escrowStatus = FROZEN, payoutStatus = ON_HOLD
            Note over Backend: Chuyển sang quy trình Trả hàng & Hoàn tiền
        end

    else KỊCH BẢN 2: GIAO THẤT BẠI / BOM HÀNG
        Carrier->>Backend: Webhook báo delivery_failed sau 3 lần phát
        Backend->>Backend: shipments.status = DELIVERY_FAILED, codStatus = FAILED
        Carrier->>Vendor: Bưu tá chuyển hoàn kiện hàng về kho HTX (RETURNING -> RETURNED)
        Vendor->>Backend: Xác nhận đã nhận lại hàng hoàn
        Backend->>Backend: Tự động cộng lại tồn kho cho HTX (stock_quantity += qty)
        Note over Backend,Ledger: Không phát sinh dòng tiền COD, chia sẻ cước chuyển hoàn
    end
```

---

## 4. Kiến trúc 5 Máy Trạng thái Độc lập (5 Domain State Machines)

Hệ thống loại bỏ hoàn toàn việc gộp trạng thái vào một cột đơn lẻ, phân rã thành 5 máy trạng thái:

| Máy Trạng thái               | Thuộc tính Cơ sở Dữ liệu         | Các Giá trị Hợp lệ                                                                                                                | Mô tả Ý nghĩa                               |
| :--------------------------- | :------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------ |
| **1. Order Domain**          | `orders.status`                  | `PROCESSING`, `PARTIALLY_COMPLETED`, `COMPLETED`, `CANCELLED`                                                                     | Vòng đời thương mại cấp Master Order        |
| **2. Shipment Domain**       | `shipments.shipping_status`      | `READY_TO_PICK`, `PICKED`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, `RETURNING`, `RETURNED`, `CANCELLED` | Hành trình vận chuyển vật lý của bưu tá     |
| **3. COD Domain**            | `shipments.cod_status`           | `UNCOLLECTED`, `COLLECTED`, `FAILED`                                                                                              | Tình trạng thu tiền mặt tận nhà của shipper |
| **4. Reconciliation Domain** | `carrier_reconciliations.status` | `DRAFT`, `MATCHED`, `DISCREPANCY`, `SETTLED`                                                                                      | Tiến độ bưu cục chốt sổ chuyển tiền về Sàn  |
| **5. Payout Domain**         | `sub_orders.payout_status`       | `HOLDING`, `ELIGIBLE`, `PROCESSING`, `PAID`, `ON_HOLD`                                                                            | Quyền giải ngân doanh thu cho Hợp tác xã    |

---

## 5. Quy trình Trả Hàng & Hoàn Tiền (Refund Only vs Return & Refund)

Khi khách hàng gửi yêu cầu Trả hàng / Hoàn tiền trong thời hạn 72 giờ đồng kiểm:

```mermaid
flowchart TD
    Dispute[Khách gửi yêu cầu Trả hàng / Hoàn tiền] --> Freeze[Đóng băng Escrow: escrowStatus = FROZEN]
    Freeze --> Review[HTX thẩm định 48h / Sàn phân xử]

    Review -->|Bác bỏ khiếu nại| Unfreeze[Hủy đóng băng -> Chuyển về quy trình Payout]
    Review -->|Chấp thuận khiếu nại| CheckCategory{Loại nông sản & Tình trạng?}

    CheckCategory -->|Nông sản tươi sống bị dập nát/thối| RefundOnly["PHÂN NHÁNH 1: HOÀN TIỀN TẠI CHỖ (REFUND ONLY)<br>• Khách không cần gửi trả hàng về HTX<br>• Khách tự tiêu hủy tại chỗ<br>• Tránh tốn cước chuyển hoàn 30-50k vô ích"]

    CheckCategory -->|Hàng khô/Chế biến/Thủ công giá trị cao| ReturnRefund["PHÂN NHÁNH 2: TRẢ HÀNG VỀ KHO (RETURN & REFUND)<br>• Tạo mã vận đơn thu hồi RETURNING<br>• Bưu tá đến nhà khách lấy hàng về kho HTX<br>• HTX kiểm tra nguyên vẹn -> Bấm Đã nhận lại hàng"]

    RefundOnly --> PayoutRefund[Thực thi Hoàn tiền cho Khách]
    ReturnRefund --> PayoutRefund

    PayoutRefund --> CheckBank{Khách có STK ngân hàng?}
    CheckBank -->|Đã có STK / Nhập mới inline| BankTransfer[Chuyển khoản VietQR Payout về STK]
    CheckBank -->|Chọn nhận Voucher| IssueVoucher[Xuất Voucher 100% vào Ví /profile/vouchers]
    CheckBank -->|Chưa nhập STK| PendingBank[Trạng thái REFUND_PENDING_BANK_INFO<br>Giữ tiền an toàn tại Escrow nhắc khách cập nhật]
```

### Cơ chế STK Ngân hàng 3 Lớp:

1. **Lớp 1 (Form nhập inline):** Ngay trong Modal khiếu nại có form nhập: Ngân hàng, Số tài khoản, Tên chủ tài khoản kèm checkbox `[x] Tự động lưu vào Hồ sơ ngân hàng`. Backend tự động đồng bộ vào bảng `user_bank_accounts`.
2. **Lớp 2 (Trạng thái chờ giữ tiền an toàn):** Trạng thái `REFUND_PENDING_BANK_INFO` giữ tiền an toàn tuyệt đối trong `PLATFORM_ESCROW` nếu khách chưa muốn nhập STK ngay.
3. **Lớp 3 (Quy đổi Voucher OCOPify 100%):** Khách có quyền chọn nhận ngay Voucher mua sắm 100% giá trị không giới hạn thời gian để tiếp tục mua các đặc sản khác trên sàn.

---

## 6. Sổ Cái Tài Chính Kép (Double-Entry Ledger) & Dòng Tiền 5 Bước

Nguyên tắc bất biến: $\sum \text{DEBIT (Nợ)} \equiv \sum \text{CREDIT (Có)}$ trên bảng `financial_ledger_entries`.

| Bước  | Nghiệp vụ                   | Bút toán Kế toán Kép                                                    | Tài khoản Biến động                                                  |          Số tiền (Ví dụ)           |
| :---: | :-------------------------- | :---------------------------------------------------------------------- | :------------------------------------------------------------------- | :--------------------------------: |
| **1** | Bưu tá thu tiền COD tại nhà | Nợ: `CARRIER_RECEIVABLE`<br>Có: `COD_CLEARING`                          | Bưu cục nợ Sàn tăng<br>Nghĩa vụ thu hộ tăng                          |       +250.000₫<br>+250.000₫       |
| **2** | Bưu cục chuyển tiền về Sàn  | Nợ: `PLATFORM_BANK`<br>Có: `CARRIER_RECEIVABLE`                         | Tiền vào ngân hàng Sàn<br>Gạch nợ bưu cục                            |       +250.000₫<br>-250.000₫       |
| **3** | Phân bổ Quỹ Ký quỹ Escrow   | Nợ: `COD_CLEARING`<br>Có: `PLATFORM_ESCROW`                             | Xóa nghĩa vụ thu hộ<br>Tăng Quỹ bảo chứng 72h                        |       -250.000₫<br>+250.000₫       |
| **4** | Giải phóng Payout HTX       | Nợ: `PLATFORM_ESCROW`<br>Có: `VENDOR_PAYABLE`<br>Có: `PLATFORM_REVENUE` | Giảm Quỹ bảo chứng<br>Ghi nhận nợ HTX (95%)<br>Hoa hồng Sàn thu (5%) | -250.000₫<br>+237.500₫<br>+12.500₫ |
| **5** | Rút tiền về Ngân hàng HTX   | Nợ: `VENDOR_PAYABLE`<br>Có: `PLATFORM_BANK`                             | Xóa nghĩa vụ nợ HTX<br>Tiền chuyển khỏi TK Sàn                       |       -237.500₫<br>-237.500₫       |

---

## 7. Màn hình Điều hành Bưu chính & Đối soát Ảo (`/dev/shipper-simulator`)

Phục vụ công tác kiểm thử và bảo vệ đồ án trực tiếp trước Hội đồng, luồng demo gồm 3 phân vùng. Vùng 1 ở `/dev/shipper-simulator`; vùng 2 và 3 thuộc bàn kế toán (DR-0064), cần quyền `FinanceDesk`:

1. **Vùng 1 (Shipment Dispatcher):** Điều khiển luân chuyển trạng thái vận đơn bưu cục (Lấy hàng $\rightarrow$ Luân chuyển $\rightarrow$ Giao hàng & Thu COD 250k $\rightarrow$ Giao thất bại).
2. **Vùng 2 (Carrier Batch Reconciliation, `/finance/reconciliation`):** Quản lý danh sách các vận đơn COD đã thu tiền mặt nhưng chưa đối soát, nút "Chốt Bảng Kê Đối Soát Bưu Cục" gạch nợ `CARRIER_RECEIVABLE` chuyển tiền về ngân hàng Sàn.
3. **Vùng 3 (Chi trả, `/finance/payouts`):** Kế toán lập kỳ chi trả; bước lập kỳ tự kiểm tra 4 cổng an toàn, gồm cả mốc 72 giờ (DR-0052). Nút "Tua nhanh 72 giờ" đã bỏ vì không làm tiền được chi sớm hơn (DR-0064).
