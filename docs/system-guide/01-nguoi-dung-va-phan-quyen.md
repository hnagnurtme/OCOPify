---
title: Người dùng và Phân quyền Hệ thống
description: Mô tả các nhóm tác nhân, vai trò trong hệ thống OCOPify, ma trận quyền và cơ chế bảo vệ 3 lớp
status: stable
updated: 2026-12-21
owner: Platform Team
---

# 01 — Người dùng và Phân quyền Hệ thống

OCOPify phân tách người dùng theo **vai trò hệ thống (`users.role`)** kết hợp **tư cách thành viên gian hàng (`vendor_memberships`)** để hỗ trợ cả người mua cá nhân lẫn tổ chức Hợp tác xã nhiều nhân sự vận hành.

---

## 1. Năm nhóm tác nhân (Actors)

| Nhóm tác nhân           | Mã vai trò (`role`) | Bề mặt sử dụng         | Trách nhiệm & Hành vi chính                                                                                                                                                                                                                                         |
| :---------------------- | :------------------ | :--------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Khách vãng lai**      | _(Chưa đăng nhập)_  | Web, Mobile            | Xem trang chủ, duyệt bản đồ số OCOP, tìm kiếm & lọc sản phẩm, xem gian hàng HTX, truy xuất nguồn gốc chứng nhận OCOP, hỏi AI tư vấn cơ bản                                                                                                                          |
| **Khách hàng**          | `CUSTOMER`          | Web, Mobile            | Toàn bộ quyền của Guest + quản lý giỏ hàng đa HTX, đặt hàng (Online/COD), theo dõi vận đơn, xác nhận nhận hàng / mở khiếu nại Escrow 72h, đánh giá có ảnh, chat với HTX, quản lý sổ địa chỉ & voucher, nộp hồ sơ đăng ký mở gian hàng                               |
| **Nhân viên HTX**       | `VENDOR_STAFF`      | Web, Mobile `(vendor)` | Hỗ trợ vận hành trong phạm vi gian hàng được mời (`vendor_memberships.role = STAFF`): cập nhật tồn kho, soạn sản phẩm nháp, xác nhận & đóng gói đơn hàng, trả lời tin nhắn & đánh giá khách hàng                                                                    |
| **Chủ gian hàng (HTX)** | `VENDOR_ADMIN`      | Web, Mobile `(vendor)` | Toàn quyền trên gian hàng (`vendor_memberships.role = OWNER`): thiết lập hồ sơ cửa hàng & pháp lý, nộp chứng nhận cơ sở (ATTP/VietGAP/HACCP/ISO), quản lý sản phẩm & khuyến mãi, cấu hình tài khoản ngân hàng Payout, theo dõi đối soát doanh thu & Vendor Insights |
| **Quản trị sàn**        | `PLATFORM_ADMIN`    | Web Admin Portal       | Thẩm định hồ sơ đăng ký mở gian hàng (Compliance Review), kiểm duyệt sản phẩm & chứng nhận OCOP, phân xử tranh chấp & hoàn tiền, phê duyệt đối soát Payout, quản lý người dùng/gian hàng/banner/voucher sàn, xem Enterprise Analytics Dashboard                     |

> **Lưu ý về loại hình chủ thể OCOP (`entity_type`):** Một gian hàng (`Vendor`) thuộc một trong 4 loại hình pháp nhân: `COOPERATIVE` (Hợp tác xã), `SME` (Doanh nghiệp vừa & nhỏ), `COOPERATIVE_GROUP` (Tổ hợp tác), hoặc `HOUSEHOLD_BUSINESS` (Hộ kinh doanh cá thể).

---

## 2. Mô hình quan hệ Người dùng — Gian hàng — Dữ liệu

```mermaid
erDiagram
    USERS ||--o{ VENDOR_MEMBERSHIPS : "has memberships"
    VENDORS ||--o{ VENDOR_MEMBERSHIPS : "employs staff"
    USERS ||--o{ VENDOR_APPLICATIONS : "submits onboarding"
    VENDORS ||--o{ PRODUCTS : "owns catalog"
    VENDORS ||--o{ VENDOR_CERTIFICATIONS : "holds site certs"
    PRODUCTS ||--o{ PRODUCT_CERTIFICATIONS : "holds OCOP stars"
    USERS ||--o{ ORDERS : "places parent order"
    ORDERS ||--|{ SUB_ORDERS : "splits by vendor"
    VENDORS ||--o{ SUB_ORDERS : "fulfills sub-order"

    USERS {
        uuid id PK
        text email
        text role "CUSTOMER | VENDOR_STAFF | VENDOR_ADMIN | PLATFORM_ADMIN"
        uuid vendor_id FK
    }
    VENDOR_MEMBERSHIPS {
        uuid user_id FK
        uuid vendor_id FK
        text role "OWNER | STAFF"
        text status "ACTIVE | INACTIVE"
    }
    VENDORS {
        uuid id PK
        text slug
        text entity_type
        text operational_status "ONBOARDING | READY_FOR_SALE | OFFLINE"
    }
```

