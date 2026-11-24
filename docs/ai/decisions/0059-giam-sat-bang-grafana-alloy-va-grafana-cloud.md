---
id: DR-0059
title: Giám sát production bằng một agent Grafana Alloy trên máy Lightsail đẩy metrics, logs và traces lên Grafana Cloud; RED lấy từ span metrics, cảnh báo chính là SLO burn rate
status: Đã chốt
date: 2026-11-24
lane: infra
author: Solution Architect / Opus 5.5
scope: infra/alloy (mới), infra/ansible, docker-compose.prod.yml, scripts/deploy.sh, .github/workflows/cd.yml, apps/api/src/core/logger, apps/api/src/core/mail, apps/ai-worker, .env.production.example
---

## Bối cảnh

Từ DR-0058, toàn bộ backend chạy trên một máy Lightsail 2 GB RAM. Hiện có ba thứ liên quan đến giám sát:

- Tracing OTel trong `api` (`apps/api/src/core/telemetry/tracer.ts:19`). Trace chỉ được gửi khi có `OTEL_EXPORTER_OTLP_ENDPOINT`, và `.env.production.example:93` định gửi thẳng lên Grafana Cloud.
- Log Pino dạng JSON có che trường nhạy cảm (`apps/api/src/core/logger/logger.module.ts:42`). Log chỉ nằm trong file `json-file` của Docker trên máy, tối đa 50 MB × 3 file mỗi container (`docker-compose.prod.yml:8`).
- Healthcheck Docker chỉ dùng để restart container.

Hệ thống không có metrics, không gom log về một nơi, không có dashboard và không có cảnh báo. Máy chết thì mất log. Postgres đầy đĩa hay `api` trả 5xx thì không ai được báo. `ai-worker` chưa có OTel. Luật D2, D3, D4 (`docs/rules/10-infra-devops.md:104-116`) yêu cầu thu gom log ở tầng hạ tầng, cảnh báo theo triệu chứng người dùng, và mỗi cảnh báo phải có runbook.

## Quyết định

1. **Một agent:** container `grafana/alloy` (pin theo digest) chạy trong `docker-compose.prod.yml`, nằm trong `internal-net`, không publish cổng ra host, `mem_limit: 192m`. Cấu hình ở `infra/alloy/config.alloy`, do CD chép lên máy cùng `docker-compose.prod.yml` (xem mục Điều chỉnh khi thi công).
2. **Backend:** Grafana Cloud stack ở region gần `ap-southeast-2`, dùng gói Free. Metrics lên Mimir, logs lên Loki, traces lên Tempo. Token là access policy riêng, chỉ có quyền ghi, lưu trong Doppler `prod`.
3. **Metrics:** Alloy dùng các exporter tích hợp sẵn, gồm `prometheus.exporter.unix` (máy), `prometheus.exporter.cadvisor` (container), `prometheus.exporter.postgres` (dùng role riêng `ocopify_monitor` chỉ có `pg_monitor`; xem mục Điều chỉnh khi thi công) và `prometheus.exporter.redis`.
4. **Logs:** Alloy đọc log container qua `loki.source.docker`, gắn label `service` và `env`, rồi parse JSON của Pino để lấy `level` và `traceId`. Không biến `traceId` thành label vì cardinality quá cao; giữ nó trong nội dung log để nhảy từ trace sang log. Docker vẫn giữ `json-file` làm bản dự phòng trên máy.
5. **Traces:** `api` và `ai-worker` gửi OTLP về `http://alloy:4318`, không gửi thẳng ra internet. Alloy gộp batch rồi đẩy lên Tempo. `ai-worker` thêm OTel cho FastAPI và `httpx`.
6. **RED và APM:** RED tính từ span phía server, nhóm theo `service` và `http.route`, không dùng URL thô. Chỉ **một** nơi tính span metrics để tránh đếm đôi: Alloy (`otelcol.connector.spanmetrics` và `otelcol.connector.servicegraph`). Metrics generation phía Grafana Cloud phải tắt.
7. **SLO:** cảnh báo chính là burn rate nhiều cửa sổ, đúng luật D3. Mục tiêu (pha 0 chốt số cuối):
   - Availability của `api`: ≥ 99,5% request không trả 5xx trong 28 ngày. Không tính `/healthz` và `/readyz`.
   - Latency của nhóm route checkout và đơn hàng: ≥ 95% request dưới 800 ms trong 28 ngày. Ngưỡng 800 ms đã tính độ trễ mạng 120–150 ms từ Việt Nam sang Sydney (DR-0058 mục 5).
   - `ai-worker`: ≥ 99% request không trả 5xx trong 28 ngày.
