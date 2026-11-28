---
title: Kiến trúc hệ thống production
description: Sơ đồ các thành phần của OCOPify ở production — frontend, backend, AI, dữ liệu, lưu trữ, monitoring, backup
status: draft
updated: 2026-11-28
owner: Platform Team
---

# Kiến trúc hệ thống production

Sơ đồ chỉ gồm các thành phần chạy hệ thống. Công cụ phát triển và vận hành (CI/CD, Terraform, Ansible, quản lý secrets) không nằm ở đây. Lý do chọn kiến trúc nằm ở [DR-0058](ai/decisions/0058-tu-host-postgres-redis-tren-lightsail-dung-bang-terraform.md), [DR-0059](ai/decisions/0059-giam-sat-bang-grafana-alloy-va-grafana-cloud.md) và [DR-0061](ai/decisions/0061-bucket-backup-chung-tai-khoan-cloudflare-voi-media-token-rieng.md).

```mermaid
flowchart LR
  subgraph CLIENT["Client"]
    WEB["Web app<br/>React + Vite"]
    MOBILE["Mobile app<br/>Expo React Native"]
  end

  subgraph CF["Cloudflare"]
    PAGES["Cloudflare Pages<br/>host web app"]
    TUNNEL["Cloudflare Tunnel<br/>TLS · api.trunganh.tech"]
    R2MEDIA[("R2 media<br/>ảnh, tài liệu vendor")]
    R2BACKUP[("R2 backup<br/>giữ 14 ngày")]
  end

  subgraph AWS["AWS Lightsail · Docker Compose"]
    API["Backend<br/>NestJS"]
    AI["AI worker<br/>FastAPI"]
    PG[("PostgreSQL 16")]
    REDIS[("Redis 7<br/>cache · queue")]
    ALLOY["Grafana Alloy<br/>agent giám sát"]
    BACKUP["Backup job<br/>pg_dump hằng ngày"]
  end

  subgraph EXT["Dịch vụ bên ngoài"]
    LLM["Gemini / Groq"]
    PAY["ZaloPay / VNPay"]
    GHN["GHN"]
    MAIL["SMTP"]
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

## Thành phần

| Thành phần        | Công nghệ                            | Vai trò                                                               |
| :---------------- | :----------------------------------- | :-------------------------------------------------------------------- |
| Web app           | React 19, Vite, host trên Pages      | Giao diện cho buyer, vendor, admin                                    |
| Mobile app        | Expo React Native                    | Ứng dụng di động                                                      |
| Cloudflare Tunnel | `cloudflared`                        | Đưa traffic vào backend; máy chủ không mở port public                 |
| Backend           | NestJS, Drizzle, Postgres RLS        | API nghiệp vụ, xác thực, phân quyền CASL, queue BullMQ                |
| AI worker         | FastAPI                              | Chatbot, gợi ý; gọi Gemini hoặc Groq; nhận request ký HMAC từ backend |
| PostgreSQL        | Postgres 16, tự host                 | Dữ liệu chính                                                         |
| Redis             | Redis 7, AOF, `noeviction`           | Cache, queue job, chống replay request M2M                            |
| R2 media          | Cloudflare R2                        | Ảnh sản phẩm (bucket public), tài liệu vendor (bucket private)        |
| Backup            | `pg_dump` lên R2, Lightsail snapshot | Khôi phục dữ liệu, RPO 24 giờ                                         |
| Monitoring        | Grafana Alloy, Grafana Cloud         | Metrics, logs, traces, dashboard, cảnh báo SLO                        |

## Backup

- `pg_dump` hằng ngày, đẩy lên R2 bucket `ocopify-db-backup`. Bucket giữ bản dump 14 ngày.
- Lightsail chụp snapshot toàn bộ đĩa hằng ngày.
- RPO 24 giờ, chấp nhận trong giai đoạn MVP. Khi có giao dịch thật, phải chuyển sang PITR hoặc DB managed (DR-0058).

## Monitoring

- Alloy chạy cạnh ứng dụng. Alloy thu metrics host, container, Postgres, Redis, log container và trace từ backend, AI worker, rồi gửi lên Grafana Cloud.
- Grafana Cloud chứa dashboard và rule cảnh báo: SLO burn-rate của API, checkout, AI worker; đĩa sắp đầy; container restart; Postgres hoặc Redis down.
- Synthetic Monitoring của Grafana Cloud gọi `/healthz` từ bên ngoài AWS, nên vẫn báo khi cả máy chết.
