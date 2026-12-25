# Tài liệu Information Architecture (IA) - Nền tảng OCOPify

_(Tài liệu Handover Document - Enterprise Grade)_

---

## PHẦN 1: BỘ QUY TẮC ENTERPRISE IA

Để đảm bảo cấu trúc thông tin của OCOPify khoa học, dễ sử dụng và đáp ứng mục tiêu B2C MVP, hệ thống tuân thủ 3 nguyên tắc thiết kế chính:

1. **MECE (Mutually Exclusive, Collectively Exhaustive):** Các nhóm chức năng và phân hệ thông tin được chia tách độc lập, không trùng lặp nhưng vẫn bao phủ toàn bộ nhu cầu nghiệp vụ của hệ thống.
2. **Quy tắc 3-Click:** Tối ưu luồng người dùng sao cho từ màn hình chính, người dùng (đặc biệt là khách hàng và chủ nhiệm HTX) có thể tiếp cận mọi chức năng cốt lõi (đặt hàng, duyệt đơn, tạo khiếu nại) trong tối đa 3 lần nhấp chuột/chạm.
3. **Mental Model (Mô hình tâm lý):**
   - _Khách hàng (B2C):_ Giao diện quen thuộc như các sàn TMĐT phổ biến (Shopee, Tiki), tập trung vào giỏ hàng, bản đồ đặc sản và thanh toán nhanh.
   - _Chủ nhiệm HTX:_ Giao diện tối giản, chữ to, ưu tiên thao tác trên điện thoại/mobile web, tích hợp chặt chẽ với Zalo để nhận thông báo và lấy mã QR.
   - _Admin Sàn:_ Giao diện dạng Dashboard hiển thị số liệu tổng quan, các tác vụ cần phê duyệt (hồ sơ, khiếu nại, đối soát) hiển thị ở dạng danh sách ưu tiên.

---

## PHẦN 2: DANH SÁCH MÀN HÌNH THEO CỤM TÁC NHÂN

### CỤM 1: ỨNG DỤNG KHÁCH HÀNG (B2C CUSTOMER APP)

**1. Màn hình Trang chủ (Home)**

- **Tên màn hình:** Trang chủ OCOPify
- **Dữ liệu tối thiểu (Data Fields):** Bản đồ tỉnh thành, Danh mục nổi bật (5 sao, đồ khô, quà biếu), Banner khuyến mãi của sàn, Gợi ý sản phẩm.
- **Các nút bấm tối thiểu (Call to Action):** [Chọn Tỉnh/Thành], [Tìm kiếm], [Xem chi tiết sản phẩm].

**2. Màn hình Tìm kiếm & Lọc (Search & Filter)**

- **Tên màn hình:** Kết quả tìm kiếm
- **Dữ liệu tối thiểu (Data Fields):** Danh sách sản phẩm (có tag 3-5 sao, giá), Bộ lọc (Tỉnh, Hạng sao OCOP, Khoảng giá, **Loại chế biến: Đồ uống, Hạt dinh dưỡng, Gia vị...**).
- **Các nút bấm tối thiểu (Call to Action):** [Lọc], [Xóa lọc], [Thêm vào giỏ].

**3. Màn hình Chi tiết Sản phẩm (Product Detail)**

- **Tên màn hình:** Chi tiết Sản phẩm
- **Dữ liệu tối thiểu (Data Fields):** Tên SP, Hạng sao, Giá, Tồn kho (còn/hết), Quy cách đóng gói, Hạn sử dụng (cam kết >50%), Câu chuyện HTX, Hình ảnh SP, Đánh giá, Phí ship tạm tính, **Huy hiệu bảo chứng "Sàn bảo vệ tiền 100% — Nhận hàng kiểm tra ưng ý mới giải ngân"**, **Cơ quan cấp phép chứng nhận OCOP**, **Hướng dẫn bảo quản**.
- **Các nút bấm tối thiểu (Call to Action):** [Chọn quy cách], [Thêm vào Giỏ hàng], [Mua ngay], [Lưu mã giảm giá].

**4. Màn hình Gian hàng Hợp tác xã (Storefront)**

