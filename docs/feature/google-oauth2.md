---
title: Đăng nhập Google OAuth2 & Tài khoản Hybrid
description: Luồng xác thực Google OAuth2 với PKCE, one-time exchange code và mô hình bảng user_oauth_accounts
status: stable
updated: 2026-12-21
owner: Platform Team
---

# Đăng nhập Google OAuth2 & Tài khoản Hybrid

Tài liệu mô tả thiết kế xác thực **Google OAuth2** (`apps/api/src/modules/auth/` và migration `apps/api/drizzle/0052_oauth2_hybrid_accounts.sql`), hỗ trợ người dùng đăng nhập nhanh bằng Google mà vẫn tương thích với tài khoản email/mật khẩu truyền thống.

---

## 1. Mô hình Tài khoản Hybrid (`0052_oauth2_hybrid_accounts.sql`)

- **Phân biệt rõ người dùng chỉ dùng OAuth:** Cột `users.password_hash` được chuyển thành `NULLABLE` thay vì sinh mật khẩu ngẫu nhiên giả. Nhờ đó hệ thống biết chính xác tài khoản nào chưa đặt mật khẩu cục bộ.
- **Bảng liên kết `user_oauth_accounts`:** Lưu danh tính OIDC bất biến theo cặp `(provider, provider_account_id)` (tương ứng `sub` của Google) cùng `provider_email`, `linked_at`, `last_used_at`.
  - Ràng buộc `UNIQUE (provider, provider_account_id)`: một tài khoản Google chỉ gắn với tối đa 1 user trên OCOPify.
  - Ràng buộc `UNIQUE (user_id, provider)`: mỗi user chỉ gắn với tối đa 1 tài khoản cho mỗi nhà cung cấp (`CHECK (provider IN ('GOOGLE'))`).
  - Bảo mật RLS: bật cả `ENABLE ROW LEVEL SECURITY` và `FORCE ROW LEVEL SECURITY` với **1 policy duy nhất** chỉ cho phép `app.access_mode = 'admin'` (tương đồng bảng `sessions`, theo ADR-0003).

---

## 2. Luồng xác thực Authorization Code + PKCE + One-Time Exchange

Để không bao giờ truyền Access Token hoặc Refresh Token trực tiếp trên URL query string (tránh lộ trong lịch sử trình duyệt và log proxy), hệ thống dùng bước trung gian **one-time exchange code**:

```mermaid
sequenceDiagram
    actor User as Người dùng
    participant SPA as Web SPA
    participant API as NestJS AuthController
    participant Google as Google OAuth2 / OIDC
    participant DB as PostgreSQL & Redis

    User->>SPA: Bấm "Đăng nhập với Google"
    SPA->>API: GET /api/v1/auth/oauth/google?redirectTo=...
    API->>DB: Lưu PKCE code_verifier & state hash
    API-->>SPA: 302 Redirect tới Google Consent Screen (kèm OAuth State Cookie)

    User->>Google: Chấp thuận quyền truy cập email/profile
    Google-->>API: GET /api/v1/auth/oauth/google/callback?code=...&state=...
    API->>API: Đối chiếu state với OAuth State Cookie (chống CSRF)
    API->>Google: Đổi authorization code + PKCE verifier lấy ID Token
    API->>DB: Tìm hoặc liên kết user_oauth_accounts + tạo one-time exchange code
    API-->>SPA: 302 Redirect về trang callback SPA kèm ?code=<one-time-code>

    SPA->>API: POST /api/v1/auth/oauth/exchange { code }
    API->>DB: Xác thực & hủy one-time code, tạo session + Refresh Token
    API-->>SPA: Access Token (JSON, lưu RAM) + Refresh Token (HttpOnly Cookie) + CSRF Cookie
```

---

## 3. Danh sách Endpoints (`apps/api/src/modules/auth/auth.controller.ts`)

| Method | Endpoint                             | Ghi chú                                                                                                         |
| :----- | :----------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/v1/auth/oauth/google`          | `@Public()`, `@NoEnvelope()`, `@Redirect()` — Khởi tạo PKCE flow và chuyển hướng tới Google                     |
| `GET`  | `/api/v1/auth/oauth/google/callback` | `@Public()`, `@NoEnvelope()`, `@Redirect()` — Nhận callback từ Google, xác thực state cookie, cấp one-time code |
| `POST` | `/api/v1/auth/oauth/exchange`        | `@Public()` — Đổi one-time code lấy Access Token + Refresh Token Cookie                                         |

Cả 2 endpoint redirect đều được giới hạn tốc độ bằng `@Throttle` (`OAUTH_REDIRECT_LIMIT`) để chống lạm dụng.

---

## 4. Cấu hình Biến môi trường

Trong `apps/api/.env`:

```env
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_OAUTH_CALLBACK_URL=
```

- **Tắt an toàn ở môi trường local:** Nếu để trống cả 3 biến, tính năng đăng nhập Google tự động tắt mà không làm lỗi khởi động API.
- **Khi kích hoạt:** Bắt buộc cấu hình đủ cả 3 biến, và `GOOGLE_OAUTH_CALLBACK_URL` phải khớp tuyệt đối với _Authorized redirect URI_ khai báo trên Google Cloud Console.
