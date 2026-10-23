# ĐẶC TẢ YÊU CẦU CHỨC NĂNG VÀ USER STORY HỆ THỐNG

## DỰ ÁN: NỀN TẢNG THƯƠNG MẠI ĐIỆN TỬ NÔNG ĐẶC SẢN OCOP — OCOPIFY (PHIÊN BẢN CHUẨN HÓA VẬN HÀNH B2C MVP)

---

## 1. GIỚI THIỆU TỔNG QUAN DỰ ÁN

### 1.1. Bối cảnh và Mục tiêu

Chương trình "Mỗi xã một sản phẩm" (OCOP) là chiến lược quốc gia phát triển kinh tế nông thôn thông qua việc phát huy nội lực và gia tăng giá trị cho các nông đặc sản địa phương. Tuy nhiên, các chủ thể OCOP (Hợp tác xã, hộ kinh doanh, doanh nghiệp vừa và nhỏ) đang đối mặt với nhiều rào cản:

- Thiếu kênh phân phối uy tín, chính danh trực tiếp đến tay người tiêu dùng toàn quốc.
- Chưa có giải pháp quảng bá và truy xuất nguồn gốc minh bạch để khẳng định giá trị chứng nhận 3–5 sao.
- Quy trình giao nhận, quản lý đơn hàng và đối soát dòng tiền còn thủ công, manh mún.

**OCOPify (Phiên bản B2C MVP Chuẩn hóa Vận hành)** được định vị là sàn thương mại điện tử đa nhà cung cấp chuyên biệt kết nối trực tiếp các Hợp tác xã/Chủ thể OCOP với người tiêu dùng cá nhân trên toàn quốc. Hệ thống tập trung tối đa vào phân khúc **Nông sản khô và Nông sản chế biến đạt chuẩn OCOP**, giải quyết bài toán giao nhận an toàn toàn quốc, thanh toán không tiền mặt bảo toàn ký quỹ, kiểm soát chặt chẽ gian lận và kỷ luật vận hành của nhà vườn.

### 1.2. Các nhóm người dùng (Chủ thể tham gia hệ thống)

1. **Khách hàng Cá nhân (Customer - B2C):** Người tiêu dùng cá nhân trên toàn quốc tìm kiếm, khám phá đặc sản vùng miền và đặt mua lẻ cho gia đình.
2. **Chủ nhiệm / Quản trị viên Hợp tác xã (`VENDOR_ADMIN`):** Người đại diện pháp lý hoặc quản lý của chủ thể OCOP, phụ trách đăng bán sản phẩm, cập nhật tồn kho, tiếp nhận thông báo đơn mới qua Zalo/SMS, đóng gói hàng hóa và theo dõi đối soát doanh thu.
3. **Cán bộ thẩm định tuân thủ (Compliance Officer):** Nhân sự của sàn phụ trách kiểm tra tính xác thực của giấy phép đăng ký kinh doanh, mã số thuế, số CCCD và quyết định công nhận OCOP 3–5 sao của nhà nước.
4. **Cán bộ kế toán sàn (Finance Admin):** Nhân sự sàn quản lý dòng tiền thanh toán trực tuyến, giám sát quỹ ký quỹ Escrow, xử lý bù trừ chênh lệch cước vận chuyển và thực hiện chi trả doanh thu (Payout) định kỳ cho các Hợp tác xã.
5. **Cán bộ phân xử khiếu nại (Dispute Officer):** Nhân sự trung gian hỗ trợ hòa giải, xác minh bằng chứng và giải quyết khiếu nại chất lượng sản phẩm giữa Khách hàng và Hợp tác xã.
6. **Quản trị viên toàn sàn (Platform Admin):** Ban điều hành quản lý danh mục toàn sàn, kiểm duyệt nội dung và giám sát vận hành chung.

### 1.3. Phân nhóm Tác nhân Chính (3 Nhóm Tác nhân Cốt lõi)

Hệ sinh thái nền tảng OCOPify được cấu thành từ 3 nhóm tác nhân chính:

1. **Nhóm Bên Mua (Demand Side):**
   - **Khách hàng Cá nhân (B2C):** Mua sắm nông đặc sản phục vụ nhu cầu sinh hoạt gia đình, thanh toán trực tuyến 100%, theo dõi hành trình giao nhận và phản hồi chất lượng.
2. **Nhóm Bên Bán (Supply Side):**
   - **Chủ nhiệm / Đại diện Hợp tác xã (`VENDOR_ADMIN`):** Các chủ thể OCOP quản lý hồ sơ chứng nhận, đăng bán quy cách sản phẩm, cập nhật tồn kho khả dụng, tiếp nhận đơn, đóng gói ghi mã bưu chính và nhận doanh thu định kỳ.
3. **Nhóm Vận hành Sàn & Nền tảng Trung gian (Platform & Operations Side):**
   - Đội ngũ nội bộ sàn OCOPify đóng vai trò bảo chứng và trọng tài trung gian: Thẩm định hồ sơ OCOP (`Compliance Officer`), Quản lý thanh toán ký quỹ Escrow & Payout (`Finance Admin`), Phân xử khiếu nại hàng lỗi (`Dispute Officer`), và Điều hành giám sát toàn sàn (`Platform Admin`).

---

## 2. NGUYÊN TẮC VẬN HÀNH NGHIỆP VỤ CỐT LÕI

1. **Tập trung 100% vào Nông sản Khô và Chế biến:** Giai đoạn MVP chỉ mở bán các sản phẩm nông sản chế biến, đồ khô bảo quản thường (chè, cà phê, hạt điều, mật ong, mứt, nông sản sấy, gạo ST25, miến dong, gia vị, thảo dược khô, nước mắm truyền thống...). Chặn hoàn toàn thực phẩm tươi sống chưa qua chế biến/sấy khô và các mặt hàng yêu cầu kiểm soát nhiệt độ (chuỗi lạnh) trong vận chuyển để đảm bảo an toàn tuyệt đối.
2. **Bán theo quy cách đóng gói cố định:** Mọi nông sản đều được bán theo gói/hộp/chai có trọng lượng hoặc dung tích cố định (ví dụ: túi 500g, hộp 1kg, chai 500ml). Không bán theo cân nặng biến động tại chỗ nhằm loại bỏ tranh chấp hao hụt và tính cước vận chuyển chính xác tuyệt đối.
3. **Một đơn hàng - Tự động tách theo Hợp tác xã:** Khách hàng có thể đặt mua sản phẩm của nhiều Hợp tác xã trong cùng một giỏ hàng. Hệ thống tự động tách thành từng đơn hàng con độc lập gửi về từng Hợp tác xã tương ứng.
4. **Thanh toán Đa kênh & Điều khiển Rủi ro COD:** Sàn hỗ trợ thanh toán trực tuyến trả trước (VietQR động, Ví MoMo, ZaloPay, Thẻ ATM/Quốc tế qua VNPay) và **Thanh toán khi nhận hàng (COD)**. Để bảo vệ các Hợp tác xã trước nguy cơ thối rữa nông sản, hệ thống tích hợp **Bộ lọc Khoảng cách & Nông sản (Location Matching Engine)**: Hàng khô cho phép COD toàn quốc; Nông sản tươi sống nội tỉnh/nội vùng (< 100km) cho phép COD; Nông sản tươi sống giao xa liên vùng bắt buộc thanh toán trực tuyến 100%. Tiền COD do đơn vị bưu chính thu hộ và đối soát chuyển tiền về ngân hàng Sàn trước khi giải ngân vào ví HTX theo cơ chế 4 cổng kiểm soát (Chi tiết: `docs/business-docs/handover_docs/07_COD_Logistics_Reconciliation_Spec.md`).
5. **Vận chuyển tích hợp tự động (Không cần máy in nhiệt):** Tự động sinh mã vận đơn bưu chính (qua API đối tác). Nông dân không cần máy in tem nhãn phức tạp, chỉ cần đóng thùng và ghi mã vận đơn lên hộp. Bưu tá tới tận vườn quét mã QR trên điện thoại của bất kỳ nhân sự nào tại xưởng để đối soát, cân hàng và dán nhãn bưu chính.
6. **Cơ chế tiền ký quỹ tạm giữ (Escrow) 72 Giờ:** Tiền thanh toán của khách được sàn tạm giữ an toàn. Tiền chỉ được mở khóa vào ví đối soát trên sàn của HTX sau khi bưu chính cập nhật Webhook giao hàng thành công (`delivered`) và hết thời hạn kiểm tra chất lượng 72 giờ mà không có khiếu nại, sẵn sàng cho kỳ chi trả (Payout) định kỳ.
7. **Cơ chế Hoàn tiền Tự động theo Quy tắc (Rule-based Auto-Refund):** Nông sản bị lỗi/vỡ giá trị nhỏ (≤ 150.000đ) được duyệt hoàn tiền trực tiếp về tài khoản ngân hàng gốc mà không cần gửi trả hàng (giới hạn 2 lần/khách trong 12 tháng gần nhất). Đơn hàng giá trị lớn bắt buộc bưu tá thu hồi hàng lỗi trước khi hoàn tiền.
8. **Quy định Chuyển hoàn (RTO) Bảo vệ HTX:** Khách không nhận hàng (gọi 3 lần không nghe máy), kiện hàng quay về xưởng; tiền hoàn lại cho khách sẽ bị tự động khấu trừ 100% cước chiều đi và toàn bộ cước chiều về để bảo vệ quyền lợi chính đáng của HTX.
9. **Bù trừ Chênh lệch Cân nặng Minh bạch:** Cước phát sinh do HTX đóng gói thùng to vượt kích thước khai báo sẽ được tự động đối soát và cấn trừ vào kỳ chi trả Payout của HTX.
10. **Báo đơn tức thì qua Zalo & Kỷ luật SLA 24 Giờ:** Đơn hàng mới được bắn thẳng về Zalo của Chủ nhiệm HTX kèm mã QR bưu kiện. HTX có 24 giờ để bấm xác nhận đơn; nếu quá 24 giờ không phản hồi, hệ thống tự động hủy đơn và hoàn tiền 100% ngay cho khách hàng. HTX có tỷ lệ hủy đơn vượt 10% sẽ bị tạm khóa gian hàng.
11. **Cam kết Date Mới (Shelf-life Guarantee):** 100% sản phẩm gửi cho người mua phải còn tối thiểu **50% hạn sử dụng** (hoặc tối thiểu 60 ngày). Khách nhận hàng cận date được quyền khiếu nại hoàn tiền 100% ngay lập tức.
12. **Minh bạch Phân bổ Voucher (Pro-rata Allocation):** Voucher toàn sàn được phân bổ theo tỷ lệ giá trị từng đơn con; khi khách hủy một đơn con, chỉ hoàn lại phần tiền thực trả của đơn đó mà không làm sai lệch kế toán của sàn và các HTX khác.
13. **Tuân thủ Pháp luật Thuế TMĐT (Nghị định 91/2022/NĐ-CP):** Sàn thực hiện nghĩa vụ kết xuất và gửi dữ liệu định danh, doanh thu và tài khoản của các HTX định kỳ hàng quý lên Cổng thông tin TMĐT của Tổng cục Thuế.