- **Tên màn hình:** Gian hàng HTX
- **Dữ liệu tối thiểu (Data Fields):** Tên/Logo HTX, Địa chỉ, Danh sách sản phẩm của HTX, Các mã Voucher riêng của HTX, Nhãn gợi ý "Mua thêm để tối ưu ship".
- **Các nút bấm tối thiểu (Call to Action):** [Xem sản phẩm], [Thu thập Voucher], [Thêm vào giỏ].

**5. Màn hình Giỏ hàng (Cart)**

- **Tên màn hình:** Giỏ hàng Đa Nhà Cung cấp
- **Dữ liệu tối thiểu (Data Fields):** Danh sách SP được nhóm theo từng HTX, Phí ship tạm tính cho từng HTX, Tổng tiền hàng.
- **Các nút bấm tối thiểu (Call to Action):** [Gom thêm hàng cùng HTX], [Xóa SP], [Thanh toán].

**6. Màn hình Thanh toán (Checkout)**

- **Tên màn hình:** Thanh toán Đơn hàng
- **Dữ liệu tối thiểu (Data Fields):** Địa chỉ nhận hàng, Chi tiết các đơn con (Sub-orders), Phí vận chuyển từng đơn, Voucher đã áp dụng (phân bổ theo tỷ lệ), Tổng tiền cuối cùng, Danh sách phương thức thanh toán: Online (VietQR, MoMo, ZaloPay, VNPay) hoặc **Thanh toán khi nhận hàng (COD)**, **Tooltip cảnh báo thông minh tự động khóa COD nếu giỏ hàng có hàng tươi sống giao xa liên vùng (bảo vệ HTX)**, Đồng hồ đếm ngược giữ chỗ tồn kho (áp dụng cho đơn Online).
- **Các nút bấm tối thiểu (Call to Action):** [Chọn Voucher], [Xác nhận Đặt hàng / Thanh toán].

**7. Màn hình Quản lý Đơn hàng (Order Management - Danh sách)**

- **Tên màn hình:** Đơn hàng của tôi
- **Dữ liệu tối thiểu (Data Fields):** Danh sách đơn con, Trạng thái (Chờ xác nhận, Đang giao, Thành công), Nhãn phương thức (COD / VietQR / VNPay), Số tiền COD cần thanh toán khi nhận.
- **Các nút bấm tối thiểu (Call to Action):** [Tra cứu hành trình], [Xem chi tiết đơn].

**8. Màn hình Chi tiết Đơn hàng (Order Details)**

- **Tên màn hình:** Chi tiết Đơn hàng
- **Dữ liệu tối thiểu (Data Fields):** Chi tiết sản phẩm mua, Mã vận đơn bưu chính & Lộ trình vận chuyển (tracking), Tình trạng thu tiền COD (`UNCOLLECTED` / `COLLECTED`), **Đồng hồ đếm ngược Escrow 72h**, **Số điện thoại bưu tá**.
- **Các nút bấm tối thiểu (Call to Action):** [Hủy đơn] (nếu chưa lấy hàng), [Đã nhận và hài lòng], [Yêu cầu Trả hàng / Hoàn tiền], [Liên hệ Bưu tá].

**9. Màn hình Khiếu nại & Đổi trả (Dispute Request)**

- **Tên màn hình:** Yêu cầu Trả hàng / Hoàn tiền
- **Dữ liệu tối thiểu (Data Fields):** Thông tin đơn con, Lý do khiếu nại (dập nát, hỏng thối, sai hàng, cận date), Khung tải ảnh/video chứng minh, Phân nhánh xử lý: _Refund Only_ (Hàng tươi hỏng tiêu hủy tại chỗ) vs _Return & Refund_ (Hàng khô thu hồi về kho), **Form chọn hoặc nhập trực tiếp STK ngân hàng thụ hưởng (kèm checkbox tự lưu vào Hồ sơ ngân hàng)** hoặc tùy chọn nhận Voucher OCOPify 100%.
- **Các nút bấm tối thiểu (Call to Action):** [Tải ảnh/video], [Xác nhận Gửi yêu cầu].

**10. Màn hình Truy xuất QR (QR Traceability - Dành cho Guest/Khách)**

- **Tên màn hình:** Nguồn gốc Sản phẩm OCOP
- **Dữ liệu tối thiểu (Data Fields):** Quyết định chứng nhận OCOP, Câu chuyện sản phẩm, Tên/Địa chỉ pháp lý của HTX, Hướng dẫn sử dụng.
- **Các nút bấm tối thiểu (Call to Action):** [Xem gian hàng trên OCOPify].

