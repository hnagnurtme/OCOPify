---
id: DR-0040
title: Bản đồ Nông sản OCOP tương tác (Figma 366:17664) dùng endpoint map-stats kết hợp metadata thổ nhưỡng, phục vụ cả Trang chủ và trang chuyên biệt /map
status: Đã chốt
date: 2026-10-28
lane: storefront
author: Solution Architecture / Implementer
scope: apps/api/src/modules/catalog/**, apps/web/src/features/home/**, apps/web/src/app/router.tsx, packages/api-contract/**
---

## Bối cảnh

Figma frame `366:17664` (**Interactive Agricultural Digital Map Screen**) đặc tả màn hình "Bản Đồ Nông Sản 63 Tỉnh Thành – OCOPify" gồm:

- Header & Breadcrumb (`Trang chủ > Bản đồ OCOP Quốc Gia`)
- Thanh tìm kiếm & bộ lọc phân hạng sao (`Tất cả`, `5 Sao`, `4 Sao`, `3 Sao`)
- Thanh cuộn chọn Vùng sinh thái và Dải chọn nhanh Tỉnh tiêu biểu (`Sơn La`, `Hà Giang`, `Đắk Lắk`...)
- Bố cục Split-Screen tỷ lệ 7:5:
  - Cột trái: Bản đồ SVG Việt Nam tương tác (kèm Quần đảo Hoàng Sa, Trường Sa), 2 chế độ (Hành chính & OCOP / Thổ nhưỡng & Cao độ), bộ công cụ Zoom/Pan/Reset, và các marker điểm nóng OCOP.
  - Cột phải: Thẻ Spotlight thông tin Tỉnh đang chọn, câu chuyện thổ nhưỡng bản địa, 3 ô KPI, lưới 4 sản phẩm đặc sản tiêu biểu (có nút `Thêm` vào giỏ hàng) và CTA khám phá toàn bộ sản phẩm của tỉnh.
  - Chân bản đồ: Dải thống kê số hóa mạng lưới toàn quốc (Tỉnh thành, Sản phẩm, Hợp tác xã).

Backend hiện tại có `GET /api/v1/provinces` nhưng chỉ trả về `{ id, code, name, regionCode }`, thiếu số lượng sản phẩm OCOP, phân bố hạng sao và số lượng HTX. Bảng `provinces` cũng không lưu tọa độ SVG bản đồ hay câu chuyện thổ nhưỡng (DR-0005).

## Quyết định

1. **Backend thêm đúng 1 endpoint public:** `GET /api/v1/provinces/map-stats` trong module `catalog`, thực hiện aggregate từ bảng `provinces`, `products` (`status = 'PUBLISHED'`), `product_certifications` (`is_current = true`, `status = 'VERIFIED'`), và `vendors` (`is_active = true`), trả về `provinces: ProvinceMapStatItem[]` và `summary: MapStatsSummary`.
2. **Không sửa bảng `provinces` trong database:** Tọa độ SVG bản đồ, mô tả tiểu vùng khí hậu, câu chuyện thổ nhưỡng và diện tích vùng nguyên liệu hữu cơ/VietGAP được lưu trong từ điển hằng số `PROVINCE_GEO_METADATA` (chuẩn hóa cho 34 tỉnh theo DR-0005).
3. **Bản đồ SVG Việt Nam:** Tích hợp đầy đủ lãnh thổ Việt Nam bao gồm đất liền, đảo Phú Quốc, Côn Đảo, Quần đảo Hoàng Sa, Quần đảo Trường Sa và nhãn Biển Đông. Hỗ trợ Pan, Zoom, Reset và click chọn tỉnh.
4. **Vị trí hiển thị đôi (Dual placement):**
   - Nhúng component `<OcopInteractiveMapSection />` trực tiếp trên Trang chủ (`HomePage`) để khách mở trang là tương tác được ngay.
   - Tạo trang chuyên biệt `/map` (`OcopMapPage`) có Breadcrumb và Footer đầy đủ chuẩn 100% frame Figma `366:17664`.
   - Cập nhật link `"Bản đồ 34 tỉnh thành →"` trong menu Header trỏ về `/map`.
5. **Thẻ sản phẩm cột phải:** Tái sử dụng `GET /api/v1/products?provinceCode={code}&limit=4&sortBy=ocopRating` để lấy 4 sản phẩm thật, nút `[🛒 Thêm]` gọi hook `useAddToCart()` thêm vào giỏ hàng thật.

## Bảng Lệch Figma (Design Divergence)

| Figma 366:17664                                                | Triển khai thực tế                                                                                   | Lý do                                                                                              |
| :------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| Nhãn ghi `"63 Tỉnh Thành"`                                     | Hiển thị động theo DB: 34 tỉnh thành                                                                 | DR-0005 và Nghị quyết 202/2025/QH15 đã chuẩn hóa danh mục hành chính về 34 tỉnh thành còn tồn tại. |
| Danh sách 7 vùng theo phân chia cũ                             | 6 vùng sinh thái chuẩn trong DB (`DBSH`, `TDMNPB`, `BTB_DHMT`, `TAY_NGUYEN`, `DONG_NAM_BO`, `DBSCL`) | Đồng bộ với bảng `regions` trong DB và hệ thống bộ lọc catalog.                                    |
| 4 sản phẩm tĩnh của Sơn La (Cà phê Mường Ảng, Mận Mộc Châu...) | Tự động tải sản phẩm thật từ DB của tỉnh đang được chọn                                              | Đảm bảo sản phẩm bấm vào mở được trang chi tiết thật và thêm được vào giỏ hàng thật.               |
