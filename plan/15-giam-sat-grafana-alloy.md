# Plan 15: Giám sát production bằng Grafana Alloy và Grafana Cloud

> **Trạng thái:** đã thi công phần trong repo (2026-11-24). Còn các bước tay ở Grafana Cloud, Doppler, AWS và phần kiểm trên máy thật: [infra/alloy/RUNBOOK.md](../infra/alloy/RUNBOOK.md) mục 1. Điểm khác so với plan ghi ở DR-0059 mục _Điều chỉnh khi thi công_. Theo [DR-0059](../docs/ai/decisions/0059-giam-sat-bang-grafana-alloy-va-grafana-cloud.md).
>
> **Ngày:** 2026-11-24. **Luật áp dụng:** [docs/rules/10-infra-devops.md](../docs/rules/10-infra-devops.md) phần D.
> **Nền:** máy Lightsail 2 GB của [plan 14](14-provisioning-lightsail-terraform.md) và DR-0058.

---

## 1. Mục tiêu và phạm vi

| Tín hiệu                | Hiện tại                                | Sau plan                                                           |
| ----------------------- | --------------------------------------- | ------------------------------------------------------------------ |
| Metrics máy, container  | Không có                                | `prometheus.exporter.unix` + `cadvisor` trong Alloy, đẩy lên Mimir |
| Metrics Postgres, Redis | Không có                                | `prometheus.exporter.postgres` + `redis` trong Alloy               |
| Logs                    | `json-file` trên máy, mất khi máy chết  | Alloy đẩy lên Loki; `json-file` giữ làm dự phòng                   |
| Traces `api`            | Gửi thẳng Grafana Cloud nếu có endpoint | Gửi về `alloy:4318`, Alloy đẩy lên Tempo                           |
| Traces `ai-worker`      | Không có                                | OTel cho FastAPI + `httpx`, gửi về Alloy                           |
| RED, service map        | Không có                                | Span metrics + Application Observability                           |
| SLO                     | Không có                                | 3 SLO, cảnh báo burn rate                                          |
| Giám sát từ bên ngoài   | Không có                                | Synthetic Monitoring gọi `/healthz` + Lightsail alarm              |
| Cảnh báo                | Không có                                | Grafana Alerting, mỗi rule có runbook                              |

**Ngoài phạm vi:** web và mobile (RUM, Faro), Sentry, profiling liên tục, tự host stack giám sát.

**Tiêu chí xong:**

- Một dashboard thấy được RAM, đĩa, container, Postgres, Redis và RED của `api` và `ai-worker`.
- Tắt `api` thì trong 5 phút có cảnh báo gửi tới kênh đã chốt.
- Từ một trace mở được log có cùng `traceId`.
- RAM của Alloy đo bằng `docker stats` dưới 192 MB sau 24 giờ chạy.

---

## 2. Thứ tự

| Pha | Nội dung                                        | Chặn bởi |
| --- | ----------------------------------------------- | -------- |
| 0   | Chốt DR-0059, kiểm gói Free, kiểm PII           | Không    |
| 1   | Alloy + metrics máy, container, Postgres, Redis | Pha 0    |
| 2   | Logs lên Loki                                   | Pha 1    |
| 3   | Traces qua Alloy, OTel cho `ai-worker`, RED     | Pha 1    |
| 4   | SLO, cảnh báo, runbook, giám sát từ bên ngoài   | Pha 2, 3 |

Pha 2 và 3 sửa phần khác nhau của `config.alloy`. Có thể làm song song nếu chia block cấu hình theo file (`logs.alloy`, `traces.alloy`).

---

## 3. Pha 0: chốt quyết định

Người làm: chủ dự án.