---

### CỤM 2: CỔNG HỢP TÁC XÃ (VENDOR PORTAL)

**1. Màn hình Tổng quan (Vendor Dashboard)**

- **Tên màn hình:** Tổng quan Cửa hàng
- **Dữ liệu tối thiểu (Data Fields):** Số lượng đơn chờ xác nhận (Cảnh báo SLA 24h), Số đơn đang giao, Tổng dư Escrow dự kiến, Tỷ lệ hủy đơn hiện tại.
- **Các nút bấm tối thiểu (Call to Action):** [Xử lý đơn ngay], [Xem báo cáo].

**2. Màn hình Quản lý Đơn hàng (Order Management)**

- **Tên màn hình:** Xử lý Đơn hàng
- **Dữ liệu tối thiểu (Data Fields):** Thông tin đơn con, Hạn chót xác nhận (đếm ngược 24h), Mã QR vận đơn bưu kiện, Sản phẩm cần đóng gói.
- **Các nút bấm tối thiểu (Call to Action):** [Xác nhận đơn], [Từ chối/Hết hàng], [Chia sẻ mã QR qua Zalo].

**3. Màn hình Quản lý Sản phẩm & Tồn kho (Product & Inventory)**

- **Tên màn hình:** Danh sách Sản phẩm
- **Dữ liệu tối thiểu (Data Fields):** Tên SP, Ảnh, Quy cách, Số lượng tồn kho khả dụng, Trạng thái chứng nhận OCOP (Sắp hết hạn), **Kích thước 3 chiều (Dài x Rộng x Cao) sau đóng hộp**.
- **Các nút bấm tối thiểu (Call to Action):** [Cập nhật Tồn kho], [Tạm ẩn/Hết hàng], [Đăng SP mới].

**4. Màn hình Quản lý Voucher (Voucher Management)**

- **Tên màn hình:** Ưu đãi của HTX
- **Dữ liệu tối thiểu (Data Fields):** Danh sách Voucher, Mức giảm, Điều kiện áp dụng, Số lượt đã dùng/Tổng lượt.
- **Các nút bấm tối thiểu (Call to Action):** [Tạo Voucher mới], [Tạm dừng/Hủy Voucher].

**5. Màn hình Đối soát Doanh thu (Payout & Finance)**

- **Tên màn hình:** Tài chính & Đối soát
- **Dữ liệu tối thiểu (Data Fields):** Số dư đã giải ngân, Sao kê kỳ Payout (ngày 1, 15), Cấn trừ cước vận chuyển phát sinh (vượt cân), Chi tiết từng đơn được chi trả, **Cước chuyển hoàn (RTO) bị khấu trừ (khi khách không nhận hàng)**, **Cước phát sinh do thu hồi hàng lỗi**.
- **Các nút bấm tối thiểu (Call to Action):** [Tải file Excel đối soát], [Cập nhật số TK ngân hàng].

**6. Màn hình Hồ sơ & Cài đặt (Profile & Settings)**

- **Tên màn hình:** Hồ sơ HTX
- **Dữ liệu tối thiểu (Data Fields):** Thông tin pháp lý (ĐKKD, CCCD, MST), Chứng nhận OCOP đính kèm, Tọa độ kho/Địa chỉ lấy hàng chuẩn bưu cục, **Tài khoản ngân hàng nhận Payout**.
- **Các nút bấm tối thiểu (Call to Action):** [Chỉnh sửa địa chỉ], [Yêu cầu gia hạn OCOP], **[Xác thực mã OTP để đổi thông tin]**.

---

### CỤM 3: CỔNG QUẢN TRỊ SÀN (ADMIN DASHBOARD)

**1. Màn hình Tổng quan Sàn (Admin Dashboard)**

- **Tên màn hình:** OCOPify Admin Central
- **Dữ liệu tối thiểu (Data Fields):** Tổng GMV, Tỷ lệ hoàn/hủy đơn, Danh sách HTX vi phạm SLA, Số lượng hồ sơ/sản phẩm chờ duyệt, Tranh chấp chờ xử lý.
- **Các nút bấm tối thiểu (Call to Action):** [Xem chi tiết], [Đi đến xử lý].