8. **Cảnh báo tài nguyên (không theo SLO):** chỉ cảnh báo những thứ chắc chắn sẽ gây sự cố, gồm đĩa trên 80%, container restart liên tục, Postgres mất kết nối, và backup quá 26 giờ không ping (`BACKUP_HEALTHCHECK_URL` thành bắt buộc). Không cảnh báo theo CPU (luật D3).
9. **Giám sát từ bên ngoài:** Synthetic Monitoring của Grafana Cloud gọi `/healthz` qua tên miền công khai, nên vẫn báo được khi cả máy hoặc tunnel chết. Đây là thứ Alloy trên máy không tự báo được. Alarm `StatusCheckFailed` của Lightsail làm lớp thứ hai, tạo bằng AWS CLI (xem mục Điều chỉnh khi thi công).
10. **Runbook:** mỗi rule cảnh báo trỏ tới một mục trong `infra/alloy/RUNBOOK.md` (luật D4).

## Vì sao

- **RAM:** ngân sách RAM của DR-0058 là khoảng 1,4 GB trên 2 GB. Tự host Prometheus, Loki, Tempo và Grafana trên cùng máy cần thêm khoảng 600–900 MB, sẽ phải dùng swap hoặc gây OOM cho Postgres. Alloy giới hạn 192 MB, vẫn còn khoảng 400 MB dư. Pha 1 của plan 15 phải đo bằng `docker stats` để kiểm số này.
- **Chi phí:** gói Free của Grafana Cloud là 0 USD và không đụng 140 USD credit AWS. Giới hạn gói Free (số metric series, GB log, GB trace, thời gian lưu) phải kiểm trên trang giá ở pha 0, vì giới hạn có thể đã đổi.
- **Một agent cho ba loại tín hiệu:** Alloy tích hợp sẵn exporter cho máy, container, Postgres và Redis, đồng thời có pipeline OTLP đầy đủ. Không phải chạy thêm `node_exporter`, `postgres_exporter`, `redis_exporter` hay OTel Collector thành container riêng.
- **APM có sẵn:** Application Observability và service map của Grafana Cloud đọc trace OTel, nên không phải tự dựng giao diện APM.
- **Trace qua Alloy:** `api` không cần giữ token Grafana Cloud, khi Grafana Cloud chậm thì app không bị ảnh hưởng vì Alloy giữ hàng đợi, và đổi backend chỉ phải sửa một file cấu hình.
- **Giám sát từ ngoài:** agent nằm trên chính máy được giám sát thì không báo được khi máy chết. Synthetic Monitoring chạy ngoài AWS.

## Phương án đã loại và vì sao

| Phương án                                                                | Vì sao loại                                                                                                                                                                                                                       |
| :----------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tự host Prometheus + Loki + Tempo + Grafana trên cùng máy Lightsail      | Cần thêm khoảng 600–900 MB RAM trên máy 2 GB đang dùng khoảng 1,4 GB. Máy chết thì mất luôn cả giám sát                                                                                                                           |
| Tự host stack giám sát trên một máy Lightsail thứ hai                    | Thêm ít nhất 12 USD/tháng (72 USD/6 tháng), cộng với 72 USD của máy chính thì vượt ngân sách 140 USD                                                                                                                              |
| Nâng máy chính lên gói 4 GB để tự host                                   | 144 USD/6 tháng, vượt ngân sách (DR-0058)                                                                                                                                                                                         |
| Vector thay Alloy                                                        | Vector mạnh về log và nhẹ RAM hơn, nhưng không có sẵn nguồn metrics cho Redis và container, nên phải chạy thêm exporter. Hỗ trợ traces hạn chế. Label không khớp sẵn với dashboard và Application Observability của Grafana Cloud |
| Chạy cả Vector (logs) và Alloy (metrics, traces)                         | Hai agent trên một máy nhỏ, hai file cấu hình, trong khi Alloy đã làm được cả ba việc                                                                                                                                             |
| CloudWatch Agent + CloudWatch Logs                                       | Lightsail không gắn được IAM Role, và SCP chặn tạo IAM user (DR-0058), nên agent không có danh tính để ghi. Không có APM hay SLO tương đương. Tốn credit AWS                                                                      |
| Metrics có sẵn của Lightsail (chỉ CPU, mạng, status check)               | Không có RAM, đĩa, container hay ứng dụng. Chỉ dùng làm lớp alarm thứ hai cho trạng thái instance                                                                                                                                 |
| `api` gửi trace thẳng lên Grafana Cloud như `.env.production.example:96` | Token nằm trong app, app chịu ảnh hưởng khi Grafana Cloud chậm. Không tính span metrics tại chỗ được                                                                                                                              |
| Datadog, New Relic hoặc SaaS APM khác                                    | Gói miễn phí giới hạn số host hoặc thời gian lưu ngắn, và tính tiền theo host khi lớn lên. Khoá vào agent riêng thay vì OTel                                                                                                      |
| Sentry cho lỗi ứng dụng                                                  | Không thay được metrics, logs hay SLO. Có thể thêm sau nếu cần gom lỗi theo stack trace; ngoài phạm vi DR này                                                                                                                     |
| Cảnh báo theo CPU hoặc RAM                                               | Trái luật D3. CPU cao mà người dùng vẫn mượt thì không phải sự cố                                                                                                                                                                 |

