---
title: Các Luồng Nghiệp vụ Chính (User & System Flows)
description: Mô tả trực quan bằng sơ đồ Mermaid cho 5 luồng nghiệp vụ trọng yếu của nền tảng OCOPify
status: stable
updated: 2026-12-21
owner: Platform Team
---

# 03 — Các Luồng Nghiệp vụ Chính

Tài liệu này mô tả 5 luồng nghiệp vụ đầu-cuối (End-to-End Flows) quan trọng nhất đang vận hành trong mã nguồn OCOPify.

---

## 1. Luồng Xác thực & Quản lý Phiên (Email OTP / Google OAuth2)

Hệ thống hỗ trợ đăng ký truyền thống xác thực OTP qua email (Mailpit ở local / SMTP ở production) và đăng nhập nhanh bằng **Google OAuth2**. Access Token chỉ lưu trên RAM (Zustand), còn Refresh Token nằm trong `HttpOnly Cookie` có xoay vòng (rotation) và phát hiện tái sử dụng.

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant Client as Web / Mobile
    participant API as NestJS AuthModule
    participant Mail as MailService / Google OAuth2
    participant DB as Postgres & Redis

    alt Đăng ký bằng Email
        User->>Client: Nhập email, họ tên, mật khẩu
        Client->>API: POST /api/v1/auth/register
        API->>DB: Tạo user (isEmailVerified=false) + lưu OTP vào Redis
        API->>Mail: Gửi mã OTP 6 số
        User->>Client: Nhập mã OTP
        Client->>API: POST /api/v1/auth/verify-email
        API->>DB: Xác thực OTP -> kích hoạt tài khoản
    else Đăng nhập bằng Google OAuth2
        User->>Client: Bấm "Đăng nhập với Google"
        Client->>Mail: Xác thực tài khoản Google
        Mail-->>Client: Trả mã xác thực / ID token
        Client->>API: Gửi callback OAuth2
        API->>DB: Tìm hoặc liên kết tài khoản hybrid
    end

    API->>DB: Tạo session + hash Refresh Token
    API-->>Client: Access Token (JSON) + Refresh Token (HttpOnly Cookie) + CSRF Cookie
    Client->>Client: Lưu Access Token trong RAM (không lưu localStorage)

    Note over Client,API: Khi Access Token hết hạn (15 phút)
    Client->>API: POST /api/v1/auth/refresh (kèm Cookie + CSRF header)
    API->>DB: Xoay vòng Refresh Token cũ -> mới
    API-->>Client: Cấp cặp token mới
```

---

## 2. Luồng Đăng ký & Thẩm định Gian hàng HTX (Vendor Onboarding)

Mọi tài liệu pháp lý nhạy cảm (ĐKKD, CCCD, Quyết định OCOP) được upload trực tiếp từ trình duyệt lên **Cloudflare R2 Private Bucket** qua Presigned URL, không đi qua body của API.

```mermaid
flowchart TD
    START(["Khách hàng (CUSTOMER) chọn Mở gian hàng"]) --> W1["Bước 1-3: Điền thông tin pháp nhân, địa chỉ 2 cấp & tài khoản Payout"]
    W1 --> W2["Xin Presigned URL -> Upload ĐKKD, CCCD, QĐ OCOP lên R2 Private"]
    W2 --> SUBMIT["Nộp hồ sơ (status = SUBMITTED, reviewDueAt = +24h)"]
    SUBMIT --> REVIEW{"Admin thẩm định hồ sơ (Compliance Review)"}

    REVIEW -->|"Thiếu hoặc mờ giấy tờ"| NEED["Yêu cầu bổ sung (NEED_INFO)"]
    NEED --> FIX["Chủ thể chỉnh sửa trường & tải lại tài liệu"]
    FIX --> RESUBMIT["Nộp lại hồ sơ (RESUBMITTED)"]
    RESUBMIT --> REVIEW

    REVIEW -->|"Không đạt điều kiện"| REJ["Từ chối hồ sơ (REJECTED)"]
    REJ --> END_REJ(["Kết thúc / Có thể tạo hồ sơ mới"])

    REVIEW -->|"Đạt chuẩn"| ACC["Phê duyệt (ACCEPTED)"]
    ACC --> CREATE["Tạo Vendor (READY_FOR_SALE) + Copy Logo/Cover/Province"]
    CREATE --> ROLE["Gán VENDOR_ADMIN + tạo vendor_memberships (OWNER, ACTIVE)"]
    ROLE --> END_OK(["Chủ HTX truy cập Vendor Portal & đăng sản phẩm"])