**2. Màn hình Thẩm định Hồ sơ HTX (Compliance Management)**

- **Tên màn hình:** Duyệt Hồ sơ Người bán
- **Dữ liệu tối thiểu (Data Fields):** Danh sách hồ sơ đăng ký, Tệp đính kèm (ĐKKD, CCCD, MST, QĐ OCOP), Hạn xử lý (24h).
- **Các nút bấm tối thiểu (Call to Action):** [Phê duyệt], [Yêu cầu bổ sung], [Từ chối].

**3. Màn hình Kiểm duyệt Sản phẩm (Catalog Management)**

- **Tên màn hình:** Kiểm duyệt Sản phẩm
- **Dữ liệu tối thiểu (Data Fields):** Danh sách SP đăng mới, Hình ảnh, Quy cách đóng gói, Hạn sử dụng cam kết, Phân loại (đồ khô/tươi sống).
- **Các nút bấm tối thiểu (Call to Action):** [Duyệt hiển thị], [Khóa/Từ chối].

**4. Màn hình Quản lý Tranh chấp (Dispute Center)**

- **Tên màn hình:** Phân xử Khiếu nại
- **Dữ liệu tối thiểu (Data Fields):** Thông tin đơn khiếu nại (đã qua 72h hay chưa), Hình ảnh bằng chứng từ khách, Giá trị đơn hàng, Lịch sử lỗi của HTX.
- **Các nút bấm tối thiểu (Call to Action):** [Duyệt Hoàn tiền & Thu hồi hàng], [Duyệt Hoàn tiền - Bỏ hàng], [Bác bỏ khiếu nại].

**5. Màn hình Quản lý Đối soát (Finance & Payout)**

- **Tên màn hình:** Kế toán & Đối soát
- **Dữ liệu tối thiểu (Data Fields):** Bảng kê Payout ngày 1/15, Khoản hoa hồng sàn, Cước chênh lệch, **Phân tách rõ Voucher do sàn tài trợ và Voucher của HTX**.
- **Các nút bấm tối thiểu (Call to Action):** [Duyệt lệnh chi trả Payout].

**6. Màn hình Báo cáo Thuế TMĐT (Tax Compliance)**

- **Tên màn hình:** Báo cáo Thuế Nhà Nước
- **Dữ liệu tối thiểu (Data Fields):** Dữ liệu doanh thu từng HTX, Dữ liệu khai báo thuế định kỳ (NĐ 91).
- **Các nút bấm tối thiểu (Call to Action):** **[Kiểm tra & Cảnh báo lỗi MST/CCCD]**, [Kết xuất XML Thuế TMĐT].

**7. Màn hình Quản lý Vận hành & Kỷ luật (Platform Policy)**

- **Tên màn hình:** Chế tài Người bán
- **Dữ liệu tối thiểu (Data Fields):** Tỷ lệ hủy đơn của từng HTX, Cảnh báo 5-10%, Danh sách HTX vượt 10% hủy đơn.
- **Các nút bấm tối thiểu (Call to Action):** [Gửi cảnh cáo Zalo], [Tạm khóa gian hàng 7 ngày].

**8. Màn hình Giả lập Bưu chính & Đối soát COD (`/dev/shipper-simulator`)**

> Từ DR-0064: phần đối soát COD nằm ở `/finance/reconciliation`, nút quét 4 cổng và tua nhanh 72 giờ đã bỏ vì bước lập kỳ ở `/finance/payouts` tự kiểm tra. Trang simulator chỉ còn vận đơn và điện thoại bưu tá.

- **Tên màn hình:** Trung tâm Điều hành Bưu chính & Đối soát COD Ảo (Developer Simulator)
- **Dữ liệu tối thiểu (Data Fields):** Danh sách vận đơn đang xử lý, Trạng thái vận chuyển bưu tá, Trạng thái thu tiền mặt COD, Bảng kê các vận đơn chưa đối soát bưu cục, Đồng hồ Escrow 72h.
- **Các nút bấm tối thiểu (Call to Action):** [Bưu tá lấy hàng], [Đang phát hàng], [Giao thành công & Thu tiền COD 250k], [Giao thất bại / Bom hàng], [Chốt bảng kê đối soát bưu cục (Settled)], [Tua nhanh 72 giờ (Fast-Forward Payout)].