---

## 3. DANH MỤC CÁC PHÂN HỆ CHỨC NĂNG CHI TIẾT

Hệ sinh thái OCOPify MVP B2C được cấu trúc thành 8 phân hệ chuyên biệt tập trung vào tự động hóa vận hành và kiểm soát rủi ro:

```
OCOPify Platform (Pure B2C MVP Architecture)
 ├── PHÂN HỆ 1: Đăng ký, Xác thực & Thẩm định Hồ sơ Hợp tác xã (Onboarding)
 ├── PHÂN HỆ 2: Quản lý Sản phẩm Nông sản Khô & Truy xuất Nguồn gốc (Catalog & Traceability)
 ├── PHÂN HỆ 3: Trải nghiệm Khám phá, Tìm kiếm & Mua sắm (Marketplace & Storefront)
 ├── PHÂN HỆ 4: Quản lý Giỏ hàng, Đặt hàng & Tách đơn Đa Nhà Cung cấp (Order Processing)
 ├── PHÂN HỆ 5: Giao nhận Tự động Bưu chính & Thông báo Đơn hàng Zalo (Logistics & Notifications)
 ├── PHÂN HỆ 6: Thanh toán Trực tuyến 100%, Ký quỹ (Escrow) & Chi trả Doanh thu (Payments, Escrow & Payout)
 ├── PHÂN HỆ 7: Khiếu nại, Đổi trả & Hoàn tiền Trực tiếp (Dispute & Controlled Refund)
 └── PHÂN HỆ 8: Khuyến mại, Mã giảm giá & Kỷ luật Vận hành Gian hàng (Marketing & Merchant Policy)
```

---

## PHÂN HỆ 1: ĐĂNG KÝ, XÁC THỰC & THẨM ĐỊNH HỒ SƠ HỢP TÁC XÃ (ONBOARDING)

### Chức năng 1.1: Đăng ký và Thiết lập Hồ sơ Chủ thể OCOP

- **Mô tả:** Cho phép đại diện Hợp tác xã hoặc hộ kinh doanh nộp hồ sơ gia nhập sàn trực tuyến, bao gồm thông tin pháp lý và giấy chứng nhận OCOP.
- **User Story:**
  > _Là một Đại diện Hợp tác xã,_  
  > _Tôi muốn đăng ký tài khoản và gửi hồ sơ pháp lý trực tuyến (ĐKKD, Mã số thuế, CCCD, Quyết định OCOP),_  
  > _Để Hợp tác xã của tôi được xét duyệt mở gian hàng chính thức trên sàn OCOPify._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Cho phép chọn loại hình: Hợp tác xã, Doanh nghiệp vừa & nhỏ, Tổ hợp tác hoặc Hộ kinh doanh cá thể.
  - [x] Bắt buộc tải lên ảnh chụp/bản scan Giấy phép ĐKKD và Mã số thuế hợp lệ (10 hoặc 13 chữ số).
  - [x] Bắt buộc nhập Số CCCD và ảnh chụp CCCD của Người đại diện pháp lý / Chủ nhiệm HTX (yêu cầu bắt buộc phục vụ khai báo thuế TMĐT NĐ91). CCCD và số tài khoản ngân hàng được mã hoá khi lưu trữ và luôn hiển thị dạng che một phần.
  - [x] Bắt buộc đính kèm tối thiểu 01 Quyết định công nhận sản phẩm đạt chuẩn OCOP từ 3 sao trở lên còn thời hạn hiệu lực.
  - [x] Hồ sơ chuyển sang trạng thái "Chờ duyệt" kèm đồng hồ cam kết phản hồi trong 24 giờ làm việc.
  - [x] Trong thời gian chờ duyệt, đại diện HTX có thể đăng nhập xem tiến độ nhưng chưa thể mở bán sản phẩm.

### Chức năng 1.2: Thẩm định và Phê duyệt Hồ sơ Bán hàng

- **Mô tả:** Cung cấp công cụ kiểm duyệt tập trung cho cán bộ thẩm định của sàn nhằm đảm bảo 100% người bán là chủ thể OCOP hợp pháp.
- **User Story:**
  > _Là một Cán bộ thẩm định sàn (Compliance Officer),_  
  > _Tôi muốn kiểm tra thông tin pháp nhân và tính xác thực của chứng nhận OCOP,_  
  > _Để đảm bảo chỉ các cơ sở đủ tiêu chuẩn chất lượng mới được phép kinh doanh trên nền tảng._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Cán bộ kiểm tra đối chiếu thông tin pháp nhân, mã số thuế, CCCD và số quyết định OCOP.
  - [x] Cung cấp 3 thao tác: **Phê duyệt**, **Yêu cầu bổ sung thông tin**, hoặc **Từ chối hồ sơ**.
  - [x] Khi phê duyệt: Gian hàng được tự động kích hoạt, hệ thống gửi thông báo và email hướng dẫn đăng sản phẩm.
  - [x] Khi yêu cầu bổ sung hoặc từ chối: Bắt buộc nêu rõ lý do và danh mục giấy tờ cần chỉnh sửa gửi lại cho HTX.
  - [x] Tự động cảnh báo đến Trưởng bộ phận nếu hồ sơ tồn đọng quá 24 giờ chưa được xử lý.

### Chức năng 1.3: Quản lý Thông tin Gian hàng và Tài khoản Ngân hàng

- **Mô tả:** Thiết lập địa chỉ kho lấy hàng (chuẩn hóa theo mạng lưới bưu cục chuyển phát) và số tài khoản nhận tiền thanh toán.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã (`VENDOR_ADMIN`),_  
  > _Tôi muốn cài đặt địa chỉ lấy hàng chính xác (Tỉnh/Thành phố, Xã/Phường) và số tài khoản ngân hàng chính chủ,_  
  > _Để bưu tá bưu chính đến đúng nơi lấy hàng và sàn chi trả tiền bán hàng chính xác._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Cập nhật thông tin nhận diện: Tên giao dịch của HTX, logo, ảnh bìa, số hotline liên hệ (bắt buộc số có đăng ký Zalo để nhận thông báo đơn).
  - [x] Bắt buộc chọn đúng Địa chỉ lấy hàng theo phân cấp hành chính chuẩn (Tỉnh/Thành phố, Phường/Xã; cấp Quận/Huyện chỉ áp dụng nếu danh mục hành chính hoặc đối tác bưu chính còn yêu cầu) kèm số nhà/thôn xóm chi tiết.
  - [x] Đăng ký thông tin tài khoản ngân hàng nhận tiền: Tên ngân hàng, số tài khoản, tên chủ tài khoản (khớp với tên pháp nhân hoặc người đại diện theo pháp luật).
  - [x] Mọi thay đổi về số tài khoản ngân hàng nhận tiền payout đều phải qua bước xác thực mã OTP bảo mật.

### Chức năng 1.4: Cảnh báo Hạn dùng Chứng nhận OCOP

