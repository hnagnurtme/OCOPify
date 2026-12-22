---
title: Bố cục co giãn và dữ liệu API thật cho luồng mua hàng mobile
status: Đã chốt
date: 2026-11-06
lane: auth-polish
scope: mobile/src customer screens, cart state và API adapters
---

## Bối cảnh

Ảnh người dùng cung cấp trùng CartScreen trong mobile/ (SDK 58); apps/mobile/ chỉ có status screen. Tên HTX thiếu flexShrink/minWidth trong hàng có CTA; các hàng giá, voucher và tên đơn thiếu khả năng xuống dòng. Đã đọc Figma Customer 61:4210, cart 612:43274/612:43298, checkout summary 612:43271 và order card 614:36032; nguồn tham khảo chức năng bổ sung là OCOPify_Functional_Specification.md do người dùng cung cấp.

Code đang dùng số tiền, địa chỉ và kiện hàng mẫu; voucher chỉ hiện toast; mutation giỏ hàng bỏ qua lỗi; response giỏ rỗng giữ dữ liệu cũ. Đây là sai lệch so với hợp đồng CartDetailResponseDto và OrderDetailResponseDto đang có.

## Quyết định

Giữ cấu trúc màn và tài sản hiện có, dùng flex/minWidth/truncation cho tên trong vùng hẹp, cho giá/CTA xuống dòng khi thiếu chỗ, dùng minHeight/padding ở các control chứa text. Form dùng KeyboardAvoidingView với ScrollView; safe area top do HomeHeader quản lý, bottom do shell hoặc bottom navigation quản lý.

Giỏ hàng lấy dữ liệu nhóm vendor, giá, phí ship, voucher, canCheckout từ API. Mutation chờ server và báo lỗi; không thay bằng dữ liệu giả khi server trả rỗng. Checkout kiểm tra địa chỉ/selection và giữ Idempotency-Key khi retry cùng yêu cầu. Theo dõi đơn dùng snapshot, trạng thái và lịch sử thật. Không thay đổi API/schema hoặc chính sách thanh toán của backend; không thêm COD theo mẫu Figma.

## Phạm vi và kiểm chứng

Không có CodeGraph index. Đã rà call sites store trong home, product, search, profile, auth và layout. Các API response mới dùng type từ @repo/api-contract. Thêm kiểm tra hành vi cho cart response rỗng, mutation thất bại, vendor selection/voucher, snapshot đơn và retry checkout; chạy typecheck/lint, layout harness và verify thích hợp. Báo cáo riêng giới hạn kiểm chứng trên thiết bị.

## Lệch Figma có chủ đích

Dữ liệu mẫu trong Figma được thay bằng dữ liệu API; không tải ảnh sản phẩm mẫu thay cho ảnh động. Chiều cao cố định của hàng text được chuyển thành minHeight, hàng có thể xuống dòng theo màn hình và cỡ chữ accessibility. Trạng thái chưa tải/không có dữ liệu hiển thị rõ thay vì điền ví dụ.
