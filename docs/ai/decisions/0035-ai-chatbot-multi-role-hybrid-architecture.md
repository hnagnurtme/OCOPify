---
id: DR-0035
title: Kiến trúc Hybrid Tool-Calling, Zero-DB-Migration và PII Zero-Exposure cho Trợ lý AI OCOPify Copilot
status: Đã chốt
date: 2026-11-05
lane: contract
author: Solution Architecture / Gemini 3.8 Flash
scope: apps/api/src/modules/ai-assistant, apps/api/src/integrations/ai-worker, apps/ai-worker, apps/web/src/features/ai-assistant
---

## Bối cảnh

Hệ thống OCOPify cần tích hợp Trợ lý AI Chatbot phục vụ cả 3 vai trò: Khách hàng (`CUSTOMER` / `PUBLIC`), Nhà bán hàng HTX (`VENDOR_ADMIN`, `VENDOR_STAFF`) và Quản trị sàn (`PLATFORM_ADMIN`). Yêu cầu cốt lõi là trả lời chính xác số liệu vận hành và xu hướng theo ngày/tuần mà không được có hiện tượng Hallucination số liệu, bảo đảm cách ly dữ liệu đa gian hàng theo Postgres RLS (ADR-0003), bảo vệ dữ liệu nhạy cảm PII (CCCD, Mã số thuế, Ngân hàng, SĐT), bảo mật M2M HMAC (ADR-0005) và có phương án rollback an toàn nếu chưa ưng ý.

## Quyết định

Áp dụng **Phương án 4: Hybrid Agentic Architecture** kết hợp:

1. **Role-Scoped Deterministic Tool-Calling:** Mọi truy vấn số liệu doanh thu, đơn hàng, tồn kho, sản phẩm đều gọi qua các hàm chuẩn trong `apps/api` chạy bằng `TransactionManager` với `SET TRANSACTION READ ONLY` và `statement_timeout = 5000ms`. RLS tự động cô lập dữ liệu theo JWT của người dùng.
2. **Zero-DB-Migration (Đợt 1):** Lưu trữ hội thoại và cache phân tích trên Redis (TTL 7 ngày), không tạo migration mới trên Postgres.
3. **PII Zero-Exposure:** Lọc và che mờ toàn bộ CCCD, MST, SĐT, STK ngân hàng bằng Explicit Column Projection và Regex Scrubber trước khi gửi ra LLM ngoài. Cấu hình Gemini SDK với `store=False`.
4. **Kill-Switch & Rollback tức thì:** Quản lý qua biến môi trường `AI_ASSISTANT_ENABLED` và Redis key `feature_flag:ai_assistant`. Tắt trong 1 giây không cần restart server.
5. **Giao diện Web Copilot Drawer:** Component bọc trong ErrorBoundary, tự động đổi vai trò và Quick Prompts theo URL (`/`, `/vendor/*`, `/admin/*`).

## Vì sao

Phương án này loại bỏ 100% rủi ro hallucination số liệu tài chính/tồn kho do số liệu được tính toán chính xác bằng SQL thay vì để LLM đoán mò. Việc dùng Redis cho hội thoại ở đợt 1 giúp cơ sở dữ liệu Postgres giữ nguyên trạng, bảo đảm rollback sạch 100% khi cần.

## Phương án đã loại và vì sao

| Phương án                               | Vì sao loại                                                                             |
| :-------------------------------------- | :-------------------------------------------------------------------------------------- |
| Pure Vector RAG                         | Không thể tính toán số liệu tài chính (`SUM`, `AVG`), doanh thu, phần trăm tăng trưởng. |
| Text-to-SQL trực tiếp                   | Nguy cơ bảo mật và prompt injection cực cao, dễ tính sai đơn vị tiền tệ `price_minor`.  |
| Migration tạo bảng Postgres ngay từ đầu | Gây khó khăn khi rollback schema nếu người dùng chưa ưng ý luồng chat.                  |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/config/env.schema.ts`, `.env.example`, `apps/api/src/app.module.ts`, `apps/ai-worker/**`, `apps/api/src/integrations/ai-worker/**`, `apps/api/src/modules/ai-assistant/**`, `apps/web/src/features/ai-assistant/**`.
- Blast radius: Không ảnh hưởng đến các service nghiệp vụ hiện có (`CheckoutService`, `ProductsService`, `VendorsService`).
- Có đổi hợp đồng API / schema không: **Có endpoint mới** `/api/v1/ai-assistant/**` (chạy `just contract` sau khi hoàn thành).

## Docs đã cập nhật kèm

- [x] `docs/ai/decisions/0035-ai-chatbot-multi-role-hybrid-architecture.md`
- [x] `apps/api/src/config/env.schema.ts`
- [x] `docs/ai/LANES.md`