- **Mô tả:** Giám sát liên tục thời hạn của các chứng nhận chất lượng để đảm bảo hàng hóa luôn hợp pháp.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã,_  
  > _Tôi muốn nhận được thông báo nhắc nhở khi giấy chứng nhận OCOP sắp hết hạn,_  
  > _Để tôi kịp thời làm hồ sơ tái chứng nhận và không bị gián đoạn hoạt động bán hàng._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Tự động gửi thông báo nhắc nhở trước ngày hết hạn ở các mốc: 90 ngày, 60 ngày và 30 ngày.
  - [x] Khi chứng nhận chính thức hết hạn mà chưa có quyết định gia hạn: Các sản phẩm thuộc chứng nhận đó sẽ tạm thời ẩn khỏi sàn mua sắm.
  - [x] Các đơn hàng khách đã đặt trước thời điểm hết hạn vẫn tiếp tục hoàn tất giao nhận bình thường.

---

## PHÂN HỆ 2: QUẢN LÝ SẢN PHẨM NÔNG SẢN KHÔ & TRUY XUẤT NGUỒN GỐC (CATALOG & TRACEABILITY)

### Chức năng 2.1: Đăng bán Sản phẩm Nông sản Khô theo Quy cách Cố định

- **Mô tả:** Khai báo thông tin sản phẩm nông sản khô/chế biến, gắn chứng nhận OCOP và quy cách đóng gói kèm kích thước bao bì.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã,_  
  > _Tôi muốn đăng bán sản phẩm chế biến với trọng lượng tịnh và kích thước đóng hộp cụ thể,_  
  > _Để khách hàng chọn mua rõ ràng và hệ thống bưu chính tự động tính cước vận chuyển chuẩn xác._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Mỗi sản phẩm bắt buộc phải liên kết với Giấy chứng nhận OCOP hợp lệ đã được sàn phê duyệt.
  - [x] Định nghĩa các quy cách đóng gói với trọng lượng cố định (gam, kg) và kích thước 3 chiều sau đóng hộp (Dài x Rộng x Cao cm) để bưu cục tính trọng lượng thể tích quy đổi.
  - [x] Kiểm soát danh mục: Hệ thống chỉ cho phép đăng các sản phẩm thuộc danh mục nông sản khô/chế biến bảo quản thường; chặn đăng thực phẩm tươi sống ở giai đoạn MVP.
  - [x] Sản phẩm đăng mới phải qua kiểm duyệt nội dung của quản trị sàn trước khi hiển thị công khai.

### Chức năng 2.2: Quản lý Tồn kho Khả dụng Đơn giản (Available Stock)

- **Mô tả:** Quản lý số lượng hàng hóa sẵn sàng bán một cách nhanh gọn, phù hợp với năng lực quản lý của bà con nông dân.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã,_  
  > _Tôi muốn cập nhật nhanh số lượng gói/hộp hàng hiện có tại xưởng,_  
  > _Để hệ thống tự động dừng nhận đơn khi hết hàng, tránh tình trạng khách đặt mà không có hàng giao._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Mỗi quy cách sản phẩm quản lý một chỉ số duy nhất: **Số lượng tồn kho khả dụng**.
  - [x] Chủ nhiệm HTX có thể nhanh chóng sửa số lượng tồn kho hoặc bật nút "Tạm hết hàng" chỉ với một chạm trên điện thoại/máy tính.
  - [x] Khi số lượng tồn kho về 0: Giao diện sản phẩm tự động hiển thị nhãn "Hết hàng" và khóa nút đặt mua.

### Chức năng 2.3: Giữ chỗ Hàng Tồn khi Khách Đặt hàng (15 Phút)

- **Mô tả:** Cơ chế tạm giữ số lượng hàng trong lúc khách hàng tiến hành thanh toán trực tuyến.
- **User Story:**
  > _Là một Khách hàng mua sắm,_  
  > _Tôi muốn số lượng sản phẩm được giữ chắc chắn trong 15 phút tôi thao tác chuyển khoản VietQR,_  
  > _Để tôi không gặp tình trạng vừa trừ tiền xong thì đơn hàng bị hủy do người khác mua mất._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Khi khách hàng bấm "Xác nhận đặt hàng", hệ thống tạm khóa số lượng sản phẩm tương ứng trong vòng 15 phút.
  - [x] Nếu thanh toán online thành công: Số lượng hàng chính thức được trừ khỏi tồn kho.
  - [x] Nếu khách hủy giao dịch hoặc hết 15 phút không thanh toán: Số lượng tạm giữ tự động hoàn trả lại kho cho khách khác mua.

### Chức năng 2.4: Truy xuất Nguồn gốc Nông sản bằng Mã QR Công khai

- **Mô tả:** Cung cấp trang tra cứu minh bạch thông tin xuất xứ sản phẩm OCOP thông qua mã QR trên bao bì.
- **User Story:**
  > _Là một Khách hàng tiêu dùng,_  
  > _Tôi muốn dùng camera điện thoại quét mã QR in trên tem nhãn sản phẩm,_  
  > _Để xem nguồn gốc xuất xứ, câu chuyện HTX và quyết định chứng nhận OCOP của cơ quan nhà nước._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Quét được bằng camera điện thoại thông thường hoặc Zalo mà không yêu cầu cài ứng dụng riêng biệt.
  - [x] Trang thông tin hiển thị: Tên HTX, địa chỉ cơ sở sản xuất, hạng sao OCOP, quyết định chứng nhận, thành phần và hướng dẫn sử dụng.
  - [x] Che giấu các thông tin bảo mật kinh doanh nội bộ của HTX.

### Chức năng 2.5: Tiêu chuẩn Hạn sử dụng khi Giao hàng (Shelf-life Guarantee)

- **Mô tả:** Thiết lập quy chuẩn chất lượng bắt buộc về hạn sử dụng đối với toàn bộ nông sản khô/chế biến bán trên sàn, loại bỏ hoàn toàn hàng tồn cận date.
- **User Story:**
  > _Là một Khách hàng mua đặc sản OCOP,_  
  > _Tôi muốn các sản phẩm tôi nhận được đều có ngày sản xuất mới và hạn sử dụng còn dài,_  
  > _Để tôi yên tâm sử dụng trong thời gian dài hoặc đem biếu tặng mà không sợ hàng bị ỉu, hôi dầu._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] **Quy chuẩn 50% Date:** Mọi sản phẩm gửi đi cho khách bắt buộc phải có **Hạn sử dụng còn lại tối thiểu 50% chu kỳ bảo quản** (hoặc tối thiểu 60 ngày tính từ ngày bưu tá lấy hàng).
  - [x] Cấm tuyệt đối HTX xuất hàng tồn kho cận hạn (dưới 50% hạn dùng) cho khách lẻ trên sàn.
  - [x] Nếu khách nhận hàng phát hiện hạn dùng dưới ngưỡng cam kết: Khiếu nại được xử lý theo Quy chế Hoàn tiền tại Phân hệ 7 (đơn hàng giá trị nhỏ ≤ 150.000đ được hoàn tiền giữ lại hàng; đơn hàng > 150.000đ bưu tá sẽ thu hồi hàng về trước khi hệ thống hoàn tiền 100% cho khách). Toàn bộ chi phí thu hồi và tiền hoàn do HTX vi phạm chịu trách nhiệm.

---

## PHÂN HỆ 3: TRẢI NGHIỆM KHÁM PHÁ, TÌM KIẾM & MUA SẮM (MARKETPLACE & STOREFRONT)

### Chức năng 3.1: Trang chủ và Bản đồ Đặc sản Nông sản theo Tỉnh/Thành phố

- **Mô tả:** Giao diện mua sắm sinh động giúp người tiêu dùng khám phá tinh hoa đặc sản theo từng vùng miền Việt Nam.
- **User Story:**
  > _Là một Khách hàng,_  
  > _Tôi muốn xem bản đồ các tỉnh/thành phố và chọn vào tỉnh mình muốn (ví dụ: Sơn La, Hà Giang, Bến Tre),_  
  > _Để khám phá và mua đúng các đặc sản OCOP chính gốc của địa phương đó._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Bản đồ trực quan các tỉnh/thành phố theo danh mục hành chính hiện hành (dữ liệu tham chiếu cập nhật được, không cố định số lượng); khi nhấn vào một tỉnh sẽ hiển thị các nông sản OCOP tiêu biểu của tỉnh đó.
  - [x] Phân khu nổi bật: "Đặc sản OCOP 5 sao quốc gia", "Nông sản quà biếu truyền thống", "Câu chuyện Hợp tác xã tiêu biểu".
  - [x] Hiển thị thống nhất huy hiệu sao OCOP (3★, 4★, 5★) trên toàn bộ danh thiếp sản phẩm.

### Chức năng 3.2: Tìm kiếm và Lọc Nông sản Nâng cao

