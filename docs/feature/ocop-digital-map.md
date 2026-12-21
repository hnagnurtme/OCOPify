---
title: Bản đồ số OCOP Tương tác (34 Tỉnh/Thành & 6 Vùng Sinh thái)
description: Thiết kế dữ liệu địa giới hành chính mới và giao diện bản đồ số OCOP trên Web và Mobile
status: stable
updated: 2026-12-21
owner: Platform Team
---

# Bản đồ số OCOP Tương tác

Tài liệu mô tả kiến trúc dữ liệu và luồng hiển thị của tính năng **Bản đồ số đặc sản OCOP** (`apps/web/src/features/home/` và `apps/mobile/src/app/map.tsx`).

---

## 1. Dữ liệu địa giới hành chính chuẩn (`0049_reference_data.sql`)

Toàn bộ danh mục địa lý trên OCOPify được chuẩn hóa theo **Nghị quyết 202/2025/QH15** và nạp sẵn thông qua migration `apps/api/drizzle/0049_reference_data.sql`:

- **6 Vùng sinh thái:**
  1. Đồng bằng sông Hồng (`DBSH`)
  2. Trung du & Miền núi phía Bắc (`TDMNPB`)
  3. Bắc Trung Bộ & Duyên hải miền Trung (`BTB_DHMT`)
  4. Tây Nguyên (`TAY_NGUYEN`)
  5. Đông Nam Bộ (`DONG_NAM_BO`)
  6. Đồng bằng sông Cửu Long (`DBSCL`)
- **34 Tỉnh / Thành phố trực thuộc Trung ương** cùng danh mục phường/xã cấp 2 (`wards`, không dùng cấp quận/huyện theo DR-0002).

---

## 2. Luồng tải dữ liệu & Tương tác Bản đồ

```mermaid
flowchart LR
    PAGE["Trang Bản đồ OCOP (/map trên Web · map.tsx trên Mobile)"] --> HOOK["TanStack Query: useProvinceMapStats (staleTime: 15 phút)"]
    HOOK --> API["GET /api/v1/provinces/map-stats"]
    API --> CACHE["Redis Cache (theo thế hệ khóa ADR-0007)"]
    CACHE -->|"Cache miss"| DB[("PostgreSQL: provinces + regions + products (PUBLISHED)")]
    DB --> API
    API --> VIEW{"Chế độ hiển thị trên Web"}

    VIEW -->|"Chế độ Địa lý"| SVG["VietnamOcopSvgMap (bản đồ SVG Việt Nam)"]
    VIEW -->|"Chế độ Ô lưới"| TILE["VietnamOcopTileMap (bản đồ ô vuông trực quan)"]

    SVG -->|"Chọn 1 tỉnh / vùng"| FILTER["Điều hướng / lọc Catalog theo provinceCode hoặc regionCode"]
    TILE -->|"Chọn 1 tỉnh / vùng"| FILTER
```

---

## 3. Thành phần giao diện & API chính

| Lớp                | Thành phần / Đường dẫn                                                                                           | Vai trò                                                                                                       |
| :----------------- | :--------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| **API Endpoints**  | `GET /api/v1/regions`, `GET /api/v1/provinces`, `GET /api/v1/provinces/map-stats`                                | Cung cấp danh mục vùng, 34 tỉnh và số liệu thống kê sản phẩm/HTX theo từng địa phương                         |
| **Web Hook**       | `apps/web/src/features/home/api/use-map-stats.ts`                                                                | Gọi `HOME_ENDPOINTS.PROVINCES_MAP_STATS` với `staleTime` 15 phút để tối ưu tải lặp lại                        |
| **Web Components** | `ocop-map-page.tsx`, `ocop-interactive-map-section.tsx`, `vietnam-ocop-svg-map.tsx`, `vietnam-ocop-tile-map.tsx` | Hỗ trợ chuyển đổi giữa bản đồ địa lý SVG và bản đồ ô lưới (Tile Map), hiển thị mật độ sản phẩm OCOP theo tỉnh |
| **Mobile Screen**  | `apps/mobile/src/app/map.tsx`                                                                                    | Màn hình khám phá đặc sản theo tỉnh/vùng trên Expo React Native                                               |

---

## 4. Điểm lưu ý vận hành

- Số liệu thống kê chỉ tính trên sản phẩm ở trạng thái `PUBLISHED` và gian hàng đang hoạt động (`isActive = true`) thông qua chế độ `public` của Postgres RLS.
- Khi sản phẩm mới được Admin xuất bản hoặc tạm ẩn, bộ đệm catalog tự động làm mới theo cơ chế thế hệ khóa ([ADR-0007](../adr/0007-cache-catalog-theo-the-he-khoa.md)).
