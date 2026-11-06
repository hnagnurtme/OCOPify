---
title: Tài khoản seed cho môi trường local
description: Danh sách tài khoản đăng nhập được sau `just db-migrate` và `just db-seed`, kèm cách dựng lại
status: stable
updated: 2026-11-06
owner: Solution Architecture
---

# Tài khoản seed cho môi trường local

> **Đây là dữ liệu local, không phải dữ liệu thật.** Mọi tài khoản dưới đây dùng chung một mật khẩu
> yếu. Không dùng bộ này ở staging hay
> production, và không chép mật khẩu này sang bất kỳ môi trường nào có người dùng thật.

Mật khẩu của **tất cả** tài khoản: `Password123!`

## 1. Dựng lại từ đầu

```bash
just up            # postgres, redis, mailpit, minio
just db-migrate    # schema + dữ liệu tham chiếu (migration 0049)
just db-seed       # chỉ admin@example.com
```

Dữ liệu tham chiếu (6 vùng, 34 tỉnh, 3.321 phường/xã, 40 ngân hàng, 6 danh mục gốc) nằm trong
migration `0049_reference_data`, không còn trong seed ([DR-0056](ai/decisions/0056-du-lieu-tham-chieu-vao-migration.md)).
Không còn gian hàng, sản phẩm hay tài khoản chủ gian hàng mẫu: tạo bằng luồng đăng ký HTX.

Muốn làm sạch, xoá volume Postgres (`docker compose down -v postgres`) rồi chạy lại ba lệnh trên.

## 2. Tài khoản admin

`db-seed` chỉ tạo một tài khoản: `admin@example.com` (`PLATFORM_ADMIN`). Các bàn nhân sự sàn
(`platform_desk`) và khách hàng tạo qua admin UI hoặc đăng ký.