- **Mô tả:** Bộ công cụ tìm kiếm và lọc đa tiêu chí chuẩn nông đặc sản.
- **User Story:**
  > _Là một Khách hàng,_  
  > _Tôi muốn tìm kiếm đặc sản theo hạng sao OCOP, tỉnh thành xuất xứ và mức giá,_  
  > _Để nhanh chóng chọn được món quà biếu hoặc đặc sản ăn uống an toàn cho gia đình._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Tìm kiếm linh hoạt (Full-text search / Fuzzy match) theo tên món ăn, loại quả sấy, thảo dược, gia vị hoặc tên Hợp tác xã.
  - [x] Bộ lọc theo: Hạng sao OCOP (3★, 4★, 5★), Tỉnh thành / Vùng miền, Khoảng giá và Loại chế biến (Đồ uống/Trà, Hạt dinh dưỡng, Gia vị, Đồ sấy).
  - [x] Hiển thị các sản phẩm cùng nhóm danh mục/tỉnh thành khi từ khóa không có kết quả chính xác hoàn toàn.

### Chức năng 3.3: Trang Chi tiết Sản phẩm và Câu chuyện Hợp tác xã

- **Mô tả:** Cung cấp thông tin trực quan về sản phẩm, câu chuyện làm nghề của bà con và bảng biểu chứng nhận OCOP.
- **User Story:**
  > _Là một Khách hàng,_  
  > _Tôi muốn đọc câu chuyện văn hóa của HTX và xem quyết định chứng nhận OCOP ngay tại trang sản phẩm,_  
  > _Để tôi hoàn toàn an tâm về chất lượng trước khi bấm chọn mua._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Hiển thị đầy đủ: Tên nông sản, số sao OCOP, cơ quan cấp phép, câu chuyện văn hóa địa phương, hạn dùng và hướng dẫn bảo quản.
  - [x] Khách hàng chọn quy cách đóng gói (Hộp 200g, Hũ 500g), giá và tình trạng còn hàng cập nhật tức thì.
  - [x] Tính toán cước phí giao hàng tạm tính dựa trên địa chỉ nhận hàng của khách qua API bưu chính.
  - [x] Hiển thị Huy hiệu cam kết bảo chứng: _"Sàn bảo vệ tiền 100% — Nhận hàng kiểm tra ưng ý mới giải ngân cho nhà vườn"_.

### Chức năng 3.4: Đánh giá Thực tế từ Người đã Mua hàng (Verified Purchase)

- **Mô tả:** Cơ chế thu thập nhận xét chân thực từ những khách hàng đã thực sự nhận hàng thành công.
- **User Story:**
  > _Là một Khách hàng đã nhận được hàng,_  
  > _Tôi muốn chấm sao và đăng ảnh sản phẩm thực tế,_  
  > _Để phản hồi chất lượng và giúp Hợp tác xã hoàn thiện chất lượng đóng gói._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Chỉ cho phép đánh giá đối với các đơn hàng đã được bưu chính xác nhận "Giao thành công".
  - [x] Đánh giá gồm: Chấm điểm 1–5 sao, nhận xét chữ và đính kèm tối đa 5 ảnh chụp sản phẩm thực tế.
  - [x] Đại diện HTX có thể gửi phản hồi công khai dưới nhận xét của khách hàng.

### Chức năng 3.5: Trang Gian hàng Riêng của Hợp tác xã (Storefront)

- **Mô tả:** Mỗi HTX sở hữu một trang giới thiệu riêng để quảng bá toàn bộ danh mục sản phẩm của mình.
- **User Story:**
  > _Là một Khách hàng,_  
  > _Tôi muốn xem toàn bộ các sản phẩm do duy nhất một HTX làm ra,_  
  > _Để tôi có thể gom mua chung nhiều món của cùng một nhà vườn nhằm tiết kiệm chi phí vận chuyển._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Trang gian hàng có: Logo, banner, thông tin pháp lý, địa chỉ vườn, và danh mục toàn bộ sản phẩm đang mở bán.
  - [x] Hiển thị gợi ý thông minh: _"Mua thêm sản phẩm của HTX này để tối ưu tiền ship"_.
  - [x] Hiển thị các mã giảm giá riêng do HTX tự ban hành.

---

## PHÂN HỆ 4: QUẢN LÝ GIỎ HÀNG, ĐẶT HÀNG & TÁCH ĐƠN ĐA NHÀ CUNG CẤP (ORDER PROCESSING)

### Chức năng 4.1: Giỏ hàng Đa Nhà Cung cấp & Gợi ý Tiết kiệm Phí Ship

- **Mô tả:** Gom sản phẩm từ nhiều HTX vào chung một giỏ hàng, hiển thị rõ ràng từng gói hàng kèm gợi ý tối ưu chi phí vận chuyển.
- **User Story:**
  > _Là một Khách hàng,_  
  > _Tôi muốn thêm Chè Mộc Châu và Gạo ST25 vào cùng một giỏ hàng,_  
  > _Để tôi có thể thanh toán tất cả trong một lần trả tiền duy nhất._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Giỏ hàng tự động nhóm các sản phẩm theo từng Hợp tác xã.
  - [x] Hiển thị rõ cước vận chuyển bưu chính tạm tính độc lập của từng HTX.
  - [x] Hiển thị nút "Gom thêm hàng cùng HTX" để khách dễ dàng bổ sung đồ nhằm chia sẻ phí vận chuyển trên mỗi kiện.

### Chức năng 4.2: Tách Đơn hàng Tự động và Tính Cước Bưu chính Minh bạch

- **Mô tả:** Chia một lần đặt hàng của khách thành các đơn con tương ứng từng HTX và tính cước độc lập.
- **User Story:**
  > _Là một Khách hàng tại bước Thanh toán,_  
  > _Tôi muốn nhìn rõ từng gói hàng thuộc về HTX nào và cước phí vận chuyển của từng gói,_  
  > _Để tôi hiểu rõ đơn hàng được gửi từ các địa phương khác nhau và số tiền ship là minh bạch._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Khi khách bấm "Đặt hàng", hệ thống tự động tạo:
    - **01 Đơn hàng tổng (Master Order):** Cho khách thanh toán 1 lần toàn bộ tiền hàng + tiền cước.
    - **N Đơn hàng con (Sub-orders):** Mỗi đơn con thuộc về 01 Hợp tác xã duy nhất.
  - [x] Việc tách đơn con diễn ra ngay tại thời điểm khách bấm "Đặt hàng" (trước thanh toán) để phân bổ voucher, tính cước và giữ chỗ tồn kho độc lập theo từng HTX.
  - [x] Hệ thống gọi API bưu chính tính cước phí độc lập cho từng đơn con dựa trên: Địa chỉ kho HTX, Địa chỉ nhận hàng của khách, và Trọng lượng/Kích thước quy đổi của kiện hàng.
  - [x] Khách hàng có thể áp dụng đồng thời: 01 Mã giảm giá của sàn + Mã giảm giá riêng của từng HTX.

### Chức năng 4.3: Hủy Đơn con & Thuật toán Phân bổ Giảm giá theo Tỷ lệ (Pro-rata Allocation)

- **Mô tả:** Cho phép người mua hủy đơn con của một HTX trước khi lấy hàng, đồng thời áp dụng thuật toán phân bổ chiết khấu voucher sàn công bằng, không làm sai lệch sổ sách kế toán.
- **User Story:**
  > _Là một Khách hàng đã đặt đơn chứa hàng của 2 HTX có áp dụng Voucher giảm giá toàn sàn,_  
  > _Tôi muốn hủy đơn của HTX A và nhận lại đúng số tiền thực tế tôi đã thanh toán cho phần hàng đó,_  
  > _Để tôi không bị thiệt thòi và phần ưu đãi của đơn hàng còn lại vẫn được bảo lưu hợp lý._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Khách hàng chỉ được phép hủy đơn con nếu bưu tá **chưa đến lấy hàng** (Trạng thái vận chuyển chưa chuyển sang `picking`).
  - [x] Khi hủy đơn con, hệ thống tự động gọi API bưu chính hủy mã vận đơn tương ứng.
  - [x] Khi đơn con bị hủy thành công: Hệ thống tự động hoàn trả số lượng sản phẩm tương ứng về "Tồn kho khả dụng" của HTX (trừ trường hợp HTX chủ động bấm hủy với lý do "Hết hàng" thì giữ nguyên tồn kho bằng 0).
  - [x] **Thuật toán Phân bổ Voucher Sàn theo Tỷ lệ (Pro-rata Allocation):**
    - Khi áp dụng Voucher toàn sàn trên Master Order, giá trị voucher được phân bổ tỷ lệ thuận theo giá trị tiền hàng của từng đơn con (sau khi đã trừ voucher của HTX, nếu có):
      `Voucher_SubOrder = Total_Voucher * (SubOrder_Value / MasterOrder_Value)`
      trong đó `SubOrder_Value` = tiền hàng đơn con − voucher HTX của đơn con, và `Total_Voucher` không vượt tổng `SubOrder_Value`.
    - Làm tròn VNĐ: làm tròn xuống từng đơn con, phần dư (nếu có) cộng vào đơn con có giá trị lớn nhất để tổng phân bổ luôn khớp tuyệt đối với giá trị voucher.
    - Khi hủy đơn con, số tiền hoàn lại về tài khoản ngân hàng của khách được tính chuẩn xác:
      `Refund = SubOrder_Value - Voucher_SubOrder + SubOrder_ShippingFee` (với `SubOrder_Value` như định nghĩa ở trên)
    - Phần voucher đã phân bổ vào các đơn con còn lại vẫn được giữ nguyên cho khách, không bị hủy toàn bộ giỏ hàng và không gây âm quỹ kế toán của sàn.

