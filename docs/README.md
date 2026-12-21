---
title: Tài liệu Kỹ thuật
description: Mục lục tài liệu thiết kế và quy tắc code của boilerplate
status: stable
updated: 2026-12-21
owner: Platform Team
---

# Tài liệu Kỹ thuật

Tài liệu chia làm ba nhóm, đọc theo thứ tự khi onboard:

1. **Thiết kế** (`00`–`07`) — kiến trúc hệ thống hoạt động _như thế nào_.
2. **Quy tắc** ([`rules/`](rules/)) — code phải viết _ra sao_. Bắt buộc đọc trước PR đầu tiên.
3. **Quyết định** ([`adr/`](adr/)) — _vì sao_ chọn phương án này thay vì phương án khác.

---

## 1. Tài liệu Thiết kế

| #   | Tài liệu                                                            | Phạm vi                                                    | Trạng thái |
| :-- | :------------------------------------------------------------------ | :--------------------------------------------------------- | :--------- |
| 00  | [Tổng quan Boilerplate](00-tong-quan-boilerplate.md)                | Triết lý, tech stack, layout monorepo, nhân bản dự án      | ✅ stable  |
| 01  | [Monorepo & Tooling](01-monorepo-va-tooling.md)                     | Turborepo, pnpm, tsconfig, ESLint boundaries               | ✅ stable  |
| 02  | [Backend Core & RLS](02-backend-core-va-drizzle-rls.md)             | 5 tầng NestJS, Drizzle, Postgres RLS, envelope, RFC 9457   | ✅ stable  |
| 03  | [Auth & Phân quyền](03-auth-flow-va-casl-abac.md)                   | Xác thực kép, token rotation, CASL ABAC 3 lớp              | ✅ stable  |
| 04  | [Frontend Web](04-frontend-react-va-shadcn.md)                      | React 19, Vite, Tailwind v4, shadcn/ui, TanStack Query     | ✅ stable  |
| 05  | [Mobile App](05-mobile-expo-va-secure-storage.md)                   | Expo Router trong monorepo, Metro resolver, secure storage | ✅ stable  |
| 06  | [Observability & CI/CD](06-observability-va-ci-cd.md)               | Pino, OpenTelemetry, Grafana Alloy, GitHub Actions CI/CD   | ✅ stable  |
| 07  | [Integrations & AI Worker](07-integrations-va-ai-worker-fastapi.md) | Outbound adapters, FastAPI, bảo mật M2M                    | ✅ stable  |
| 08  | [Kiến trúc production](08-kien-truc-he-thong-production.md)         | Frontend, backend, AI, dữ liệu, monitoring, backup         | ✅ stable  |
| 09  | [Quy trình phát triển](09-quy-trinh-phat-trien.md)                  | Lệnh `just`, workflow feature, AI agent, test, security    | ✅ stable  |

## 2. Quy tắc Code — [`rules/`](rules/)

| #   | Quy tắc                                            | Áp dụng cho                                                       |
| :-- | :------------------------------------------------- | :---------------------------------------------------------------- |
| 00  | [Nguyên tắc chung](rules/00-nguyen-tac-chung.md)   | Toàn bộ codebase                                                  |
| 01  | [TypeScript & Path Alias](rules/01-typescript.md)  | Toàn bộ code TS                                                   |
| 02  | [Backend NestJS](rules/02-backend-nestjs.md)       | `apps/api`                                                        |
| 03  | [Database & Drizzle](rules/03-database-drizzle.md) | Schema, migration                                                 |
| 04  | [Frontend React](rules/04-frontend-react.md)       | `apps/web`                                                        |
| 05  | [Mobile Expo](rules/05-mobile-expo.md)             | `apps/mobile`                                                     |
| 06  | [API Design](rules/06-api-design.md)               | Mọi endpoint HTTP                                                 |
| 07  | [Security](rules/07-security.md)                   | Toàn bộ codebase                                                  |
| 08  | [Testing](rules/08-testing.md)                     | Toàn bộ codebase                                                  |
| 09  | [Git & CI](rules/09-git-va-ci.md)                  | Quy trình làm việc                                                |
| 10  | [Infra & DevOps](rules/10-infra-devops.md)         | Hạ tầng, triển khai                                               |
| 11  | [UI & Design System](rules/11-ui-design-system.md) | `apps/web` — token, primitive, Tailwind, icon                     |
| 12  | [AI Agent Protocol](rules/12-ai-agent-protocol.md) | Mọi phiên agent — nguồn chân lý, Figma, CodeGraph, quyền tự quyết |