---

## 3. Ma trận phân quyền theo nhóm tính năng

| Phân hệ / Hành động                                                | Guest | `CUSTOMER` |   `VENDOR_STAFF`    |   `VENDOR_ADMIN`    | `PLATFORM_ADMIN` |
| :----------------------------------------------------------------- | :---: | :--------: | :-----------------: | :-----------------: | :--------------: |
| Xem sản phẩm đã phát hành (`PUBLISHED`), bản đồ OCOP, gian hàng    |  ✅   |     ✅     |         ✅          |         ✅          |        ✅        |
| Giỏ hàng, đặt hàng, thanh toán, theo dõi đơn cá nhân               |  ❌   |     ✅     |         ✅          |         ✅          |        ✅        |
| Đánh giá sản phẩm đã mua, mở khiếu nại đơn hàng của mình           |  ❌   |     ✅     |         ✅          |         ✅          |        ❌        |
| Nộp hồ sơ đăng ký mở gian hàng OCOP                                |  ❌   |     ✅     |         ❌          |         ❌          |        ❌        |
| Tạo/sửa sản phẩm nháp (`DRAFT`) & gửi duyệt (`PENDING_REVIEW`)     |  ❌   |     ❌     | ✅ (gian hàng mình) | ✅ (gian hàng mình) |        ❌        |
| Xử lý đơn hàng, đóng gói, chat chăm sóc khách hàng                 |  ❌   |     ❌     | ✅ (gian hàng mình) | ✅ (gian hàng mình) |        ❌        |
| Quản lý chứng nhận cơ sở, voucher HTX, tài khoản Payout            |  ❌   |     ❌     |         ❌          | ✅ (gian hàng mình) |        ❌        |
| Duyệt hồ sơ HTX, xuất bản/ẩn sản phẩm (`PUBLISHED`/`ARCHIVED`)     |  ❌   |     ❌     |         ❌          |         ❌          |        ✅        |
| Phân xử tranh chấp Escrow, duyệt chi trả Payout, quản trị hệ thống |  ❌   |     ❌     |         ❌          |         ❌          |        ✅        |

---

## 4. Kiến trúc bảo vệ & Cô lập dữ liệu 3 lớp

Mọi yêu cầu truy cập dữ liệu nghiệp vụ đều phải đi qua 3 tầng kiểm soát độc lập để tránh rò rỉ dữ liệu chéo giữa các Hợp tác xã (Multi-tenant Isolation):

```mermaid
flowchart TD
    REQ["HTTP Request từ Web / Mobile"] --> L1["Lớp 1: Authentication & CSRF (JwtAuthGuard + CsrfMiddleware)"]
    L1 -->|"Public endpoint (@Public)"| PUB["Context: accessMode = public (Chỉ đọc dữ liệu đã xuất bản)"]
    L1 -->|"Có JWT hợp lệ"| L2["Lớp 2: Authorization (CASL ABAC kiểm tra quyền trên Subject cụ thể)"]
    L2 -->|"Từ chối quyền"| DENY["403 Forbidden (RFC 9457 Problem Details)"]
    L2 -->|"Cho phép"| L3["Lớp 3: TransactionManager + PostgreSQL RLS (FORCE ROW LEVEL SECURITY)"]

    PUB --> L3
    L3 -->|"set_config('app.access_mode', ...)"| MODE{"Chế độ phiên DB"}
    MODE -->|"public"| R1["Chỉ đọc bảng công khai, chặn mọi INSERT/UPDATE/DELETE"]
    MODE -->|"vendor + app.vendor_id"| R2["Chỉ đọc/ghi bản ghi khớp vendor_id của HTX"]
    MODE -->|"admin"| R3["Toàn quyền quản trị hệ thống & kiểm duyệt"]
```

- **Fail-closed mặc định:** Nếu truy vấn chạy ngoài `TransactionManager`, biến phiên `app.access_mode` không được thiết lập và PostgreSQL trả về 0 dòng thay vì làm lộ dữ liệu.
- **Tài liệu riêng tư (`PRIVATE` bucket):** Bản chụp ĐKKD, CCCD và Quyết định OCOP được lưu trong bucket riêng tư trên R2 và chỉ cấp URL ký tạm thời (hết hạn sau 10 phút) cho đúng chủ sở hữu hoặc Admin thẩm định.