---

## PHÂN HỆ 5: GIAO NHẬN TỰ ĐỘNG BƯU CHÍNH & THÔNG BÁO ĐƠN HÀNG ZALO (LOGISTICS & NOTIFICATIONS)

### Chức năng 5.1: Tự động Tạo Mã Vận đơn & Tiện ích Bàn giao Mã QR qua Zalo

- **Mô tả:** Tự động hóa kết nối với đối tác bưu chính (GHN/Viettel Post). Giải phóng hoàn toàn máy in nhiệt A6 và hỗ trợ bàn giao linh hoạt tại xưởng.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã đi vắng,_  
  > _Tôi muốn công nhân ở xưởng chỉ cần mở tin nhắn Zalo đưa mã QR bưu kiện cho bưu tá quét,_  
  > _Để bưu tá nhận diện đơn chính xác 100%, không bị phụ thuộc vào việc tôi có mặt ở nhà hay không._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Ngay khi khách thanh toán thành công, hệ thống tự động gọi API bưu chính đăng ký lấy hàng và nhận về **Mã vận đơn chính thức**.
  - [x] **Quy trình bàn giao tại xưởng cực kỳ đơn giản:**
    1. HTX đóng gói nông sản khô vào thùng carton chắc chắn.
    2. Dùng bút lông viết to Mã vận đơn (ví dụ: `GHN_ABCD1234`) lên nắp thùng.
    3. **Tiện ích QR Zalo:** Trong tin nhắn Zalo báo đơn gửi về số điện thoại HTX có đính kèm trực tiếp **Hình ảnh Mã Barcode/QR của kiện hàng**. Chủ nhiệm HTX có thể chuyển tiếp (forward) tin nhắn này cho người nhà hoặc công nhân tại xưởng.
    4. Khi bưu tá đến, người tại xưởng chỉ cần mở tin nhắn Zalo đưa mã QR cho bưu tá quét trên app bưu tá → Bưu tá in/dán tem bưu chính chính thức mang đi, loại bỏ 100% rủi ro gõ nhầm mã viết tay.

### Chức năng 5.2: Báo Đơn tức thì qua Zalo ZNS / SMS & Kỷ luật SLA 24 Giờ

- **Mô tả:** Đảm bảo bà con HTX không bao giờ bỏ sót đơn hàng, thiết lập kỷ luật vận hành bảo vệ người mua.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã đang làm việc tại xưởng,_  
  > _Tôi muốn nhận tin nhắn Zalo thông báo ngay khi có người đặt mua chè,_  
  > _Để tôi nhanh chóng chuẩn bị hàng gửi cho bưu tá đúng hẹn._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] **Kênh Zalo ZNS (Kênh chính):** Bắn tin nhắn thông báo tự động có tích xanh từ Zalo OA của OCOPify tới số điện thoại của Chủ nhiệm HTX ngay khi có đơn mới, kèm nút bấm _"Xác nhận đơn ngay"_.
  - [x] Khi bấm "Xác nhận đơn", HTX tích cam kết hàng giao đi còn tối thiểu 50% hạn sử dụng (hoặc 60 ngày) theo Chức năng 2.5; hệ thống ghi nhận thời điểm cam kết.
  - [x] **Kênh SMS (Nhắc nhở):** Nếu sau 6 tiếng HTX chưa bấm xác nhận, hệ thống tự động gửi 1 tin nhắn SMS viễn thông nhắc nhở.
  - [x] **Quy tắc SLA 24 Giờ (Auto-Cancel):**
    - HTX có tối đa **24 giờ** để bấm "Xác nhận đơn hàng".
    - Nếu quá 24 giờ HTX không xác nhận, hệ thống coi như hết hàng → **Tự động hủy đơn, hủy mã vận đơn đã tạo trên hệ thống bưu chính và hoàn tiền 100% ngay lập tức cho khách hàng**, đồng thời gửi thông báo xin lỗi tới người mua.
  - [x] Mỗi đơn hàng con bị hủy do quá hạn SLA 24h sẽ tự động được ghi nhận vào tử số của chỉ số Tỷ lệ Hủy đơn do lỗi Người bán tại Chức năng 8.3 để tính toán chế tài tạm khóa gian hàng. Đồng thời hệ thống tự động hoàn trả tồn kho sản phẩm.

### Chức năng 5.3: Cập nhật Hành trình Vận chuyển Tự động qua Webhook

- **Mô tả:** Tiếp nhận dữ liệu Webhook từ đối tác bưu chính để cập nhật tiến độ thời gian thực cho người mua.
- **User Story:**
  > _Là một Khách hàng đang chờ nhận mật ong,_  
  > _Tôi muốn thấy bưu kiện của mình được cập nhật lộ trình tự động từ lúc bưu tá lấy hàng đến khi giao tới nhà,_  
  > _Để tôi chủ động thời gian nhận bưu phẩm._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Tiếp nhận Webhook từ bưu chính:
    - Trạng thái `picking` / `storing` → Đổi đơn thành **"Đang giao hàng"**.
    - Trạng thái `delivered` → Đổi đơn thành **"Giao thành công"**, ghi nhận mốc thời gian chính xác để kích hoạt Escrow 72h.
    - Trạng thái `delivery_fail` → Cập nhật lý do giao không thành công và hẹn lịch phát lại.
  - [x] Hiển thị chi tiết từng mốc hành trình và số điện thoại bưu tá phát hàng cho người mua theo dõi.

### Chức năng 5.4: Đối soát Bù trừ Chênh lệch Cân nặng & Kích thước (Weight Discrepancy)

- **Mô tả:** Xử lý chênh lệch cước phí khi HTX đóng gói kiện hàng thực tế vượt quá kích thước/cân nặng khai báo.
- **User Story:**
  > _Là một Cán bộ kế toán sàn (Finance Admin),_  
  > _Tôi muốn hệ thống tự động cấn trừ khoản cước phát sinh do HTX đóng gói thùng quá to vào kỳ thanh toán của HTX đó,_  
  > _Để sàn không phải bù lỗ các khoản chi phí vận chuyển chênh lệch của nhà vườn._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Khi bưu tá mang kiện hàng về bưu cục cân đo lại, nếu kích thước thực tế lớn hơn kích thước khai báo dẫn đến cước bưu chính/vận chuyển tăng thêm: Hệ thống tự động ghi nhận khoản tiền chênh lệch này vào mục **"Công nợ cước vận chuyển phát sinh"** của đơn hàng con đó.
  - [x] Toàn bộ cước vận chuyển phát sinh từ việc bưu tá đến thu hồi hàng lỗi/khiếu nại được ghi nhận vào "Công nợ cước phát sinh do lỗi người bán" và tự động cấn trừ vào kỳ Payout tiếp theo của HTX vi phạm.
  - [x] Khoản chênh lệch này sẽ được **tự động cấn trừ vào doanh thu chi trả (Payout) ngày 1 hoặc 15 hàng tháng** của HTX.
  - [x] Bảng sao kê đối soát Payout hiển thị rõ ràng: Mã đơn, Cước tạm tính, Cước thực tế bưu cục thu, và số tiền cấn trừ kèm thông số cân nặng thực tế.

---

## PHÂN HỆ 6: THANH TOÁN ĐA KÊNH (ONLINE & COD CÓ ĐIỀU KIỆN), KÝ QUỸ (ESCROW) & CHI TRẢ DOANH THU (PAYMENTS, ESCROW & PAYOUT)

### Chức năng 6.1: Thanh toán Đa Kênh Tiện Lợi (VietQR, Ví Điện Tử & COD Thông Minh)

- **Mô tả:** Cung cấp trải nghiệm thanh toán linh hoạt, kết hợp thanh toán trực tuyến không tiền mặt và thanh toán tiền mặt khi nhận hàng (COD) có kiểm soát rủi ro.
- **User Story:**
  > _Là một Khách hàng,_  
  > _Tôi muốn thanh toán bằng mã VietQR, Ví điện tử hoặc chọn Thanh toán khi nhận hàng (COD),_  
  > _Để thuận tiện mua sắm đặc sản OCOP theo thói quen của tôi._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Tích hợp 4 kênh thanh toán trực tuyến:
    - Quét mã **VietQR động** (tự động điền số tiền và mã đơn hàng, khớp giao dịch sau 2–5 giây).
    - Ví điện tử phổ biến: MoMo, ZaloPay, VNPay.
    - Thẻ ATM nội địa Napas và Thẻ quốc tế (Visa, Mastercard, JCB).
  - [x] Tích hợp phương thức **Thanh toán khi nhận hàng (COD)** với **Bộ điều hướng khoảng cách (Location Matching Engine)**:
    - Hàng khô / bảo quản thường: Cho phép COD toàn quốc.
    - Hàng tươi sống ngắn ngày (`shelfLifeDays <= 14` ngày): Cho phép COD cho tuyến nội tỉnh và nội vùng (< 100km).
    - Hàng tươi sống giao xa liên vùng: Tự động khóa nút COD và thông báo người mua thanh toán trực tuyến để bảo vệ HTX khỏi rủi ro dập nát, thối hỏng.
  - [x] Tách bạch 5 máy trạng thái độc lập (Order, Shipment, COD, Reconciliation, Payout) và ghi nhận Sổ cái kép (Double-Entry Ledger).
  - [x] Đơn hàng online chuyển sang "Đã thanh toán" ngay khi cổng thanh toán bắn Webhook IPN thành công; Đơn COD chuyển thẳng sang "Chờ xác nhận" và sinh mã vận đơn thu hộ.