## 2b. Phối hợp nhiều agent — [`ai/`](ai/)

| File                                                       | Trả lời                                                  |
| :--------------------------------------------------------- | :------------------------------------------------------- |
| [`ai/00-orchestration.md`](ai/00-orchestration.md)         | Chia lane, phụ thuộc, worktree, thứ tự merge, phase gate |
| [`ai/01-agent-roles.md`](ai/01-agent-roles.md)             | Sáu vai agent: đầu vào, đầu ra, model, điều kiện dừng    |
| [`ai/02-decision-records.md`](ai/02-decision-records.md)   | Khi nào agent phải ghi quyết định, và cưỡng chế bằng gì  |
| [`ai/03-figma-ui-workflow.md`](ai/03-figma-ui-workflow.md) | Figma → component đạt `lint-ui`, bảng quy đổi token      |
| [`ai/04-prompt-contracts.md`](ai/04-prompt-contracts.md)   | Prompt mở phiên cho từng lane                            |
| [`ai/LANES.md`](ai/LANES.md)                               | Bảng sống: lane, chủ, cái đang chặn, câu hỏi mở          |

---

## 3. Quyết định Kiến trúc — [`adr/`](adr/)

Xem [adr/README.md](adr/README.md).

## 4. Tham khảo

- [Hướng dẫn Tổng quan Hệ thống (Người dùng, Chức năng & Luồng nghiệp vụ)](system-guide/README.md) — tổng hợp trực quan bằng Markdown & Mermaid theo trạng thái mới nhất của `main`.
- [Bảng thuật ngữ](glossary.md) — chốt từ vựng để tên bảng, tên API và tên biến không loạn.

## 5. Tài liệu Nghiệp vụ Dự án — [`business-docs/`](business-docs/)

- [Đặc tả Chức năng Toàn diện (Functional Specification)](business-docs/OCOPify_Functional_Specification.md) — Tài liệu đặc tả 8 phân hệ MVP.
- **Bộ Tài liệu Bàn giao Nghiệp vụ ([`handover_docs/`](business-docs/handover_docs/)):**
  - [`01_Order_State_Machine.md`](business-docs/handover_docs/01_Order_State_Machine.md) — Sơ đồ chuyển trạng thái đơn hàng đa trục (Order, Shipment, COD, Recon, Payout).
  - [`02_Escrow_Dispute_Flowchart.md`](business-docs/handover_docs/02_Escrow_Dispute_Flowchart.md) — Sơ đồ luồng ký quỹ Escrow 72h và phân xử khiếu nại.
  - [`03_Product_Backlog.md`](business-docs/handover_docs/03_Product_Backlog.md) — Danh sách Product Backlog & Tiêu chí nghiệm thu (Acceptance Criteria).
  - [`04_API_Integration_Matrix.md`](business-docs/handover_docs/04_API_Integration_Matrix.md) — Ma trận tích hợp API bưu chính thu hộ COD, đối soát & cổng thanh toán.
  - [`05_Sprint_Roadmap_Plan.md`](business-docs/handover_docs/05_Sprint_Roadmap_Plan.md) — Kế hoạch phân bổ Sprint và điều phối nguồn lực.
  - [`06_Information_Architecture_Screens.md`](business-docs/handover_docs/06_Information_Architecture_Screens.md) — Cấu trúc thông tin các màn hình và Developer Simulator.
  - [`07_COD_Logistics_Reconciliation_Spec.md`](business-docs/handover_docs/07_COD_Logistics_Reconciliation_Spec.md) — **Đặc tả nghiệp vụ COD, bộ điều hướng khoảng cách, đối soát bưu cục & dòng tiền ký quỹ.**

---

## Quy ước của chính tài liệu này

- Mỗi file có frontmatter: `title`, `description`, `status` (`draft` | `stable`), `updated`, `owner`.
- Mỗi tài liệu thiết kế kết thúc bằng một **Checklist Thực thi** để kiểm chứng được, không dừng ở mô tả.
- Sửa hành vi hệ thống ➔ cập nhật tài liệu **trong cùng PR**, và cập nhật `updated`.
- Tài liệu mâu thuẫn với code ➔ **code đúng, tài liệu sai**; sửa tài liệu ngay, đừng để trôi.
