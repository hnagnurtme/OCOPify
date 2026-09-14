---
title: Bảng Thuật ngữ
description: Từ vựng thống nhất cho tên bảng, tên API, tên biến và giao tiếp trong team
status: stable
updated: 2026-09-14
owner: Platform Team
---

# Bảng Thuật ngữ

> **Vì sao cần file này:** một khái niệm gọi bằng ba cái tên khác nhau sẽ sinh ra ba cái tên bảng, ba tên endpoint và ba tên biến. Chốt từ vựng sớm rẻ hơn đổi tên 40 bảng về sau.
>
> Quy tắc: **cột "Dùng" là từ duy nhất được phép xuất hiện** trong tên bảng, tên API, tên biến, tên type và tên branch. Các từ ở cột "Không dùng" chỉ được xuất hiện trong văn nói.

## 1. Chủ thể

| Dùng            | Không dùng                              | Nghĩa                                                                     |
| :-------------- | :-------------------------------------- | :------------------------------------------------------------------------ |
| `Vendor`        | Seller, Merchant, Shop, Store, Supplier | Nhà bán hàng có gian hàng trên nền tảng                                   |
| `Customer`      | Buyer, Client, Shopper                  | Người mua hàng                                                            |
| `PlatformAdmin` | SuperAdmin, Root, Owner                 | Quản trị viên nền tảng                                                    |
| `VendorAdmin`   | ShopOwner, Manager                      | Chủ tài khoản của một Vendor                                              |
| `VendorStaff`   | Employee, Member                        | Nhân viên do VendorAdmin tạo                                              |
| `User`          | Account, Profile                        | Bản ghi danh tính gốc; mọi vai trò trên đều là `User` có `role` khác nhau |

## 2. Danh mục hàng hóa

| Dùng        | Không dùng              | Nghĩa                                                                  |
| :---------- | :---------------------- | :--------------------------------------------------------------------- |
| `Product`   | Item, Goods, Article    | Mặt hàng ở cấp khái niệm, thuộc về đúng 1 Vendor                       |
| `Variant`   | Option, Model, Version  | Biến thể cụ thể của Product (size, màu) — **đơn vị có giá và tồn kho** |
| `Sku`       | Code, PartNumber        | Mã định danh do Vendor đặt cho một `Variant`                           |
| `Category`  | Type, Group, Collection | Phân loại phân cấp, dùng chung toàn nền tảng                           |
| `Attribute` | Property, Field, Spec   | Thuộc tính mô tả (chất liệu, xuất xứ)                                  |

> **Chốt quan trọng:** giá và tồn kho gắn vào `Variant`, **không** gắn vào `Product`. Product không có variant vẫn có đúng 1 `Variant` mặc định. Làm ngược lại sẽ phải migrate rất đau khi có mặt hàng nhiều size.

## 3. Trạng thái & Ngữ cảnh truy cập

| Dùng          | Nghĩa                                                                         |
| :------------ | :---------------------------------------------------------------------------- |
| `access_mode` | Biến session Postgres điều khiển RLS. Ba giá trị: `vendor`, `public`, `admin` |
| `isPublished` | Vendor đã đăng bán — điều kiện để Storefront nhìn thấy                        |
| `isActive`    | Bản ghi còn hiệu lực (đối lập với bị đình chỉ/vô hiệu hóa)                    |
| `deletedAt`   | Soft delete. **Không** dùng cột `isDeleted`                                   |

## 4. Hạ tầng

| Dùng             | Nghĩa                                                       |
| :--------------- | :---------------------------------------------------------- |
| `apps/api`       | NestJS backend, VPS 1                                       |
| `apps/ai-worker` | FastAPI microservice, VPS 2                                 |
| `apps/web`       | React SPA — Vendor Portal, Platform Admin và Storefront     |
| `apps/mobile`    | Expo app                                                    |
| `integrations`   | Tầng outbound adapter gọi hệ thống bên ngoài                |
| `modules`        | Tầng lát cắt nghiệp vụ                                      |
| M2M              | Machine-to-machine, giao tiếp `apps/api` ↔ `apps/ai-worker` |

## 5. Quy ước đặt tên theo ngữ cảnh

Cùng một khái niệm được viết khác nhau tùy nơi, nhưng **luôn suy ra được từ nhau**:

| Ngữ cảnh        | Quy ước                       | Ví dụ                                |
| :-------------- | :---------------------------- | :----------------------------------- |
| Tên bảng DB     | `snake_case`, **số nhiều**    | `vendor_payout_accounts`             |
| Tên cột DB      | `snake_case`, số ít           | `vendor_id`, `is_published`          |
| Type / Class TS | `PascalCase`, số ít           | `VendorPayoutAccount`                |
| Biến / hàm TS   | `camelCase`                   | `vendorPayoutAccount`, `isPublished` |
| Đường dẫn API   | `kebab-case`, **số nhiều**    | `/api/v1/vendor-payout-accounts`     |
| Tên file TS     | `kebab-case` + hậu tố vai trò | `vendor-payout-account.service.ts`   |
| Biến môi trường | `SCREAMING_SNAKE_CASE`        | `INTERNAL_HMAC_SECRET`               |

Chi tiết ràng buộc naming: [rules/00-nguyen-tac-chung.md](rules/00-nguyen-tac-chung.md) và [rules/03-database-drizzle.md](rules/03-database-drizzle.md).
