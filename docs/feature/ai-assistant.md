---
title: Trợ lý AI Đa vai trò (Hybrid AI Assistant)
description: Kiến trúc chatbot lai giữa NestJS API và FastAPI AI Worker, bảo mật M2M HMAC và hệ thống hạn mức Vendor AI Quota
status: stable
updated: 2026-12-21
owner: Platform Team
---

# Trợ lý AI Đa vai trò (Hybrid AI Assistant)

Tài liệu mô tả kiến trúc và luồng vận hành thực tế của phân hệ **AI Assistant Copilot** trên nhánh `main` (`apps/api/src/modules/ai-assistant/` và `apps/ai-worker/app/`).

---

## 1. Mục tiêu & Kiến trúc Lai (Hybrid Architecture)

Thay vì để LLM tự bịa thông tin sản phẩm hay truy cập trực tiếp vào cơ sở dữ liệu, OCOPify tách rõ trách nhiệm thành 2 tầng:

1. **NestJS API (`AiAssistantModule`):** Đóng vai trò cổng bảo mật, xác định vai trò người dùng (`PUBLIC`, `CUSTOMER`, `VENDOR_ADMIN`, `VENDOR_STAFF`, `PLATFORM_ADMIN`), kiểm tra hạn mức (`vendor_ai_quotas`), truy vấn **dữ liệu thật** từ PostgreSQL (có RLS) làm ngữ cảnh (grounding context), rồi gọi sang AI Worker.
2. **FastAPI AI Worker (`apps/ai-worker`):** Nhận ngữ cảnh đã chuẩn hóa qua endpoint nội bộ `POST /api/v1/assistant/synthesize`, xác thực chữ ký **HMAC M2M** (`verify_hmac_signature`), sau đó tổng hợp câu trả lời tự nhiên bằng `groq_provider.py` và có bộ dự phòng `deterministic_synthesizer.py` khi nhà cung cấp LLM gặp sự cố hoặc vượt giới hạn.

```mermaid
sequenceDiagram
    actor User as Người dùng (Guest / Customer / Vendor / Admin)
    participant Client as Web / Mobile
    participant API as NestJS AiAssistantModule
    participant DB as PostgreSQL (RLS)
    participant Worker as FastAPI AI Worker
    participant LLM as Groq LLM / Deterministic Fallback

    User->>Client: Gửi câu hỏi + ngữ cảnh trang
    Client->>API: POST /api/v1/ai-assistant/messages (kèm Idempotency-Key)
    API->>API: Kiểm tra AI_ASSISTANT_ENABLED & AI_ASSISTANT_ROLES
    alt Vai trò là Vendor (VENDOR_ADMIN / VENDOR_STAFF)
        API->>DB: Kiểm tra & trừ remaining_credits trong vendor_ai_quotas
    end
    API->>DB: Truy vấn dữ liệu thật (Catalog / Orders / Insights) theo RLS
    API->>Worker: POST /api/v1/assistant/synthesize (ký HMAC-SHA256)
    Worker->>Worker: verify_hmac_signature (chống giả mạo & replay)
    Worker->>LLM: Tổng hợp câu trả lời bám sát ngữ cảnh (strict grounding)
    LLM-->>Worker: Nội dung phản hồi + gợi ý hành động
    Worker-->>API: AssistantSynthesizeResponse
    API-->>Client: Trả câu trả lời + danh sách sản phẩm / liên kết liên quan
```

---

## 2. Danh sách Endpoints (`apps/api/src/modules/ai-assistant/`)

| Method   | Endpoint                                              | Quyền truy cập | Mục đích                                                                       |
| :------- | :---------------------------------------------------- | :------------- | :----------------------------------------------------------------------------- |
| `GET`    | `/api/v1/ai-assistant/status`                         | `@Public()`    | Kiểm tra trạng thái bật/tắt AI và quyền sử dụng theo vai trò hiện tại          |
| `POST`   | `/api/v1/ai-assistant/messages`                       | `@Public()`    | Gửi tin nhắn hội thoại (hỗ trợ header `idempotency-key`)                       |
| `GET`    | `/api/v1/ai-assistant/vendor-quota`                   | Vendor auth    | Xem gói hiện tại, tổng credit, đã dùng và lượt còn lại                         |
| `POST`   | `/api/v1/ai-assistant/vendor-quota/purchase`          | Vendor auth    | Khởi tạo giao dịch mua thêm gói credit qua VietQR (bắt buộc `idempotency-key`) |
| `GET`    | `/api/v1/ai-assistant/vendor-quota/verify/:orderCode` | Vendor auth    | Kiểm tra trạng thái thanh toán gói AI và cộng credit                           |
| `DELETE` | `/api/v1/ai-assistant/conversations/:id`              | Auth / Session | Xóa lịch sử phiên hội thoại AI                                                 |

---

## 3. Quỹ lượt AI của Gian hàng (`0050_vendor_ai_quotas.sql`)

Mỗi Hợp tác xã có bản ghi hạn mức riêng bảo vệ bằng `FORCE ROW LEVEL SECURITY` (cô lập theo `vendor_id`):

- **`vendor_ai_quotas`:** Mặc định khởi tạo gói `FREE_STARTER` với `10` credits miễn phí (`total_granted_credits`, `used_credits`, `remaining_credits`).
- **`vendor_ai_purchases`:** Lưu lịch sử nạp thêm credit qua phương thức `VIETQR`, hỗ trợ 3 gói: `AI_PACK_30`, `AI_PACK_100`, `AI_PACK_300`, chống trùng lặp giao dịch bằng unique index `(vendor_id, idempotency_key)` và chặn xóa bản ghi từ non-admin (`deny_non_admin_delete`).

---

## 4. Biến môi trường cấu hình

| Biến môi trường        | Ý nghĩa                                                                                                |
| :--------------------- | :----------------------------------------------------------------------------------------------------- |
| `AI_ASSISTANT_ENABLED` | Bật/tắt toàn bộ tính năng trợ lý AI (`true` / `false`)                                                 |
| `AI_ASSISTANT_ROLES`   | Danh sách vai trò được phép dùng (mặc định `PUBLIC,CUSTOMER,VENDOR_ADMIN,VENDOR_STAFF,PLATFORM_ADMIN`) |
| `AI_WORKER_URL`        | Địa chỉ dịch vụ FastAPI AI Worker (local: `http://localhost:8000`)                                     |
| `INTERNAL_HMAC_SECRET` | Khóa bí mật chung (≥ 32 ký tự) ký xác thực M2M giữa API và AI Worker                                   |
