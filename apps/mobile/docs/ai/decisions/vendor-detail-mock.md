---
id: mobile-vendor-detail-mock
title: Dựng gian hàng mẫu theo bốn ảnh thiết kế
status: Đã chốt
date: 2026-10-28
lane: vendor
scope: mobile/src/app/vendor/[id].tsx và mobile/src/features/vendors/
---

## Bối cảnh

Người dùng yêu cầu màn Chi tiết gian hàng dùng mock data theo bốn ảnh đính kèm. Đây là bản xem thử giao diện, chưa tích hợp API gian hàng, giỏ hàng hay chat.

## Quyết định

Dùng route Expo Router động, feature riêng và fixture cục bộ. Ba tab Gian hàng, Tất cả sản phẩm, Bộ sưu tập; mở chi tiết bộ sưu tập trong tab thứ ba. Danh sách chính dùng FlatList, ảnh có khung giới hạn hai chiều; bottom navigation là sibling độc lập. Theo dõi, lưu ưu đãi, lọc, sắp xếp và giỏ hàng mẫu chỉ lưu trong bộ nhớ màn hình. Không gọi backend hay tạo đơn hàng.

## Lệch thiết kế

- Ưu tiên header HTX trong ảnh thay cho cover tràn đầu trang được mô tả bằng chữ; cover xuất hiện ở câu chuyện và bộ sưu tập.
- Dùng ảnh local có sẵn, nên ảnh bộ sưu tập không trùng hoàn toàn ảnh thiết kế.
- Dùng token hiện tại, màu chính #1E6915 theo yêu cầu người dùng; native status bar và safe area thật.
- Mock danh mục có sản phẩm đa dạng để bộ lọc/sắp xếp có thể kiểm tra, thay vì lặp cùng một ảnh mật ong.

## Phạm vi

Thêm route và feature vendors; không đổi API, schema, shared UI. Không có CodeGraph index. Xuất toàn bộ nguồn trong artifacts/ocopify-ui/VENDOR-SOURCE.md, kèm fixture và hướng dẫn chạy. Lint và typecheck qua just trước bàn giao.