### Chức năng 6.2: Quản lý Quỹ Ký quỹ Tạm giữ (Escrow) 72 Giờ

- **Mô tả:** Giữ tiền thanh toán ở trạng thái ký quỹ an toàn, chỉ giải ngân cho HTX sau khi khách nhận hàng và hết thời gian trải nghiệm.
- **User Story:**
  > _Là một Khách hàng,_  
  > _Tôi muốn tiền của tôi được sàn bảo vệ an toàn trong 3 ngày sau khi nhận hàng,_  
  > _Để tôi yên tâm pha trà, dùng thử nông sản xem có đúng chất lượng cam kết hay không._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] 100% tiền thanh toán trực tuyến được ghi nhận vào tài khoản ký quỹ trung gian của sàn.
  - [x] **Quy tắc giải phóng tiền tạm giữ (Mở khóa tiền về Ví HTX):**
    - Tự động mở khóa sau đúng **72 giờ** (3 ngày) kể từ thời điểm bưu chính cập nhật trạng thái `delivered`, nếu không phát sinh khiếu nại.
    - **Trường hợp mở khóa sớm:** Khách hàng bấm nút _"Đã nhận và hài lòng"_ → Tiền mở khóa ngay lập tức về ví đối soát của HTX.
  - [x] Khi có khiếu nại hợp lệ trong khung giờ 72h: Số tiền bị **Đóng băng tuyệt đối** cho đến khi có phán quyết xử lý tranh chấp.

### Chức năng 6.3: Phân định Rạch ròi Nguồn Tài trợ Giảm giá và Hoa hồng Sàn

- **Mô tả:** Tự động tính toán các cấu phần tài chính minh bạch cho từng đơn hàng.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã,_  
  > _Tôi muốn thấy bảng phân tách số tiền thực nhận sau khi trừ hoa hồng sàn và cộng tiền sàn trợ giá voucher,_  
  > _Để HTX kiểm tra đối soát minh bạch và không bao giờ bị tính nhầm tiền túi._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Tự động khấu trừ hoa hồng sàn theo tỷ lệ ngành hàng (3%–5%), tính theo từng dòng hàng trên giá trị sau voucher của HTX (voucher sàn trợ giá không làm giảm nền tính hoa hồng). Tỷ lệ áp dụng được chốt (snapshot) tại thời điểm đặt hàng.
  - [x] Phân biệt rõ:
    - Voucher của HTX tự tạo: Trừ trực tiếp vào doanh thu thực nhận của HTX.
    - Voucher của Sàn OCOPify trợ giá: Sàn chịu chi phí; HTX nhận đủ tiền bán hàng gốc theo giá niêm yết.

### Chức năng 6.4: Chốt Kỳ Đối soát và Chi trả Doanh thu (Payout)

- **Mô tả:** Tự động tổng hợp các đơn hàng đã hoàn tất Escrow và chuyển tiền định kỳ vào tài khoản ngân hàng chính thức của HTX.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã,_  
  > _Tôi muốn nhận tiền bán hàng được chuyển khoản định kỳ vào ngày 1 và ngày 15 hàng tháng,_  
  > _Để HTX có nguồn vốn thanh toán đúng hẹn tiền nông sản cho các hộ xã viên._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Khóa sổ bảng kê đối soát tự động vào ngày 1 và ngày 15 hàng tháng (chỉ tổng hợp các đơn đã hoàn tất thời gian Escrow 72h).
  - [x] Hệ thống tự động cấn trừ các khoản nợ cước vận chuyển phát sinh (nếu có).
  - [x] Kế toán sàn duyệt lệnh chi trả; hệ thống chuyển tiền trực tiếp về Số tài khoản ngân hàng chính chủ đã xác thực của HTX.
  - [x] Gửi bảng sao kê đối soát chi tiết (file PDF/Excel kèm mã từng đơn con) về email của Chủ nhiệm HTX.

### Chức năng 6.5: Kết xuất Dữ liệu Báo cáo Thuế TMĐT (Nghị định 91/2022/NĐ-CP)

- **Mô tả:** Cung cấp công cụ xuất dữ liệu danh sách người bán và doanh thu định kỳ theo đúng quy định pháp luật của Tổng cục Thuế Việt Nam dành cho Sàn giao dịch TMĐT.
- **User Story:**
  > _Là một Cán bộ kế toán sàn (Finance Admin),_  
  > _Tôi muốn định kỳ hàng quý kết xuất dữ liệu thông tin và doanh thu của toàn bộ các HTX theo đúng chuẩn XML/Excel của Tổng cục Thuế,_  
  > _Để sàn nộp báo cáo lên Cổng thông tin TMĐT đúng thời hạn và tuân thủ tuyệt đối Nghị định 91/2022/NĐ-CP._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Tự động tổng hợp dữ liệu định kỳ mỗi quý cho từng chủ thể HTX bao gồm: Tên tổ chức/cá nhân, Mã số thuế, Số CCCD/ĐKKD, Địa chỉ trụ sở/vùng trồng, Tổng doanh thu từng tháng, và Số tài khoản ngân hàng nhận tiền Payout.
  - [x] Doanh thu từng tháng của HTX được tính theo tháng đơn con giao thành công (`delivered`), đã trừ các khoản hoàn tiền được duyệt. Mỗi lần xuất lại tạo phiên bản mới, không ghi đè bản đã xuất.
  - [x] Xuất file báo cáo theo đúng định dạng chuẩn (XML/Excel) tương thích với Cổng thông tin TMĐT của Tổng cục Thuế (`thuethientu.gdt.gov.vn`).
  - [x] Tự động kiểm tra và cảnh báo các hồ sơ HTX bị thiếu hoặc sai định dạng MST/CCCD trước khi tạo file báo cáo.

---

## PHÂN HỆ 7: KHIẾU NẠI, ĐỔI TRẢ & HOÀN TIỀN TRỰC TIẾP (DISPUTE & CONTROLLED REFUND)

### Chức năng 7.1: Mở Khiếu nại Đơn giản & Cơ chế Hoàn tiền Không cần Trả hàng (Có Kiểm soát)

- **Mô tả:** Bảo vệ tối đa quyền lợi người tiêu dùng, loại bỏ thủ tục gửi trả hàng cồng kềnh đối với nông sản bị lỗi/hỏng hóc, đồng thời ngăn chặn hành vi trục lợi.
- **User Story:**
  > _Là một Khách hàng nhận được gói hạt điều bị xì hơi ỉu mềm hoặc chai mật ong bị nứt nắp,_  
  > _Tôi muốn gửi ảnh chụp phản ánh và được hoàn tiền nhanh chóng mà không bị bắt đóng thùng gửi trả lại,_  
  > _Để tôi không mất thời gian và không phải trả thêm tiền ship bưu điện._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Khách chỉ có thể mở khiếu nại trong vòng **72 giờ** kể từ lúc bưu chính báo `delivered` **với điều kiện khách chưa bấm nút "Đã nhận và hài lòng"**. Một khi khách đã chủ động xác nhận hài lòng, quyền mở khiếu nại trên sàn chính thức đóng lại.
  - [x] Danh mục lý do mở khiếu nại bao gồm: (1) Hư hại, bể vỡ do vận chuyển; (2) Hàng cận date, hết hạn sử dụng (<50% HSD); (3) Giao sai quy cách, thiếu số lượng sản phẩm.
  - [x] Bằng chứng đơn giản, thực tế: Yêu cầu ảnh chụp rõ nét nhãn vận đơn dán trên thùng và ảnh chụp cận cảnh vị trí sản phẩm bị lỗi/hỏng.
  - [x] **Chính sách Hoàn tiền Không cần Trả hàng (Refund without Return) có kiểm soát:**
    - **Đơn hàng giá trị nhỏ (≤ 150.000đ):** Khi khiếu nại được duyệt, khách được hoàn tiền 100% ngay và tự giữ lại/tiêu hủy sản phẩm tại nhà.
    - **Hạn mức tài khoản:** Mỗi tài khoản người mua chỉ được áp dụng cơ chế "hoàn tiền không trả hàng" tối đa **02 lần trong 12 tháng gần nhất** (tính trượt theo ngày ra phán quyết) để ngăn chặn gian lận trục lợi. _(Ngoại lệ: Khiếu nại vi phạm Tiêu chuẩn Hạn sử dụng - Date Mới được hoàn tiền ngay không phụ thuộc hạn mức này vì lỗi hoàn toàn do HTX)._
    - **Đơn hàng giá trị cao (> 150.000đ):** Bắt buộc kích hoạt quy trình bưu tá của đối tác vận chuyển đến tận nhà khách hàng thu hồi sản phẩm lỗi mang về trước khi giải ngân hoàn tiền.
  - [x] Ngay khi khiếu nại được tạo, hệ thống lập tức phong tỏa số tiền đơn con đó trong quỹ Escrow.
  - [x] **SLA phân xử 7 ngày:** Mỗi đơn con chỉ có tối đa 01 khiếu nại. Quá 7 ngày kể từ lúc mở mà sàn chưa phán quyết, hệ thống tự động duyệt khiếu nại và áp dụng quy tắc hoàn tiền như khi cán bộ duyệt.
  - [x] **Số tiền hoàn & trách nhiệm chi phí:** Số tiền hoàn tối đa bằng giá trị thực trả của đơn con (đã gồm cước vận chuyển). Khiếu nại lỗi Hạn sử dụng mặc định hoàn toàn bộ giá trị thực trả. Khi hoàn một phần, phần còn lại của đơn con vẫn được giải ngân cho HTX. Toàn bộ tiền hoàn do lỗi của HTX (hư hại, cận date, thiếu/sai hàng) do HTX chịu; cước thu hồi hàng (nếu có) cấn trừ vào Payout.

