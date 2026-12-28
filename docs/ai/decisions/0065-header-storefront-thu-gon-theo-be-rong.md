---
id: DR-0065
title: Header trang bán hàng thu menu vào nút bấm dưới 1280px và ẩn dần phần phụ
status: Đã chốt
date: 2026-12-28
lane: ui-foundation
author: UI Designer / Claude Opus 5.6
scope: apps/web/src/features/home/components/layout/storefront-header.tsx
---

## Bối cảnh

Với tài khoản người bán, `StorefrontHeader` cần 1654px để hiện đủ logo, 7 mục menu, 4 biểu tượng, nút "Kênh Người Bán HTX" và tên người dùng. Mọi phần đều `shrink-0`, nên màn hẹp hơn bị tràn ngang và mất menu tài khoản. Dưới 1024px, menu bị ẩn mà không có lối thay thế.

## Quyết định

| Bề rộng         | Menu chính              | Kênh Người Bán HTX    | Tên người dùng      |
| :-------------- | :---------------------- | :-------------------- | :------------------ |
| Dưới 640px      | Nút menu, logo chỉ hình | Trong menu và avatar  | Ẩn                  |
| 640 đến 1279px  | Nút menu                | Trong menu và avatar  | Hiện từ 768px       |
| 1280 đến 1535px | Một hàng, chữ nhỏ       | Trong menu của avatar | Ẩn                  |
| Từ 1536px       | Một hàng, chữ thường    | Nút riêng             | Hiện, trừ người bán |

Menu thu gọn là một bảng mở ngay dưới header, đóng khi chọn mục, bấm lại nút hoặc nhấn Escape.

## Vì sao

Tên người dùng và lối vào kênh người bán đều có sẵn trong menu avatar, nên ẩn chúng không làm mất chức năng. Menu chính thì không có chỗ nào khác, nên phải có nút mở.

## Phương án đã loại và vì sao

| Phương án                     | Vì sao loại                                                                                                              |
| :---------------------------- | :----------------------------------------------------------------------------------------------------------------------- |
| Dùng primitive `Drawer`       | `Drawer` cố định `lg:hidden`, và `backdrop-blur` của header làm phần tử `fixed` bên trong bị giới hạn trong khung header |
| Cho header cuộn ngang         | Người dùng không thấy phần bị khuất                                                                                      |
| Rút gọn nhãn "Kênh Người Bán" | Vẫn tràn ở 1280px                                                                                                        |

## Phạm vi ảnh hưởng

- File chạm: `storefront-header.tsx`, `storefront-mobile-menu.tsx` (mới), locale `home.json`.
- Mọi trang dùng `StorefrontHeader`.
- Có đổi hợp đồng API / schema không: **không**.