```

---

## 3. Luồng Đặt hàng, Thanh toán & Giao vận (Đa HTX)

Một đơn hàng từ giỏ có sản phẩm của nhiều Hợp tác xã sẽ tạo ra **1 đơn cha (`orders`)** và **N đơn con (`sub_orders`)** độc lập để mỗi HTX xử lý và nhận đối soát riêng.

```mermaid
sequenceDiagram
    actor Buyer as Khách hàng
    participant Web as Web / Mobile
    participant API as Checkout & Payment API
    participant GW as PayOS / VNPay / ZaloPay
    participant Vendor as Hợp tác xã (Vendor)
    participant Ship as Hãng vận chuyển (Logistics)

    Buyer->>Web: Chọn sản phẩm từ 1..N HTX, chọn địa chỉ & Voucher
    Web->>API: POST /api/v1/checkout (kèm Idempotency-Key)
    API->>API: Tạo 1 orders + N sub_orders + N shipments + giữ kho 15 phút

    alt Thanh toán trước (PayOS / VNPay / ZaloPay / MoMo)
        API-->>Web: Trả paymentUrl / QR Code (orders = PENDING_PAYMENT)
        Buyer->>GW: Quét mã / thanh toán
        GW->>API: Gọi Webhook / IPN xác nhận đã nhận tiền
        API->>API: orders -> PAID, sub_orders -> AWAITING_CONFIRMATION (escrow = HOLDING)
    else Thanh toán khi nhận hàng (COD)
        API-->>Web: Tạo đơn thành công (orders = PROCESSING, sub_orders = AWAITING_CONFIRMATION)
    end

    Vendor->>API: Xác nhận đơn trong 24h (CONFIRMED -> PACKING)
    Vendor->>Ship: Bàn giao kiện hàng (SHIPPING)
    Ship->>API: Webhook cập nhật (PICKED -> IN_TRANSIT -> OUT_FOR_DELIVERY -> DELIVERED)
    API-->>Buyer: Thông báo đã giao hàng & mở cửa sổ Escrow 72h
```

---

## 4. Luồng Ký quỹ Escrow 72h, Đổi trả & Phân xử Tranh chấp

Để bảo vệ người mua nông sản (tránh hàng hỏng, bể vỡ, hết hạn) đồng thời bảo vệ HTX trước bom hàng, hệ thống áp dụng cửa sổ kiểm tra 72 giờ và hoàn tiền có kiểm soát.

```mermaid
stateDiagram-v2
    [*] --> DELIVERED: Hãng vận chuyển báo giao thành công

    DELIVERED --> COMPLETED: Khách bấm "Đã nhận & hài lòng" hoặc hết 72h không khiếu nại
    COMPLETED --> PAYOUT_ELIGIBLE: escrowStatus = RELEASED, payoutStatus = ELIGIBLE
    PAYOUT_ELIGIBLE --> [*]: Admin duyệt kỳ Payout (ngày 1 / 15)

    DELIVERED --> DISPUTED: Khách mở khiếu nại trong 72h (kèm ảnh bằng chứng & STK)
    DISPUTED --> ESCROW_FROZEN: escrowStatus = FROZEN (Đóng băng giải ngân)

    state ESCROW_FROZEN {
        [*] --> ADMIN_REVIEW: Admin kiểm tra bằng chứng
        ADMIN_REVIEW --> REJECT_DISPUTE: Bác bỏ khiếu nại
        ADMIN_REVIEW --> APPROVE_NO_RETURN: Duyệt hoàn tiền không cần trả hàng
        ADMIN_REVIEW --> APPROVE_RETURN: Duyệt hoàn tiền có thu hồi hàng
    }

    REJECT_DISPUTE --> COMPLETED: Mở khóa tiền về cho HTX
    APPROVE_NO_RETURN --> REFUNDED: Hoàn tiền / Voucher cho khách
    APPROVE_RETURN --> RETURNING_GOODS: Tạo vận đơn hoàn về HTX
    RETURNING_GOODS --> RETURNED: HTX xác nhận đã nhận lại hàng
    RETURNED --> REFUNDED: Giải ngân hoàn tiền cho khách (escrowStatus = REFUNDED)
    REFUNDED --> [*]
```

---

## 5. Luồng Trợ lý AI Đa vai trò & Chat trực tiếp với HTX

OCOPify kết hợp **Trợ lý AI Hybrid** (trả lời tức thì dựa trên dữ liệu sản phẩm/đơn hàng thật) và **Chat trực tiếp** khi khách hàng cần trao đổi sâu với chủ nhiệm HTX.

```mermaid
flowchart LR
    U["Người dùng (Guest / Customer / Vendor)"] --> CHOICE{"Nhu cầu hỗ trợ"}

    CHOICE -->|"Hỏi gợi ý đặc sản / Tư vấn vận hành"| AI_UI["Khung AI Assistant"]
    AI_UI --> API_AI["NestJS AiAssistantModule"]
    API_AI --> QUOTA["Kiểm tra vai trò & hạn mức (vendor_ai_quotas)"]
    QUOTA --> CTX["Truy vấn ngữ cảnh thật từ Postgres (Catalog / Orders)"]
    CTX -->|"Ký HMAC M2M"| WORKER["FastAPI AI Worker"]
    WORKER --> LLM["Xử lý ngôn ngữ & tổng hợp câu trả lời"]
    LLM --> API_AI
    API_AI --> AI_UI

    CHOICE -->|"Trao đổi trực tiếp với HTX"| CHAT_UI["Màn hình Chat (Web / Mobile)"]
    CHAT_UI --> API_CHAT["NestJS ChatModule"]
    API_CHAT --> DB_CHAT[("Lưu tin nhắn & Reactions (RLS theo hội thoại)")]
    API_CHAT --> NOTI["Gửi thông báo (Notifications) cho HTX / Khách"]
```