### Chức năng 7.2: Quy trình Xử lý Đơn Giao Thất Bại & Chuyển Hoàn (RTO Policy)

- **Mô tả:** Quy định trách nhiệm chi phí vận chuyển khi khách hàng không nhận hàng, bảo vệ quyền lợi chính đáng cho HTX.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã bị khách từ chối nhận hàng vô cớ,_  
  > _Tôi muốn kiện hàng chuyển hoàn về xưởng và tôi không phải chịu tiền ship oan,_  
  > _Để HTX của tôi không bị tổn thất chi phí vận chuyển do lỗi từ phía người mua._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Bưu tá giao hàng thất bại 3 lần (do khách không nghe máy hoặc từ chối nhận vô cớ): Bưu kiện tự động chuyển sang trạng thái chuyển hoàn (`RTO - Return to Origin`) về lại xưởng HTX.
  - [x] Khi HTX xác nhận đã nhận lại kiện hàng: Hệ thống chuyển đơn sang trạng thái "Đã chuyển hoàn".
  - [x] **Quy tắc khấu trừ dòng tiền hoàn:** Tiền hoàn lại cho khách sẽ bị khấu trừ: 100% cước ship chiều đi + Toàn bộ cước phí chuyển hoàn do bưu chính quy định (thông thường bằng 50% cước chiều đi). Khoản tiền này được dùng để thanh toán cước vận chuyển 2 chiều cho đối tác bưu chính.
  - [x] Nếu lỗi giao thất bại do bưu tá (không phát hàng mà tự ý báo hoàn): Khách được hoàn 100% tiền hàng + tiền ship, đơn vị bưu chính chịu trách nhiệm bồi thường chi phí.

### Chức năng 7.3: Tự động Hoàn tiền Trực tiếp về Tài khoản Ngân hàng / Ví Gốc

- **Mô tả:** Sử dụng API Hoàn tiền (Refund API) của cổng thanh toán để trả tiền mặt về đúng tài khoản nguồn của người mua.
- **User Story:**
  > _Là một Khách hàng được chấp thuận khiếu nại,_  
  > _Tôi muốn nhận lại tiền hoàn trực tiếp vào tài khoản ngân hàng tôi vừa quét mã VietQR,_  
  > _Để tôi nhận lại tiền mặt thực tế, không bị ép giữ lại điểm thưởng hay voucher trên sàn._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Hỗ trợ cơ chế **Hoàn tiền một phần (Partial Refund)** nếu chỉ có 1 món trong đơn hàng bị hỏng.
  - [x] Hệ thống phát lệnh gọi Refund API của cổng thanh toán trả tiền thẳng về Tài khoản ngân hàng / Ví điện tử gốc của khách hàng.
  - [x] Tiền hoàn về tài khoản của khách trong vòng 24–48 giờ làm việc kể từ thời điểm phán quyết được ban hành.

---

## PHÂN HỆ 8: KHUYẾN MẠI, MÃ GIẢM GIÁ & KỶ LUẬT VẬN HÀNH GIAN HÀNG (MARKETING & MERCHANT POLICY)

### Chức năng 8.1: Tạo và Quản lý Mã Giảm giá (Voucher)

- **Mô tả:** Cung cấp công cụ kích cầu mua sắm cho Sàn OCOPify và từng Hợp tác xã.
- **User Story:**
  > _Là một Chủ nhiệm Hợp tác xã,_  
  > _Tôi muốn tạo mã giảm 20.000đ cho đơn từ 200.000đ dành riêng cho các sản phẩm của HTX tôi,_  
  > _Để khuyến khích khách hàng mua nhiều hàng hơn trong dịp đầu vụ thu hoạch._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Hỗ trợ cấu hình: Giảm theo số tiền cố định (VNĐ) hoặc Giảm theo tỷ lệ % (có chặn mức giảm tối đa).
  - [x] Cài đặt điều kiện: Đơn hàng tối thiểu, tổng số lượt sử dụng, giới hạn lượt dùng mỗi khách, ngày bắt đầu và ngày kết thúc.
  - [x] **Mã của Hợp tác xã:** Chỉ có giá trị khi mua hàng của chính HTX phát hành, không dùng chéo sang HTX khác.

### Chức năng 8.2: Áp dụng Đồng thời Ưu đãi Toàn sàn và Ưu đãi Gian hàng

- **Mô tả:** Cho phép người mua kết hợp mã giảm giá của sàn và mã giảm giá riêng của nhà vườn.
- **User Story:**
  > _Là một Khách hàng,_  
  > _Tôi muốn dùng đồng thời Mã giảm giá của Sàn OCOPify và Mã tri Phần của Hợp tác xã,_  
  > _Để được hưởng mức giá ưu đãi nhất khi mua nông sản chất lượng._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Cho phép kết hợp tối đa: 01 Mã giảm giá sàn + 01 Mã giảm giá riêng cho mỗi HTX có trong giỏ hàng.
  - [x] Hiển thị chi tiết từng dòng giảm giá minh bạch tại màn hình tính tiền.
  - [x] Khi đơn hàng bị hủy:
    - Đối với Voucher của HTX: Chỉ hoàn lại lượt dùng nếu đơn con của chính HTX đó bị hủy.
    - Đối với Voucher toàn sàn: **Chỉ hoàn lại lượt dùng khi TOÀN BỘ các đơn con trong Master Order bị hủy**. Nếu chỉ hủy một phần đơn con, voucher sàn không được hoàn lại mà được bảo lưu tỷ lệ phân bổ trên các đơn con còn lại để tránh trục lợi.

### Chức năng 8.3: Chế tài Vận hành & Kiểm soát Tỷ lệ Hủy đơn của Người bán

- **Mô tả:** Duy trì uy tín nền tảng và bảo vệ trải nghiệm của người mua bằng cách xử phạt các gian hàng thường xuyên để trôi đơn hoặc hết hàng.
- **User Story:**
  > _Là một Quản trị viên sàn (Platform Admin),_  
  > _Tôi muốn hệ thống tự động cảnh báo và tạm khóa các gian hàng có tỷ lệ hủy đơn cao,_  
  > _Để loại bỏ các chủ thể OCOP thiếu trách nhiệm, bảo vệ niềm tin của người tiêu dùng._
- **Tiêu chí nghiệm thu nghiệp vụ:**
  - [x] Hệ thống tự động tính chỉ số **Tỷ lệ Hủy đơn do lỗi Người bán (Seller Fault Cancellation Rate)** trong chu kỳ 30 ngày. Áp dụng cấp độ Đơn con (Sub-orders) thay vì Đơn tổng:
        `CancellationRate = (SubOrders_AutoCancelled + SubOrders_VendorCancelled) / Total_SubOrders * 100%`
        Trong đó `Total_SubOrders` chỉ gồm các đơn con đã thanh toán trong 30 ngày (không tính đơn chưa thanh toán/hết hạn thanh toán). Chỉ áp dụng cảnh báo và chế tài khi `Total_SubOrders` đạt tối thiểu **10 đơn** trong chu kỳ để tránh khóa oan gian hàng mới (ngưỡng cấu hình được).
  - [x] **Mức cảnh báo (Tỷ lệ hủy từ 5% - 10%):** Hệ thống gửi thông báo nhắc nhở cảnh cáo qua Zalo của Chủ nhiệm HTX.
  - [x] **Mức phạt (Tỷ lệ hủy vượt 10%):**
    - Tự động **Tạm khóa gian hàng vi phạm (Ẩn toàn bộ sản phẩm trên sàn) trong vòng 07 ngày**.
    - Hạ bậc xếp hạng xuất hiện trên Bản đồ tỉnh thành.
    - Cán bộ thẩm định sàn liên hệ trực tiếp để đánh giá lại năng lực cung ứng; sau tối thiểu 07 ngày, gian hàng chỉ được mở bán lại khi cán bộ thẩm định xác nhận gỡ khóa.

