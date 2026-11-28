---
id: mobile-restore-vendor-navigation
title: Nối các nút Xem gian hàng vào route vendor hiện có
status: Đã chốt
date: 2026-10-29
scope: home-screen.tsx, app/home.tsx, product-detail-demo-screen.tsx, product-detail-api-screen.tsx
---

Nút trong CooperativesSection chưa nhận callback từ HomeScreen; nút chi tiết sản phẩm chỉ hiện Alert. Truyền callback điều hướng vào trang chủ, thay Alert bằng router.push('/vendor/[id]') và thêm CTA cho thẻ gian hàng trong app/home.tsx. Truyền ID vendor của sản phẩm/API hoặc ID mẫu htx-suoi-giang. Màn vendor đích vẫn dùng fixture đã được người dùng yêu cầu, chưa fetch theo ID. Không đổi API hoặc dữ liệu thương mại. Đồng bộ bản code xuất để copy không làm mất liên kết.