1. ~~Trả lời ba câu hỏi chờ chốt trong DR-0059.~~ Đã chốt 2026-11-24: đồng ý đưa dữ liệu lên Grafana Cloud, giữ mục tiêu SLO, cảnh báo qua email.
2. Tạo Grafana Cloud stack, chọn region gần Sydney nhất. Ghi lại giới hạn hiện tại của gói Free: số metric series, GB log và GB trace mỗi tháng, số ngày lưu, và app SLO cùng Application Observability có trong gói Free không.
3. Chốt nơi tính span metrics (DR-0059 mục 6): Alloy hay Grafana Cloud. Chỉ một nơi.
4. Tạo access policy chỉ có quyền ghi `metrics:write`, `logs:write`, `traces:write`. Thêm vào Doppler `prod`: `GRAFANA_CLOUD_PROM_URL`, `GRAFANA_CLOUD_PROM_USER`, `GRAFANA_CLOUD_LOKI_URL`, `GRAFANA_CLOUD_LOKI_USER`, `GRAFANA_CLOUD_OTLP_URL`, `GRAFANA_CLOUD_OTLP_USER`, `GRAFANA_CLOUD_TOKEN`.
5. Kiểm PII:
   - `REDACT_PATHS` của `apps/api/src/core/logger/logger.module.ts` có che `authorization`, `cookie`, mật khẩu, OTP, số tài khoản, CCCD.
   - Instrumentation `pg` không đưa giá trị tham số SQL vào span (`enhancedDatabaseReporting` tắt).
   - Instrumentation `http` không ghi header `authorization` hay `cookie`.
   - Log của `ai-worker` không in prompt có PII; nếu có thì dùng lại quy tắc của `pii-sanitizer.ts`.

---

## 4. Pha 1: Alloy và metrics

- `infra/alloy/config.alloy` (mới):
  - `prometheus.exporter.unix`: mount `/proc`, `/sys`, `/` của host ở chế độ chỉ đọc.
  - `prometheus.exporter.cadvisor`: đọc Docker socket ở chế độ chỉ đọc.
  - `prometheus.exporter.postgres`: nối bằng role chỉ đọc qua `postgres:5432`. Cần `pg_monitor` cho role này; thêm `GRANT pg_monitor` vào script initdb của DR-0058 và chạy tay một lần trên máy đang chạy.
  - `prometheus.exporter.redis`: nối `redis:6379`.
  - `prometheus.scrape` mỗi 60 giây để giữ số series trong gói Free. `prometheus.remote_write` lên Mimir.
  - Gắn label `env="prod"` và `instance="ocopify-backend"` cho mọi series.
- `docker-compose.prod.yml`: thêm service `alloy`, gồm image `grafana/alloy` pin digest (B3), `mem_limit: 192m`, `env_file: .env.production`, `internal-net`, `restart: unless-stopped`, logging như các service khác, và healthcheck `/-/ready` cổng 12345 chỉ trong mạng nội bộ. Không publish cổng nào ra host.
- ~~`infra/ansible/roles/app`: chép `infra/alloy/*.alloy` lên máy.~~ Khi thi công: CD chép `config.alloy` (`.github/workflows/cd.yml`), Ansible chỉ tạo thư mục `alloy`.
- Kiểm:
  - `docker stats` sau 1 giờ và sau 24 giờ.
  - Số series đang hoạt động trên Grafana Cloud, so với giới hạn gói Free. Nếu vượt 50% giới hạn thì thêm `prometheus.relabel` bỏ metric không dùng.

---

## 5. Pha 2: logs

- `loki.source.docker` đọc mọi container của project `ocopify-prod`. Label: `service` (lấy từ tên service compose), `env`, `level`.
- `loki.process`: parse JSON của Pino, đổi `level` dạng số sang chữ, đưa `traceId` vào structured metadata (không làm label).
- Bỏ log `GET /healthz` có status 200 để tiết kiệm dung lượng.
- `loki.write` lên Grafana Cloud.
- Kiểm: gọi một route lỗi, tìm thấy log trên Grafana theo `traceId` trong vòng 1 phút.

---

## 6. Pha 3: traces và RED

- Alloy: `otelcol.receiver.otlp` nghe HTTP 4318 trong `internal-net`, nối với `otelcol.processor.batch`, rồi `otelcol.exporter.otlphttp` lên Tempo.
- Nếu pha 0 chọn tính span metrics ở Alloy: thêm `otelcol.connector.spanmetrics` (dimension `service.name`, `http.route`, `http.response.status_code`; tối đa 8 bucket histogram) và `otelcol.connector.servicegraph`.
- `api`: chỉ đổi giá trị Doppler `OTEL_EXPORTER_OTLP_ENDPOINT=http://alloy:4318/v1/traces`, xoá `OTEL_EXPORTER_OTLP_HEADERS`. Không sửa `tracer.ts`.
  - Kiểm span HTTP server có `http.route` dạng mẫu (`/api/v1/orders/:id`). Nếu Nest chỉ ghi URL thô thì phải sửa ở `tracer.ts` trước khi bật span metrics, để tránh bùng nổ cardinality.
