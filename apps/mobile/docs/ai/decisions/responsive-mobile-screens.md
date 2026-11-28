---
id: mobile-responsive-screens
title: Co giãn màn hình theo viewport, safe area và cỡ chữ hệ thống
status: Đã chốt
date: 2026-10-29
scope: mobile/src/app, features và shared/hooks
---

## Quyết định

Theo yêu cầu người dùng, hai nút Theo dõi/Chat giãn đều hết phần chiều ngang còn lại cạnh avatar; giảm avatar trên máy hẹp và cho nút xếp dọc ở cỡ chữ trợ năng lớn. Không ép nội dung vào một kích thước điện thoại cố định.

Dùng hook chung tính chiều rộng viewport sau safe area, chiều rộng card sau padding/gap và số cột theo cỡ chữ. Giữ hai cột trên điện thoại 320–440 điểm ở font mặc định; chuyển một cột khi chữ lớn không đủ chỗ. FlatList có key theo số cột để tránh lỗi khi resize. Hàng cuối lẻ vẫn cùng kích thước card. Các hàng metadata/actions cho wrap; ảnh local có khung riêng và hai chiều rõ ràng. Gallery tính lại offset khi đổi chiều rộng. Safe area ngang áp dụng cho home, search, product và auth; bottom bar sản phẩm vẫn cố định và đo chiều cao thực tế. Form auth cuộn khi bàn phím xuất hiện.

## Phạm vi

Rà mọi route hiện có: index/home, search, vendor, product (demo/API), login, register, forgot-password. Không đổi API, nghiệp vụ hay dependency. Không có CodeGraph index. Kiểm tra call sites ProductCard, BottomNavigation, AppButton và AppTextInput trong các màn này trước khi chỉnh dùng chung; các primitive ở đây là React Native tự viết, không phải shadcn.

## Kiểm tra

Typecheck/lint qua just; kiểm tra công thức layout với ma trận 320/360/375/390/393/412/414/430/440 điểm, safe area ngang và font scale lớn; kiểm tra Simulator ở kích thước khả dụng. Không tuyên bố đã kiểm thử mọi thiết bị Android/iOS thật. Đồng bộ artifact code để không copy đè lại bản cố định cũ.

Kết quả: 240 tổ hợp kiểm tra công thức đạt; đã kiểm tra iPhone Plus và chữ lớn. Người dùng yêu cầu bỏ qua iPhone SE. Chỉ chữ HTX trong avatar trang trí giới hạn multiplier 1.2 để vừa hình tròn; nội dung chính vẫn dùng cỡ chữ hệ thống. Shared UI primitives không bị sửa; thay đổi dùng chung nằm ở ProductCard, BottomNavigation và hook responsive.
