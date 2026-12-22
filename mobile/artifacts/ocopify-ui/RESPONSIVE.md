# Bản responsive — 29/10/2026

Đã áp dụng trực tiếp trong `/Users/klynh/Developer/OCOPify/mobile`.

## Các thay đổi

- Vendor: Theo dõi/Chat chia đều chiều ngang còn lại cạnh avatar, avatar nhỏ hơn trên máy hẹp; nút xếp dọc khi font scale lớn. Giữ kích thước chữ trong avatar trang trí, tên gian hàng vẫn theo cỡ chữ hệ thống.
- Home (cả `/` và `/home`), search, vendor: card tính từ chiều rộng sử dụng được sau safe area, padding và gap. Hàng cuối lẻ giữ cùng chiều rộng; hai cột ở font mặc định trên các máy 320–440 điểm, một cột khi chữ lớn không đủ chỗ. FlatList đổi key khi số cột thay đổi.
- Product demo/API: gallery theo chiều rộng safe area và giữ trang ảnh khi resize; CTA có khoảng an toàn ngang và đo chiều cao để chừa chỗ cuộn. Variants, metadata và đánh giá có thể xuống dòng.
- Login/register/forgot-password: safe area ngang/dưới, banner theo kích thước cửa sổ, form giới hạn chiều dài dòng ở màn rộng, các hàng liên kết có thể wrap; giữ ScrollView/KeyboardAvoidingView.
- Bottom navigation: chiều cao tự tăng theo nhãn, chữ xuống dòng trong đúng ô. Không ép cỡ chữ hệ thống về một giá trị cố định.

## Code để dùng

- `responsive-screens.zip`: route, feature và hook liên quan, giữ đúng đường dẫn từ thư mục mobile. Gói dành cho dự án hiện tại; sử dụng service, assets, tokens và dependencies đã có. Khi chuyển sang worktree khác, xem diff trước để giữ các thay đổi riêng ở đó.
- `vendor-detail.tsx.txt`: bản gộp một file cho `src/app/vendor/[id].tsx`, đã nhúng hook responsive.
- `search.tsx.txt`: bản gộp một file cho `src/app/search.tsx`, đã nhúng hook responsive.
- Các bản route/feature `.txt` còn lại phản ánh code trong workspace và cần `src/shared/hooks/` đi kèm.

## Kiểm tra đã thực hiện

```sh
just --justfile scripts/responsive-check.just verify
```

Typecheck toàn mobile, lint các màn liên quan và 240 trường hợp tính layout đều đạt. Ma trận gồm 320, 360, 375, 390, 393, 412, 414, 430, 440, 667, 844, 932 điểm; font scale 1–2; khoảng cách 8/12 và safe area ngang. Đây là kiểm tra công thức kích thước, không phải 240 lần chạy UI trên thiết bị thật.

Đã xem screenshot iPhone 16 Plus: hai trang chủ, tìm kiếm, sản phẩm demo, vendor, login/register/forgot-password; vendor được kiểm tra thêm ở cỡ chữ trợ năng lớn, sau đó trả cỡ chữ về ban đầu. Gallery API đã được kiểm tra code/typecheck, chưa xác nhận ảnh runtime của nhánh API. iPhone SE Simulator được bỏ qua và tắt theo yêu cầu người dùng; chưa kiểm tra trực tiếp thiết bị Android.

`just verify` toàn monorepo dừng ở lỗi định dạng có sẵn ngoài phạm vi sửa (bao gồm file Pods sinh tự động). Không sửa các file đó để làm sạch kiểm tra này.

Các ảnh `responsive-*.png` là screenshot kiểm tra; `responsive-vendor-final.png` là trạng thái cuối ở cỡ chữ mặc định.
