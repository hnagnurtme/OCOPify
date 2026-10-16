---
title: Tài khoản seed cho môi trường local
description: Danh sách tài khoản đăng nhập được sau `just db-seed-master` và `just db-seed`, kèm cách dựng lại
status: stable
updated: 2026-10-17
owner: Solution Architecture
---

# Tài khoản seed cho môi trường local

> **Đây là dữ liệu local, không phải dữ liệu thật.** Mọi tài khoản dưới đây dùng chung một mật khẩu
> yếu và một tên miền không tồn tại (`@vendor.ocopify.test`). Không dùng bộ này ở staging hay
> production, và không chép mật khẩu này sang bất kỳ môi trường nào có người dùng thật.

Mật khẩu của **tất cả** tài khoản: `Password123!`

## 1. Dựng lại từ đầu

```bash
just up            # postgres, redis, mailpit, minio
just db-migrate    # tới migration mới nhất
just db-seed-master   # 34 tỉnh, 3.321 phường/xã, 40 ngân hàng, danh mục, HTX, sản phẩm, tài khoản HTX
just db-seed          # 5 tài khoản demo cố định
```

Thứ tự quan trọng: `db-seed-master` tạo gian hàng **và** tài khoản chủ gian hàng của chúng;
`db-seed` chỉ thêm năm tài khoản demo cố định.

Muốn làm sạch trước khi seed lại, `TRUNCATE` toàn bộ bảng dữ liệu (giữ nguyên schema và
`__drizzle_migrations`), rồi chạy lại hai lệnh seed. Đừng `DROP DATABASE`: các vai
`boilerplate_app` / `boilerplate_owner` và quyền của chúng được migration runner dựng lại, nhưng
việc đó dài hơn một câu `TRUNCATE` nhiều.

## 2. Quản trị sàn và tài khoản demo

| Email                  | Vai trò          | Dùng để                                                           |
| :--------------------- | :--------------- | :---------------------------------------------------------------- |
| `admin@example.com`    | `PLATFORM_ADMIN` | `/admin/vendor-applications`, `/admin/products`, `/admin/vendors` |
| `vendor-a@example.com` | `VENDOR_ADMIN`   | Gian hàng demo A — OWNER                                          |
| `staff-a@example.com`  | `VENDOR_STAFF`   | Gian hàng demo A — STAFF, để kiểm quyền hẹp hơn OWNER             |
| `vendor-b@example.com` | `VENDOR_ADMIN`   | Gian hàng demo B — dùng để kiểm cách ly giữa hai gian hàng        |
| `customer@example.com` | `CUSTOMER`       | Storefront, giỏ hàng, hồ sơ đăng ký HTX                           |

## 3. Chủ gian hàng từ bộ dữ liệu crawl

Mỗi gian hàng trong `apps/api/data/ocop_master_dataset.json` có đúng một tài khoản `VENDOR_ADMIN`
kèm một dòng `vendor_memberships` trạng thái `ACTIVE`, vai `OWNER`. Email sinh theo slug của gian
hàng, nên danh sách này dựng lại được từ dataset mà không cần truy vấn.

| Gian hàng  | Email đăng nhập                    | Tỉnh/Thành | Trạng thái       | Số sản phẩm |
| :--------- | :--------------------------------- | :--------- | :--------------- | ----------: |
| Dr. Trung  | `dr-trung-1@vendor.ocopify.test`   | Đà Nẵng    | `READY_FOR_SALE` |          43 |
| TOP COCO   | `top-coco-2@vendor.ocopify.test`   | Cà Mau     | `READY_FOR_SALE` |           1 |
| Bà Liễu    | `ba-lieu-3@vendor.ocopify.test`    | Hà Giang   | `READY_FOR_SALE` |           4 |
| Bh Nong    | `bh-nong-4@vendor.ocopify.test`    | Đà Nẵng    | `READY_FOR_SALE` |           2 |
| OCOP Việt  | `ocop-viet-5@vendor.ocopify.test`  | Đồng Tháp  | `READY_FOR_SALE` |           8 |
| Phúc Hậu   | `phuc-hau-6@vendor.ocopify.test`   | Thanh Hóa  | `READY_FOR_SALE` |           2 |
| Sokfarm    | `sokfarm-7@vendor.ocopify.test`    | Trà Vinh   | `READY_FOR_SALE` |           5 |
| Bưởi Ngoon | `buoi-ngoon-8@vendor.ocopify.test` | An Giang   | `READY_FOR_SALE` |           2 |
| Mẹ Mít     | `me-mit-9@vendor.ocopify.test`     | Đồng Tháp  | `READY_FOR_SALE` |           2 |
| Chất Việt  | `chat-viet-10@vendor.ocopify.test` | Đà Nẵng    | `READY_FOR_SALE` |           8 |

Quy tắc sinh email: `<slug-gian-hàng>-<id trong dataset>@vendor.ocopify.test`, trong đó slug là
`slugify(store_name)` của `seed-master-data.ts`. Thêm gian hàng vào dataset là có thêm một tài
khoản, không phải sửa file này bằng tay — chỉ cần chạy lại bảng ở §5.

## 4. Vì sao mỗi gian hàng cần một dòng membership, không chỉ một dòng `users`

`users.role = 'VENDOR_ADMIN'` **không** mở quyền gian hàng. `AuthorizationContextService.resolveUserContext`
đọc `vendor_memberships` với `status = 'ACTIVE'`, và `defineAbilityFor` không mở gì nếu thiếu
`activeVendorId`. Một tài khoản seed thiếu membership sẽ đăng nhập được rồi thấy mọi màn gian hàng
đóng, và API trả:

```
403 "Phiên làm việc chưa gắn với gian hàng nào, không thể quản lý sản phẩm của gian hàng"
```

Vì vậy `seed-master-data.ts` ghi cả hai, trong cùng vòng lặp tạo gian hàng.

Kiểm nhanh một tài khoản bất kỳ:

```bash
curl -s -X POST http://localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"sokfarm-7@vendor.ocopify.test","password":"Password123!"}' | jq '.data.context'
```

Kết quả đúng có `activeVendorId` và `activeVendorRole: "OWNER"`.

## 5. Dựng lại bảng §3 sau khi seed

```bash
docker exec boilerplate-postgres psql -U postgres -d boilerplate_dev -tAc "
SELECT v.name || ' | ' || u.email || ' | ' || coalesce(v.address_province,'')
       || ' | ' || v.operational_status
       || ' | ' || (SELECT count(*) FROM products p WHERE p.vendor_id = v.id)
FROM users u JOIN vendors v ON v.id = u.vendor_id
WHERE u.role = 'VENDOR_ADMIN' AND u.email LIKE '%@vendor.ocopify.test'
ORDER BY v.name;"
```

Dùng vai `postgres` chứ không `boilerplate_owner`: bảng `users` bật `FORCE ROW LEVEL SECURITY` và
policy của nó không có lối thoát cho chủ sở hữu, nên đếm bằng `boilerplate_owner` mà không đặt
`app.access_mode` sẽ trả về **0 dòng** — con số đó không có nghĩa là bảng rỗng
(`docs/ai/LANES.md` §4c).
