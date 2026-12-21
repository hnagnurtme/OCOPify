---
title: Tài liệu Tổng quan Hệ thống OCOPify
description: Bản đồ người dùng, danh mục chức năng và các luồng nghiệp vụ cốt lõi bằng Markdown và Mermaid
status: stable
updated: 2026-12-21
owner: Platform Team
---

# Hướng dẫn Tổng quan Hệ thống OCOPify

Bộ tài liệu này cung cấp cái nhìn trực quan, ngắn gọn và bám sát mã nguồn thực tế trên nhánh `main` về **nhóm người dùng**, **hệ thống chức năng** và **các luồng nghiệp vụ đầu-cuối (End-to-End Flows)** của nền tảng thương mại điện tử đặc sản **OCOPify**.

---

## 1. Bức tranh tổng thể nền tảng

OCOPify là nền tảng thương mại điện tử B2C kết nối trực tiếp các **Hợp tác xã / Chủ thể OCOP** (3–5 sao) với **Người tiêu dùng**, kết hợp cơ chế ký quỹ **Escrow 72 giờ**, **Bản đồ số OCOP 34 tỉnh/thành** và **Trợ lý AI đa vai trò**.

```mermaid
flowchart LR
    subgraph Users["Nhóm người dùng"]
        G["Khách vãng lai (Guest)"]
        C["Khách hàng (CUSTOMER)"]
        V["Hợp tác xã (VENDOR_ADMIN / VENDOR_STAFF)"]
        A["Quản trị sàn (PLATFORM_ADMIN)"]
    end

    subgraph Clients["Ứng dụng đầu cuối"]
        W["Web SPA (React 19 + Vite)"]
        M["Mobile App (Expo React Native)"]
    end

    subgraph Backend["Dịch vụ lõi"]
        API["NestJS Modular Monolith (/api/v1)"]
        AI["AI Worker (FastAPI + LLM)"]
    end

    subgraph Data["Lưu trữ & Tích hợp"]
        PG[("PostgreSQL 16 + RLS")]
        RD[("Redis 7 Cache & Throttle")]
        R2[("Cloudflare R2 (Public & Private)")]
        PAY["Cổng thanh toán (PayOS / VNPay / ZaloPay / COD)"]
    end

    G --> W
    G --> M
    C --> W
    C --> M
    V --> W
    V --> M
    A --> W

    W --> API
    M --> API
    API --> PG
    API --> RD
    API --> R2
    API --> PAY
    API <-->|"HMAC M2M"| AI
```

---

## 2. Mục lục bộ tài liệu

| #   | Tài liệu                                                  | Nội dung chính                                                                  |
| :-- | :-------------------------------------------------------- | :------------------------------------------------------------------------------ |
| 01  | [Người dùng & Phân quyền](01-nguoi-dung-va-phan-quyen.md) | 5 nhóm tác nhân, ma trận quyền tính năng, mô hình quan hệ & bảo vệ 3 lớp RLS    |
| 02  | [Danh mục Chức năng Hệ thống](02-chuc-nang-he-thong.md)   | Bản đồ 6 nhóm chức năng thực tế trên Web, Mobile, API (25 modules) và AI Worker |
| 03  | [Các Luồng Nghiệp vụ Chính](03-luong-nghiep-vu.md)        | 5 sơ đồ Mermaid đầu-cuối: Auth, Onboarding HTX, Đặt hàng, Escrow/Khiếu nại, AI  |

---

## 3. Liên kết nhanh tới tài liệu chuyên sâu

- Kiến trúc kỹ thuật & RLS: [`../02-backend-core-va-drizzle-rls.md`](../02-backend-core-va-drizzle-rls.md)
- Xác thực & CASL ABAC: [`../03-auth-flow-va-casl-abac.md`](../03-auth-flow-va-casl-abac.md)
- Kiến trúc Production: [`../08-kien-truc-he-thong-production.md`](../08-kien-truc-he-thong-production.md)
- Đặc tả chi tiết vòng đời đơn hàng: [`../feature/order-lifecycle.md`](../feature/order-lifecycle.md)
- Quy ước thuật ngữ dự án: [`../glossary.md`](../glossary.md)
