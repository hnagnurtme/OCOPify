---
title: Kiến trúc hệ thống production
description: Sơ đồ các thành phần của OCOPify ở production — frontend, backend, AI, dữ liệu, lưu trữ, monitoring, backup và khôi phục
status: stable
updated: 2026-12-21
owner: Platform Team
---

# 08 — Kiến trúc hệ thống production

Sơ đồ chỉ gồm các thành phần chạy hệ thống ở production. Công cụ phát triển và vận hành (CI/CD, Terraform, Ansible, quản lý secrets) nằm ở [06 — Observability & CI/CD](06-observability-va-ci-cd.md). Lý do chọn kiến trúc nằm ở [DR-0058](ai/decisions/0058-tu-host-postgres-redis-tren-lightsail-dung-bang-terraform.md), [DR-0059](ai/decisions/0059-giam-sat-bang-grafana-alloy-va-grafana-cloud.md) và [DR-0061](ai/decisions/0061-bucket-backup-chung-tai-khoan-cloudflare-voi-media-token-rieng.md).

```mermaid
flowchart LR
  subgraph CLIENT["Client"]
    WEB["Web app (React + Vite)"]
    MOBILE["Mobile app (Expo React Native)"]
  end

  subgraph CF["Cloudflare"]
    PAGES["Cloudflare Pages (host web app)"]
    TUNNEL["Cloudflare Tunnel (TLS · api.trunganh.tech)"]
    R2MEDIA[("R2 media (public & private buckets)")]
    R2BACKUP[("R2 backup (giữ 14 ngày)")]
  end

  subgraph AWS["AWS Lightsail · Docker Compose"]
    API["Backend (NestJS)"]
    AI["AI worker (FastAPI)"]
    PG[("PostgreSQL 16 + RLS")]
    REDIS[("Redis 7 (cache · queue)")]
    ALLOY["Grafana Alloy (agent giám sát)"]
    BACKUP["Backup job (pg_dump hằng ngày)"]
  end

  subgraph EXT["Dịch vụ bên ngoài"]
    LLM["Gemini / Groq"]
    PAY["PayOS / ZaloPay / VNPay"]
    GHN["GHN / Logistics"]
    MAIL["SMTP / Google OAuth2"]
  end

  subgraph GRAFANA["Grafana Cloud"]
    METRICS["Metrics"]
    LOGS["Logs"]
    TRACES["Traces"]
    ALERT["Dashboard + Alert"]
  end

  WEB --- PAGES
  WEB -->|HTTPS| TUNNEL
  MOBILE -->|HTTPS| TUNNEL
  TUNNEL --> API

  API --> PG
  API --> REDIS
  API -->|HMAC| AI
  AI --> REDIS
  AI --> LLM
  API --> PAY
  API --> GHN
  API --> MAIL
  API --> R2MEDIA

  BACKUP --> PG
  BACKUP --> R2BACKUP

  API -.-> ALLOY
  AI -.-> ALLOY
  PG -.-> ALLOY
  REDIS -.-> ALLOY
  ALLOY --> METRICS
  ALLOY --> LOGS
  ALLOY --> TRACES
  METRICS --> ALERT
  LOGS --> ALERT
  TRACES --> ALERT
```

---

## 1. Thành phần hệ thống

| Thành phần        | Công nghệ                                  | Vai trò                                                                            |
| :---------------- | :----------------------------------------- | :--------------------------------------------------------------------------------- |
| Web app           | React 19, Vite, host trên Cloudflare Pages | Giao diện cho buyer, vendor, admin                                                 |
| Mobile app        | Expo React Native                          | Ứng dụng di động (Customer & Vendor)                                               |
| Cloudflare Tunnel | `cloudflared`                              | Đưa traffic HTTPS vào backend; máy chủ không mở port public                        |
| Backend           | NestJS, Drizzle, Postgres RLS              | API nghiệp vụ, xác thực (Email OTP / Google OAuth2), phân quyền CASL, queue        |
| AI worker         | FastAPI                                    | Chatbot đa vai trò & gợi ý; gọi Gemini/Groq; nhận request ký HMAC từ backend       |
| PostgreSQL        | Postgres 16, tự host trên Lightsail        | Cơ sở dữ liệu chính với `FORCE ROW LEVEL SECURITY`                                 |
| Redis             | Redis 7, AOF, `noeviction`                 | Cache catalog, rate limit, OTP, chống replay request M2M                           |
| R2 media          | Cloudflare R2                              | Ảnh sản phẩm/logo (bucket `PUBLIC`), tài liệu ĐKKD/CCCD/QĐ OCOP (bucket `PRIVATE`) |
| Backup            | `pg_dump` lên R2 + Lightsail snapshot      | Khôi phục dữ liệu, RPO 24 giờ                                                      |
| Monitoring        | Grafana Alloy, Grafana Cloud               | Metrics, logs, traces, dashboard, cảnh báo SLO                                     |

---

## 2. Backup & Khôi phục sự cố (Disaster Recovery)

### 2.1 Sao lưu định kỳ

- `pg_dump` chạy tự động hằng ngày, đẩy lên R2 bucket `ocopify-db-backup` bằng token tách biệt với media bucket (DR-0061). Bucket lưu giữ bản dump 14 ngày.
- AWS Lightsail chụp snapshot toàn bộ đĩa hằng ngày.
- RPO 24 giờ, phù hợp giai đoạn MVP. Khi mở rộng giao dịch tài chính thực tế quy mô lớn sẽ nâng lên PITR hoặc managed PostgreSQL (DR-0058).

### 2.2 Quy trình Rollback nhanh

- **Rollback ứng dụng (`api` / `ai-worker`):** Chạy `workflow_dispatch` trên `.github/workflows/cd.yml` tại nhánh `main` với `skip_build: true` và nhập `tag: sha-<commit-ổn-định>` để kéo lại image đã có sẵn trên GHCR mà không cần build lại.
- **Khôi phục cơ sở dữ liệu:** Tải bản `pg_dump` gần nhất từ `ocopify-db-backup`, khôi phục vào PostgreSQL bằng `MIGRATION_DATABASE_URL`, kiểm tra `/readyz` trước khi mở lại traffic.

---

## 3. Monitoring

- Grafana Alloy chạy cạnh ứng dụng trong cùng Docker Compose, thu thập metrics host, container, Postgres, Redis, log container và OTLP traces từ `api` & `ai-worker`, rồi đẩy lên Grafana Cloud.
- Grafana Cloud lưu trữ dashboard và rule cảnh báo: SLO burn-rate của API, checkout, AI worker; dung lượng đĩa sắp đầy; container restart liên tục; Postgres hoặc Redis ngưng hoạt động.
- Synthetic Monitoring của Grafana Cloud kiểm tra `/healthz` định kỳ từ bên ngoài AWS để phát hiện sự cố kể cả khi toàn bộ VM ngừng phản hồi.

---

## 4. Checklist Thực thi

- [x] Máy chủ Lightsail không mở port DB/Redis/API ra internet công cộng; toàn bộ traffic đi qua Cloudflare Tunnel.
- [x] Media bucket tách biệt `PUBLIC` và `PRIVATE`; tài liệu nhạy cảm chỉ cấp Signed URL có thời hạn.
- [x] Backup `pg_dump` hằng ngày chạy bằng token R2 riêng và giữ bản sao lưu tối thiểu 14 ngày.
- [x] Grafana Alloy kết nối ổn định tới Grafana Cloud; Synthetic Monitoring gọi `/healthz` thành công.
- [x] Kịch bản rollback image qua `cd.yml` (`skip_build: true`) đã được cấu hình sẵn sàng.