## Phạm vi ảnh hưởng

- File chạm: `infra/alloy/**` (mới: `config.alloy`, `rules/ocopify.rules.yaml`, `dashboards/ocopify-overview.json`, `RUNBOOK.md`), `docker-compose.prod.yml` (service `alloy`, biến OTel của `api` và `ai-worker`), `scripts/deploy.sh` (role `ocopify_monitor`), `.github/workflows/cd.yml` (chép `config.alloy`), `infra/ansible/roles/app/tasks/main.yml` (thư mục `alloy`), `.env.production.example`, `apps/ai-worker/app/core/telemetry.py` (mới), `apps/ai-worker/app/main.py`, `apps/ai-worker/pyproject.toml`, `apps/api/src/core/logger/logger.module.ts`, `apps/api/src/core/mail/mail.service.ts`.
- Blast radius (từ `codegraph_explore` cho `sdk tracer.ts OTEL_EXPORTER_OTLP_ENDPOINT OTEL_SERVICE_NAME envSchema`):
  - `envSchema` (`apps/api/src/config/env.schema.ts:23`) có 4 caller trong `apps/api/src/config/`; test ở `apps/api/src/config/__tests__/env.schema.spec.ts`.
  - Schema không đổi: `OTEL_EXPORTER_OTLP_ENDPOINT` (`env.schema.ts:68`) vẫn là URL không bắt buộc. Giá trị `http://alloy:4318/v1/traces` đặt trong `environment` của compose, ghi đè giá trị trong Doppler.
  - `tracer.ts` không phải sửa code.
  - `OTEL_EXPORTER_OTLP_HEADERS` không còn cần cho `api` vì token chuyển sang Alloy.
- Dữ liệu cá nhân: log và trace giờ rời khỏi máy sang Grafana Cloud. Kết quả kiểm ở mục Điều chỉnh khi thi công.
- Có đổi hợp đồng API / schema không: **không**. DR cần chủ dự án chốt vì quyết định đưa dữ liệu vận hành ra một dịch vụ bên ngoài, và mục tiêu SLO là cam kết với người dùng. Chủ dự án đã chốt ngày 2026-11-24.

## Câu hỏi đã chốt

Chủ dự án chốt ngày 2026-11-24 ("Chốt như đề xuất"):

1. Đưa log và trace lên Grafana Cloud: **đồng ý**, với điều kiện pha 0 của plan 15 kiểm xong việc che PII trước khi bật đẩy dữ liệu.
2. Mục tiêu SLO: **giữ như mục 7**.
3. Kênh cảnh báo: **email**. DR không đề xuất kênh nào, nên chọn email vì Grafana Alerting và `aws_lightsail_alarm` đều gửi email được mà không cần thêm tích hợp. Đổi sang Slack, Telegram hay Discord sau chỉ cần sửa contact point, không cần DR mới.

## Điều chỉnh khi thi công (2026-11-24)

Các điểm sau khác bản chốt ban đầu. Mỗi điểm có lý do kiểm được.

