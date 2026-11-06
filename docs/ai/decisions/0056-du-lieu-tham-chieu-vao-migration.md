---
id: DR-0056
title: Dữ liệu tham chiếu nạp bằng migration `0049`, bỏ `db:seed-master`
status: Đã chốt
date: 2026-11-06
lane: contract
author: Solution Architecture / Sonnet 5.5
scope: apps/api/drizzle/0049_reference_data.sql, apps/api/src/core/database/seed-master-data.ts (xoá), justfile, turbo.json, package.json
---

## Bối cảnh

`db:seed-master` trộn hai thứ: dữ liệu tham chiếu thật (vùng, tỉnh, phường/xã, ngân hàng, danh mục gốc) và dữ liệu demo từ bộ crawl (HTX, sản phẩm, banner, flash sale, voucher...). App và wizard onboarding không chạy được nếu thiếu phần đầu, nhưng prod và CI chỉ chạy `db:migrate`. [DR-0003](0003-danh-muc-ngan-hang-nhan-tien.md) và [DR-0005](0005-nguon-du-lieu-hanh-chinh.md) đã chọn seed; tiền lệ ngược lại là migration `0048` chèn danh mục `chua-phan-loai`.

## Quyết định

Migration `0049_reference_data` nạp 6 vùng, 34 tỉnh, 3.321 phường/xã, 40 ngân hàng và 6 danh mục gốc, mỗi bảng bằng `INSERT ... ON CONFLICT DO UPDATE` theo khoá tự nhiên, chạy trong `app.access_mode = 'admin'` (RLS `FORCE`). Tỉnh không còn trong danh sách bị đặt `is_active = false`, không xoá. `seed-master-data.ts` và script `db:seed-master` bị xoá cùng toàn bộ dữ liệu demo của nó.

## Vì sao

Dữ liệu tham chiếu là một phần của schema chạy được. Migration có version, review được, chạy ở mọi môi trường. Đổi hành chính sau này là một migration mới.

## Phương án đã loại và vì sao

| Phương án              | Vì sao loại                                   |
| :--------------------- | :-------------------------------------------- |
| Giữ seed, chỉ cắt demo | Prod/CI không chạy seed nên thiếu dữ liệu nền |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/drizzle/0049_reference_data.sql`, `drizzle/meta/_journal.json`, `justfile`, `turbo.json`, `package.json`, `apps/api/package.json`, `docs/seed-accounts.md`.
- `apps/api/data/administrative-units.json` chỉ còn là nguồn để sinh `0049`; `OCOP_MASTER_DATASET` và `OCOP_ADMIN_UNITS` không còn được đọc.
- Có đổi hợp đồng API / schema không: **không**.

## Docs đã cập nhật kèm

- [x] `docs/seed-accounts.md`
- [x] DR-0003, DR-0005 đánh dấu phần nạp dữ liệu bị thay
