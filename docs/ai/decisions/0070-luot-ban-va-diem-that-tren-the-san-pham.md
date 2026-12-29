---
id: DR-0070
title: 'Thẻ sản phẩm hiện lượt bán và điểm tính từ database; bản triển khai có dữ liệu mô phỏng phải hiện dải "Bản demo"'
status: Đã chốt
date: 2026-12-29
lane: contract
author: Implementer / Opus 5.6
scope: apps/api/drizzle/0055_product_sold_count.sql, apps/api/src/modules/products/**, apps/api/src/modules/vendors/**, thẻ sản phẩm và trang gian hàng trên web, dải thông báo trên web và mobile
---

## Bối cảnh

`soldCount` luôn trả 0 và thẻ sản phẩm luôn nhận `ratingAverage: null`. Web che chỗ trống bằng số bịa: "5.0", 12 đánh giá, đã bán 450, giống nhau ở mọi sản phẩm. [Plan 17](../../../plan/17-seed-du-lieu-demo-production.md) sẽ đưa đơn hàng và đánh giá mô phỏng lên site công khai, nên số trên thẻ phải thật với database, và người xem phải biết dữ liệu là mô phỏng.

## Quyết định

1. **Lượt bán** là tổng `order_items.quantity` của các đơn con `DELIVERED` hoặc `COMPLETED` và chưa hoàn tiền (`escrow_status <> 'REFUNDED'`). Hàm `public.catalog_product_sold_count(uuid)` tính số này, chạy bằng quyền chủ sở hữu (`SECURITY DEFINER`) và chỉ trả một con số.
2. **Điểm và số đánh giá** tính từ đánh giá `APPROVED` chưa xoá. Sản phẩm chưa có đánh giá trả `null` và 0.
3. **Giao diện không bịa số.** Chưa có đánh giá thì ghi "Chưa có đánh giá"; chưa bán được thì không hiện dòng lượt bán.
4. **Dải "Bản demo"** bật bằng `VITE_DEMO_NOTICE` và `EXPO_PUBLIC_DEMO_NOTICE`, mặc định tắt, không có nút đóng. Nơi nào phục vụ dữ liệu mô phỏng thì bắt buộc bật.

## Vì sao

- Chế độ `public` không đọc được `order_items`, và phải giữ như vậy vì mỗi dòng gắn với người mua. Hàm chỉ để lộ tổng, theo tiền lệ `catalog_product_is_public` (migration `0006`).
- Tính trong SQL thì sắp xếp theo lượt bán và theo điểm mới đúng. Trước đây hai kiểu sắp xếp này lặng lẽ rơi về ngày đăng.
- Kết quả danh mục đã có cache Redis 60 giây, nên chưa cần bảng tổng hợp. Migration thêm index `order_items(product_id)`.

## Phương án đã loại và vì sao

| Phương án                                          | Vì sao loại                                                                  |
| :------------------------------------------------- | :--------------------------------------------------------------------------- |
| Mở RLS cho `public` đọc `order_items`              | Lộ dòng hàng của từng người mua                                              |
| Đọc bằng `runAsAdmin` lồng trong truy vấn danh mục | Giữ thêm một kết nối cho mỗi lượt xem và không sắp xếp được trong SQL        |
| Cột đếm trên `products`, cập nhật khi giao hàng    | Phải trừ lại khi hoàn tiền; dễ lệch và chưa cần ở quy mô này                 |
| Cho đóng dải "Bản demo"                            | Đánh giá mô phỏng vẫn còn trên trang sau khi người xem đã đóng dải thông báo |

## Phạm vi ảnh hưởng

- `getRatingSummary` trả `averageRating: 0` khi chưa có đánh giá (trước đây 5.0). Client đọc cùng `totalReviews`.
- Migration `0055` thêm một index và một hàm, không đổi dữ liệu.
- Nơi host web phải đặt `VITE_DEMO_NOTICE=true` lúc build. `eas.json` đã đặt cho `preview` và `production`.