---

## 4. TỔNG KẾT MA TRẬN VAI TRÒ VÀ TRÁCH NHIỆM (RACI)

| Nhóm Chức năng Nghiệp vụ                  | Khách hàng (Customer B2C) | Chủ nhiệm HTX (Vendor Admin) | Cán bộ Thẩm định (Compliance) | Kế toán Sàn (Finance Admin) | Cán bộ Phân xử (Dispute) | Quản trị Sàn (Platform Admin) |
| ----------------------------------------- | :-----------------------: | :--------------------------: | :---------------------------: | :-------------------------: | :----------------------: | :---------------------------: |
| **Đăng ký & Duyệt hồ sơ HTX**             |             -             |          Thực hiện           |     **Thẩm định & Duyệt**     |              -              |            -             |           Giám sát            |
| **Đăng bán Nông sản Khô**                 |            Xem            |      **Tạo & Quản lý**       |               -               |              -              |            -             |    **Kiểm duyệt nội dung**    |
| **Cam kết Hạn sử dụng 50%**               |     Kiểm tra khi nhận     |    **Tuân thủ xuất date**    |               -               |              -              |    Xử lý vi phạm date    |           Giám sát            |
| **Truy xuất Nguồn gốc QR (2.4)**          |       Quét tra cứu        |  **Cập nhật dữ liệu & Tem**  |       Đối soát QĐ OCOP        |              -              |            -             |       Giám sát hiển thị       |
| **Đánh giá Sản phẩm Verified (3.4)**      |  **Đánh giá & Gửi ảnh**   |      Phản hồi nhận xét       |               -               |              -              | Phối hợp nếu có phàn nàn |    **Kiểm duyệt nội dung**    |
| **Tìm kiếm & Đặt mua hàng**               |       **Thực hiện**       |              -               |               -               |              -              |            -             |               -               |
| **Tách đơn & Hủy đơn con (4.2, 4.3)**     |    Yêu cầu hủy đơn con    |        Chuẩn bị hàng         |               -               |     **Hoàn tiền tỷ lệ**     |            -             |      Giám sát tỷ lệ hủy       |
| **Quản lý Voucher & Giảm giá (8.1, 8.2)** |      **Áp dụng mã**       |        **Tạo mã HTX**        |               -               | **Đối soát nguồn trợ giá**  |            -             |   **Tạo mã sàn & Giám sát**   |
| **Thanh toán Trực tuyến 100%**            |   **Thanh toán online**   |           Theo dõi           |               -               |      Giám sát cổng TT       |            -             |               -               |
| **Báo đơn Zalo & SLA 24h**                |      Nhận thông báo       |    **Xác nhận trong 24h**    |               -               |              -              |            -             |      Giám sát tỷ lệ hủy       |
| **Bàn giao Bưu chính qua QR**             |             -             |     **Mở QR cho bưu tá**     |               -               |              -              |            -             |    Giám sát SLA phát hàng     |
| **Ký quỹ Tạm giữ Escrow 72h**             |   Nhận hàng/Trải nghiệm   |        Theo dõi số dư        |               -               |     **Quản lý Escrow**      |            -             |               -               |
| **Đối soát & Bù trừ Cước Payout**         |             -             |     **Xác nhận & Nhận**      |               -               |  **Cấn trừ cước & Payout**  |            -             |           Giám sát            |
| **Báo cáo Thuế TMĐT (NĐ 91)**             |             -             |      Cung cấp MST/CCCD       |      Thẩm định MST/CCCD       |    **Kết xuất nộp Thuế**    |            -             |           Giám sát            |
| **Cảnh báo Hạn Chứng nhận (1.4)**         |             -             |    **Nộp hồ sơ gia hạn**     |     **Thẩm định gia hạn**     |              -              |            -             |     Tự động ẩn SP hết hạn     |
| **Xử lý Chuyển hoàn (RTO)**               |     Chịu trừ phí ship     |        Nhận lại hàng         |               -               |      Cấn trừ tiền hoàn      |     Phân xử lỗi giao     |               -               |
| **Khiếu nại & Hoàn tiền Trực tiếp**       |     **Mở khiếu nại**      |     Giải trình/Phối hợp      |               -               |       Lệnh Refund NH        |    **Ra phán quyết**     |               -               |
| **Kỷ luật Tỷ lệ Hủy Người bán**           |             -             |      Chấp hành quy chế       |               -               |              -              |            -             |    **Tạm khóa gian hàng**     |

---

## 4A. NGOÀI PHẠM VI MVP

Các nội dung sau chủ động không triển khai trong giai đoạn MVP: quản lý truy xuất theo lô/ngày sản xuất (MVP truy xuất theo sản phẩm, HTX cam kết hạn dùng khi xác nhận đơn); tự động cộng lại tồn kho khi đơn chuyển hoàn RTO (HTX tự cập nhật); thay đổi thông tin pháp lý sau khi hồ sơ đã duyệt; nhiều kho hoặc nhiều tài khoản ngân hàng trên một HTX; công cụ quản trị nội dung trang chủ (banner, phân khu); danh sách yêu thích, theo dõi gian hàng, chat khách–HTX.

---

## 5. CAM KẾT CHẤT LƯỢNG VÀ NGUYÊN TẮC NGHIỆM THU MVP

1. **100% Sản phẩm chính danh OCOP Nông sản Khô/Chế biến:** Toàn bộ sản phẩm hiển thị công khai trên sàn bắt buộc phải thuộc nhóm nông sản khô/chế biến bảo quản thường, có Giấy chứng nhận OCOP từ 3 sao trở lên còn thời hạn hiệu lực và đã qua thẩm định.
2. **Kiểm soát Ký quỹ Escrow & Đối soát Bưu cục Toàn vẹn:** Dòng tiền thanh toán trực tuyến được đưa thẳng vào Escrow; dòng tiền COD được kiểm soát qua 4 cổng an toàn (Đã giao hàng, Đã thu COD, Bưu cục đã chuyển tiền về ngân hàng Sàn, Hết 72h không khiếu nại) trước khi thực hiện chi trả doanh thu Payout cho HTX.
3. **Kỷ luật Vận hành Bưu chính & SLA 24 Giờ:** Tự động tạo mã vận đơn bưu chính, tích hợp báo đơn Zalo ZNS/SMS tức thì kèm mã QR; hệ thống tự động hủy đơn và hoàn tiền ngay nếu HTX không xác nhận trong vòng 24 giờ. Chế tài phạt khóa gian hàng nếu tỷ lệ hủy đơn vượt 10%.
4. **Kiểm soát Gian lận & Phân định RTO Công bằng:** Giới hạn hoàn tiền không cần trả hàng cho đơn ≤ 150.000đ (tối đa 2 lần/12 tháng gần nhất); đơn chuyển hoàn do lỗi khách tự động bị trừ chi phí vận chuyển hai chiều.
5. **Tự động Bù trừ Chênh lệch Cân nặng:** Mọi cước phí phát sinh do HTX đóng gói vượt kích thước khai báo được hệ thống tự động cấn trừ chính xác từng đồng vào kỳ Payout ngày 1 và 15 hàng tháng.
6. **Cam kết Hạn sử dụng Mới:** 100% sản phẩm gửi cho khách còn tối thiểu 50% hạn sử dụng; hỗ trợ hoàn tiền 100% ngay tại chỗ nếu vi phạm date.
7. **Tuân thủ Báo cáo Thuế TMĐT (Nghị định 91/2022/NĐ-CP):** Sẵn sàng module kết xuất file báo cáo XML/Excel chuẩn để nộp cơ quan thuế định kỳ mỗi quý.
8. **Tự động Tách đơn & Minh bạch Cước Đa Nhà Cung cấp:** 100% đơn hàng chứa sản phẩm từ nhiều HTX khác nhau được tự động tách thành các đơn hàng con độc lập; cước bưu chính được tính toán minh bạch theo tọa độ kho từng xưởng tới địa chỉ người nhận.
9. **Toàn vẹn Tài chính & Phân bổ Giảm giá theo Tỷ lệ (Pro-rata):** Thuật toán phân bổ voucher sàn theo tỷ lệ giá trị đơn hàng con đảm bảo chính xác tuyệt đối; việc hủy đơn con không làm sai lệch số tiền thực trả của các đơn con còn lại và bảo toàn ngân sách kế toán sàn.
10. **Kỷ luật Chi trả Doanh thu (Payout SLA) Định kỳ:** 100% đơn hàng hoàn tất thời hạn ký quỹ Escrow 72h được tổng hợp đối soát tự động và chuyển khoản trực tiếp về tài khoản ngân hàng chính chủ của HTX đúng vào ngày 1 và ngày 15 hàng tháng, kèm sao kê cấn trừ cước minh bạch.