- `ai-worker`: thêm `opentelemetry-distro`, `opentelemetry-exporter-otlp`, `opentelemetry-instrumentation-fastapi`, `opentelemetry-instrumentation-httpx`, khởi tạo trong `main.py`, `OTEL_SERVICE_NAME=ai-worker`. Gọi Gemini qua `httpx` sẽ hiện thành span client.
- Context propagation: `api` gọi `ai-worker` qua HTTP, header `traceparent` được tự gắn, nên trace nối liền hai service.
- Cập nhật `.env.production.example` mục Telemetry.
- Kiểm: Application Observability hiện `api` và `ai-worker`, service map có cạnh `api` tới `ai-worker`, `postgres`, `redis`.

---

## 7. Pha 4: SLO, cảnh báo, runbook

### 4a. SLO (Grafana SLO app, hoặc Sloth nếu gói Free không có app)

| SLO                      | SLI                                                                | Mục tiêu | Cửa sổ  |
| ------------------------ | ------------------------------------------------------------------ | -------- | ------- |
| `api-availability`       | request không 5xx / tổng request, không tính `/healthz`, `/readyz` | 99,5%    | 28 ngày |
| `api-checkout-latency`   | request route checkout và đơn hàng dưới 800 ms / tổng              | 95%      | 28 ngày |
| `ai-worker-availability` | request không 5xx / tổng                                           | 99%      | 28 ngày |

Cảnh báo burn rate: nhanh (1 giờ và 5 phút, hệ số 14,4) gửi ngay; chậm (6 giờ và 30 phút, hệ số 6) gửi trong giờ làm việc.

### 4b. Cảnh báo tài nguyên

| Cảnh báo                   | Điều kiện                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------- |
| Đĩa sắp đầy                | `/` dùng trên 80% trong 15 phút                                                                         |
| Container restart liên tục | trên 3 lần restart trong 15 phút                                                                        |
| Postgres không lên         | `pg_up == 0` trong 2 phút                                                                               |
| Backup trễ                 | `BACKUP_HEALTHCHECK_URL` quá 26 giờ không ping (cấu hình trên healthchecks.io; biến này thành bắt buộc) |
| Alloy ngừng gửi            | không có series `up` của máy trong 10 phút                                                              |

### 4c. Giám sát từ bên ngoài

- Synthetic Monitoring của Grafana Cloud: HTTP check `https://<api-domain>/healthz` mỗi 1 phút từ 2 probe châu Á. Cảnh báo khi cả hai probe lỗi 3 lần liên tiếp.
- ~~`infra/terraform/main.tf`: thêm `aws_lightsail_alarm`.~~ Khi thi công: provider `hashicorp/aws` 5.100.0 không có resource này, nên alarm `StatusCheckFailed` tạo bằng `aws lightsail put-alarm` theo runbook.

### 4d. Runbook

`infra/alloy/RUNBOOK.md`: mỗi cảnh báo một mục, gồm ý nghĩa, cách xem (link dashboard hoặc query), các bước xử lý, và khi nào leo thang. Mỗi rule cảnh báo có annotation `runbook_url` trỏ tới mục tương ứng (luật D4).

### 4e. Dashboard

Lưu JSON dashboard trong `infra/alloy/dashboards/` để review được. Tối thiểu một dashboard tổng quan: RED của hai service, RAM và đĩa máy, kết nối Postgres, bộ nhớ Redis, số lần restart container.

---

## 8. Rủi ro

| Rủi ro                              | Cách giảm                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------ |
| Alloy chiếm RAM, Postgres bị OOM    | `mem_limit: 192m`, đo ở pha 1; nếu vượt thì tắt cadvisor trước                 |
| Vượt giới hạn gói Free              | Scrape 60 giây, relabel bỏ metric thừa, bỏ log healthz, sampling trace nếu cần |
| Cardinality bùng nổ do URL thô      | Kiểm `http.route` trước khi bật span metrics (pha 3)                           |
| PII rời khỏi máy                    | Kiểm ở pha 0 trước khi bật đẩy log và trace                                    |
| Grafana Cloud chết thì mất cảnh báo | Lightsail alarm và healthchecks.io độc lập với Grafana Cloud                   |
| Mount Docker socket vào Alloy       | Mount chỉ đọc; Alloy không publish cổng ra host                                |

---

## 9. Sau plan

- Khi có khách thanh toán thật: xem lại mục tiêu SLO theo số liệu 28 ngày thực tế.
- Nếu cần gom lỗi theo stack trace: viết DR riêng cho Sentry hoặc Grafana Frontend Observability cho web.