| Bản chốt                                           | Khi thi công                                                                                                                             | Vì sao                                                                                                                                                                                                                                                                                                     |
| :------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exporter Postgres dùng role `boilerplate_readonly` | Role riêng `ocopify_monitor`, chỉ `pg_monitor`, `CONNECTION LIMIT 3`, do `scripts/deploy.sh` tạo idempotent mỗi lần deploy               | Role chỉ đọc đọc được bảng nghiệp vụ, thừa quyền cho việc đọc thống kê (luật E4). Script `initdb` chỉ chạy khi volume rỗng nên không tạo được role trên máy đang chạy. Đã chạy thử hai lần trên `postgres:16-alpine`: lần hai không lỗi, role đăng nhập được và đọc được `pg_stat_activity`                |
| Ansible chép `config.alloy` lên máy                | CD chép, cùng chỗ với `docker-compose.prod.yml` và `cloudflared/config.yml`; Ansible chỉ tạo thư mục `alloy`                             | Compose và cấu hình Alloy phải đổi cùng lúc. Theo `infra/ansible/roles/app/tasks/main.yml:1`, CD đã là nơi chép file chạy                                                                                                                                                                                  |
| Pha 0 chọn nơi tính span metrics                   | Tính ở Alloy                                                                                                                             | Tên metric và nhãn do `config.alloy` quyết định, nên rule SLO viết sẵn được. Đã chạy Alloy v1.21.3 remote_write vào Prometheus local: ra `traces_spanmetrics_calls_total` và `traces_spanmetrics_duration_seconds_bucket` với nhãn `service_name`, `span_kind`, `status_code`, `http_route`, khớp với rule |
| SLO dùng app SLO của Grafana Cloud                 | Rule burn rate viết tay trong `infra/alloy/rules/ocopify.rules.yaml`, nạp vào Mimir bằng `mimirtool`; `promtool check rules` qua 30 rule | Không phụ thuộc app SLO có trong gói Free hay không, và rule review được trong PR. Mỗi alert có ngưỡng số request tối thiểu, vì traffic MVP thấp: 1 lỗi trên 3 request sẽ báo động giả                                                                                                                     |
| Terraform thêm `aws_lightsail_alarm`               | `aws lightsail put-alarm` một lần, ghi trong runbook                                                                                     | Provider `hashicorp/aws` 5.100.0 (`infra/terraform/.terraform.lock.hcl`) không có resource alarm hay contact method cho Lightsail                                                                                                                                                                          |
| Container `alloy` có healthcheck (luật B5)         | Không có healthcheck; alert `AlloyNotReporting` thay thế                                                                                 | Image `grafana/alloy` không có `curl` hay `wget`. Agent chết thì Mimir báo từ bên ngoài                                                                                                                                                                                                                    |

**Kiểm che PII trước khi bật đẩy dữ liệu:**

- `REDACT_PATHS` của `api` thêm `*.otp`, `*.accountNumber`, `*.bankAccountNumber`, ba tên trường có trong DTO của `packages/shared-types` và `apps/api/src/modules`.
- `MailService` từng ghi nguyên địa chỉ email người nhận vào log (`mail.service.ts`, các dòng `Email sent successfully to [...]`). Nay ghi dạng `tr*****@gmail.com`, có test.
- Span `pg`: auto-instrumentation không bật `enhancedDatabaseReporting`, nên chỉ có câu SQL có tham số, không có giá trị.
- Span `http`: mặc định không ghi header, nên `authorization` và `cookie` không vào trace. Không route nào nhận token qua query string (`@Query('token')` không có trong `apps/api/src`).
- `ai-worker`: log chỉ ghi tên nhà cung cấp và lỗi, không ghi prompt. Nội dung gửi sang `ai-worker` đã qua `pii-sanitizer.ts` ở `api`.

**Chưa kiểm được trên máy thật** (ghi trong `infra/alloy/RUNBOOK.md` mục 1):

- `prometheus.exporter.cadvisor` cần `cgroup: host` trên Linux; Docker Desktop của Mac không cho ra series `container_*`.
- Nhãn `http_route` của `api` phải có dạng mẫu. Phần thử chỉ chạy `ai-worker`, vì `api` cần cả Postgres và Redis.
- RAM của Alloy khi có tải thật. Lúc thử, chưa có tải, Alloy dùng khoảng 65 MB.

## Lệch Figma (nếu có)

Không có. Quyết định thuần hạ tầng.

## Docs đã cập nhật kèm

- [x] `plan/15-giam-sat-grafana-alloy.md`
- [x] `infra/terraform/README.md` (trỏ sang runbook giám sát)
- [x] Khác: `infra/alloy/RUNBOOK.md`
