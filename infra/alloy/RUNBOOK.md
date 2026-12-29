# Runbook giám sát production

> Theo [DR-0059](../../docs/ai/decisions/0059-giam-sat-bang-grafana-alloy-va-grafana-cloud.md) và [plan 15](../../plan/15-giam-sat-grafana-alloy.md). Luật D3, D4 ở [docs/rules/10-infra-devops.md](../../docs/rules/10-infra-devops.md).

Mỗi cảnh báo trong [`rules/ocopify.rules.yaml`](rules/ocopify.rules.yaml) (Mimir) và [`rules/ocopify-logs.rules.yaml`](rules/ocopify-logs.rules.yaml) (Loki) có `runbook_url` trỏ vào một mục dưới đây. Thêm cảnh báo thì thêm mục ở đây trong cùng commit.

Mọi lệnh trên máy chạy trong `~/ocopify`, SSH qua Cloudflare Access (DR-0058):

```bash
alias dc='docker compose -f docker-compose.prod.yml --env-file .env.production'
```

---

## 1. Dựng lần đầu

Làm theo thứ tự. Bước 1–5 làm tay một lần.

1. **Grafana Cloud stack.** Tạo stack ở region gần Sydney nhất. Ghi lại giới hạn hiện tại của gói Free (số active series, GB log và GB trace mỗi tháng, số ngày lưu).
2. **Token ghi dữ liệu.** _Administration → Cloud access policies_: tạo policy chỉ có `metrics:write`, `logs:write`, `traces:write`, rồi tạo token. Thêm vào Doppler `prod`:
   - `GRAFANA_CLOUD_PROM_URL`, `GRAFANA_CLOUD_PROM_USER`: ô Prometheus của stack (URL kết thúc bằng `/api/prom/push`).
   - `GRAFANA_CLOUD_LOKI_URL`, `GRAFANA_CLOUD_LOKI_USER`: ô Loki (URL kết thúc bằng `/loki/api/v1/push`).
   - `GRAFANA_CLOUD_OTLP_URL`, `GRAFANA_CLOUD_OTLP_USER`: ô OpenTelemetry (URL kết thúc bằng `/otlp`).
   - `GRAFANA_CLOUD_TOKEN`: token vừa tạo.
   - `MONITOR_DB_PASSWORD`: `openssl rand -hex 24`.
   - Xoá `OTEL_EXPORTER_OTLP_HEADERS` và `OTEL_EXPORTER_OTLP_ENDPOINT` cũ. Compose đã đặt hai giá trị OTel trỏ về Alloy; giữ header cũ thì token Grafana Cloud vẫn lọt vào container `api`.
3. **Application Observability.** Bật, nhưng **tắt** _metrics generation_ phía Grafana Cloud. Alloy đã tính span metrics (DR-0059 mục 6); bật cả hai thì mỗi request bị đếm hai lần.
4. **Kênh cảnh báo.** _Alerting → Contact points_: tạo contact point email cho Alertmanager của Grafana Cloud (Mimir), gửi thử một thông báo. Notification policy: `severity=page` gửi ngay, `severity=ticket` gom theo nhóm 4 giờ.
5. **Rule.** Tạo token thứ hai chỉ có `rules:read`, `rules:write` (không lưu vào Doppler; máy không cần), rồi nạp rule như ghi ở đầu `rules/ocopify.rules.yaml` (Mimir) và `rules/ocopify-logs.rules.yaml` (Loki, dùng `lokitool`).
6. **Dashboard.** _Dashboards → Import_: tải [`dashboards/ocopify-overview.json`](dashboards/ocopify-overview.json), chọn data source Prometheus và Loki của stack.
7. **Synthetic Monitoring.** Tạo HTTP check `https://<api-domain>/healthz`, mỗi 1 phút, 2 probe ở châu Á. Cảnh báo khi cả hai probe lỗi 3 lần liên tiếp. Check này chạy ngoài AWS, nên vẫn báo được khi cả máy chết.
8. **Lightsail alarm.** Provider Terraform `hashicorp/aws` 5.100.0 không có resource cho alarm của Lightsail, nên tạo bằng CLI một lần:

   ```bash
   aws lightsail create-contact-method --protocol Email --contact-endpoint <email> \
     --region ap-southeast-2 --profile <sso-profile>
   ```

   Bấm link xác nhận trong email, rồi:

   ```bash
   aws lightsail put-alarm --alarm-name ocopify-prod-status-check \
     --monitored-resource-name ocopify-prod --metric-name StatusCheckFailed \
     --comparison-operator GreaterThanOrEqualToThreshold --threshold 1 \
     --evaluation-periods 2 --datapoints-to-alarm 2 --treat-missing-data breaching \
     --contact-protocols Email --notification-triggers ALARM OK --notification-enabled \
     --region ap-southeast-2 --profile <sso-profile>
   ```

9. **Backup.** `BACKUP_HEALTHCHECK_URL` phải có trong Doppler `prod`. Trên healthchecks.io đặt _period_ 1 ngày, _grace_ 2 giờ, gửi về cùng email.
10. **Deploy.** Chạy lại Ansible (`ansible-playbook site.yml`) để tạo thư mục `~/ocopify/alloy`, rồi deploy bình thường. `deploy.sh` tạo role `ocopify_monitor` và khởi động `alloy`.

### Kiểm sau lần deploy đầu

- `docker stats ocopify-alloy --no-stream`: RAM dưới 192 MB. Xem lại sau 24 giờ.
- _Explore → Prometheus_: `up{env="prod"}` có các job `unix`, `postgres`, `redis`, `self`, `cadvisor`.
- `count({env="prod"})`: số series đang hoạt động, so với giới hạn gói Free. Trên 50% giới hạn thì thêm rule `drop` trong `prometheus.relabel` của `config.alloy`.
- `traces_spanmetrics_calls_total{service_name="api"}`: nhãn `http_route` phải là mẫu (`/api/v1/orders/:orderCode`), **không** được là URL thật có mã đơn. Nếu thấy URL thật, gỡ dimension `http.route` khỏi `otelcol.connector.spanmetrics` ngay để không bùng nổ series, rồi sửa `tracer.ts`.
- _Explore → Loki_: `{service="api"} | level="error"` có dữ liệu, và mở được trace từ `traceId`.
- _Application Observability_: thấy `api` và `ai-worker`; service map có cạnh `api` → `ai-worker`, `postgres`, `redis`.

---

## 2. Cảnh báo

Mỗi mục: ý nghĩa, xem ở đâu, xử lý, khi nào leo thang. "Leo thang" ở MVP nghĩa là báo chủ dự án và ghi lại sự cố.

### ApiAvailabilityBurn

**Ý nghĩa:** `api` trả 5xx nhiều hơn mức SLO 99,5% cho phép. `Fast` (page): với tốc độ này, ngân sách lỗi 28 ngày hết trong khoảng 2 ngày. `Slow` (ticket): hết trong khoảng 5 ngày.

**Xem:** dashboard _OCOPify overview_ hàng RED; Loki `{service="api"} | level="error"`; Tempo lọc `service.name="api" && status=error`.

**Xử lý:**

1. Lỗi bắt đầu đúng lúc deploy? `cat .last-deployed-tag`, so với giờ bắt đầu lỗi. Nếu đúng, rollback: `TAG=<tag trước> IMAGE_REPO=<repo> ./deploy.sh`.
2. Lỗi tập trung ở một route? Mở trace lỗi, xem span con nào đỏ (`pg`, `ioredis`, `ai-worker`, HTTP ra ngoài).
3. Lỗi ở Postgres hoặc Redis: xem mục [PostgresDown](#postgresdown), [RedisDown](#redisdown).
4. Lỗi ở dịch vụ ngoài (R2, SMTP, cổng thanh toán): xem trang trạng thái của họ; không có gì để sửa trên máy.

**Leo thang:** `Fast` kéo dài quá 30 phút, hoặc lỗi ở luồng thanh toán.

### CheckoutLatencyBurn

**Ý nghĩa:** hơn 5% request checkout và đơn hàng chậm hơn 800 ms. Ngưỡng đã tính 120–150 ms mạng từ Việt Nam sang Sydney.

**Xem:** dashboard hàng latency; Tempo lọc `service.name="api" && span.http.route=~"/api/v1/(checkout|orders).*" && duration>800ms`.

**Xử lý:**

1. Trong trace chậm, span nào chiếm thời gian: `pg` (câu SQL), HTTP ra ngoài, hay chính handler.
2. Postgres chậm: `dc exec postgres psql -U postgres -d ocopify -c "select pid, now()-query_start as t, state, left(query,120) from pg_stat_activity where state<>'idle' order by t desc"`.
3. Máy thiếu RAM (swap cao trên dashboard): xem [ContainerOomKilled](#containeroomkilled).

**Leo thang:** `Fast` kéo dài quá 1 giờ.

### AiWorkerAvailabilityBurn

**Ý nghĩa:** `ai-worker` trả 5xx nhiều hơn mức SLO 99%.

**Xem:** Loki `{service="ai-worker"} | level="error"`; Tempo `service.name="ai-worker"`. Span `httpx` cho biết lỗi ở Gemini hay Groq.

**Xử lý:**

1. Lỗi `429` hoặc `quota` từ Gemini hoặc Groq: hết hạn mức (luật G2). Kiểm trên console của nhà cung cấp.
2. Lỗi `401` hoặc `403`: key sai hoặc bị thu hồi. Kiểm `GEMINI_API_KEY`, `GROQ_API_KEY` trong Doppler.
3. Lỗi trong code: rollback như ở [ApiAvailabilityBurn](#apiavailabilityburn).

**Leo thang:** kéo dài quá 2 giờ.

### DiskAlmostFull

**Ý nghĩa:** ổ `/` đã dùng trên 80%. Đầy đĩa thì Postgres dừng ghi.

**Xem:** `df -h /`, `docker system df`, `sudo du -sh /var/lib/docker/volumes/*`.

**Xử lý:**

1. Image cũ: `docker image prune -a -f --filter "until=168h"` (deploy.sh giữ 3 tag gần nhất).
2. Log Docker: mỗi container tối đa 150 MB (`x-logging`), không nên là nguyên nhân.
3. `pg-data` lớn dần: kiểm bảng nào phình (`pg_total_relation_size`), cân nhắc `VACUUM FULL` vào giờ thấp điểm.
4. Không giải phóng được: nâng gói Lightsail qua snapshot (`infra/terraform/README.md`).

**Leo thang:** trên 90%.

### ContainerRestarting

**Ý nghĩa:** một container khởi động lại hơn 3 lần trong 15 phút.

**Xem:** `dc ps`, `dc logs --tail=200 <service>`, `docker inspect <container> --format '{{.State.ExitCode}} {{.State.OOMKilled}}'`.

**Xử lý:**

1. `OOMKilled=true`: xem [ContainerOomKilled](#containeroomkilled).
2. Healthcheck fail liên tục: lỗi khởi động (env thiếu, migration hỏng). Rollback.
3. `alloy` restart: thường do cấu hình hoặc secret Grafana Cloud sai. `dc logs alloy`.

**Leo thang:** `api` hoặc `postgres` restart.

### ContainerOomKilled

**Ý nghĩa:** một container bị kernel kill vì vượt `mem_limit`.

**Xem:** dashboard hàng RAM container; `free -m`.

**Xử lý:**

1. `alloy` bị kill: giảm tải trước, tắt `prometheus.exporter.cadvisor` trong `config.alloy`, deploy lại.
2. `postgres` hoặc `api` bị kill: máy 2 GB đã sát giới hạn (DR-0058). Nâng gói Lightsail qua snapshot.

**Leo thang:** luôn leo thang nếu là `postgres`.

### PostgresDown

**Ý nghĩa:** Alloy không kết nối được Postgres trong 2 phút. Có thể Postgres chết, hoặc chỉ role `ocopify_monitor` lỗi.

**Xem:** `dc ps postgres`, `dc logs --tail=100 postgres`, và `/readyz` của `api`.

**Xử lý:**

1. `/readyz` vẫn ổn: lỗi chỉ ở role giám sát. Kiểm `MONITOR_DB_PASSWORD` trong Doppler, chạy lại `deploy.sh` (bước tạo role là idempotent).
2. Postgres chết: `dc up -d postgres`, xem log. Đĩa đầy thì xử lý [DiskAlmostFull](#diskalmostfull) trước.
3. Dữ liệu hỏng: restore theo `infra/terraform/README.md`.

**Leo thang:** luôn leo thang khi `/readyz` cũng lỗi.

### RedisDown

**Ý nghĩa:** Alloy không kết nối được Redis trong 2 phút. BullMQ và cache ngừng hoạt động.

**Xử lý:** `dc up -d redis`, `dc logs --tail=100 redis`. Redis báo `OOM command not allowed` thì hàng đợi đầy (`noeviction`, 64 MB): tìm job kẹt trước khi tăng `maxmemory`.

**Leo thang:** kéo dài quá 15 phút.

### AlloyNotReporting

**Ý nghĩa:** Grafana Cloud không nhận metrics từ máy trong 10 phút. Có thể Alloy chết, Docker chết, hoặc cả máy chết.

**Xem:** Synthetic Monitoring `/healthz` có đỏ không; email Lightsail alarm.

**Xử lý:**

1. `/healthz` vẫn xanh: chỉ Alloy lỗi. `dc ps alloy`, `dc logs --tail=100 alloy`. Lỗi `401` là token Grafana Cloud hết hạn hoặc sai.
2. `/healthz` đỏ: máy hoặc tunnel chết. Vào console Lightsail, xem trạng thái instance, khởi động lại nếu cần.

**Leo thang:** khi `/healthz` cũng đỏ.

### RealtimeListenerDown

**Ý nghĩa:** `api` mất phiên `LISTEN order_events` với Postgres quá 2 phút (DR-0069). Luồng SSE vẫn mở nhưng không có tín hiệu nào, nên trang đang mở không tự cập nhật; web chỉ còn hỏi lại mỗi 60 giây ở simulator và chuông thông báo. Đặt hàng và thanh toán không bị ảnh hưởng.

**Xem:** Loki `{service="api"} |= "Order event listener disconnected"` (lỗi và `delayMs` của lần thử kế), `{service="api"} |= "Order stream metrics"` (mỗi phút: `openStreams`, `eventsPerMinute`, `listenerReconnects`, `listenerDownSeconds`). Số backend đang nghe:

```bash
dc exec postgres psql -U postgres -d ocopify -Atc "select count(*) from pg_stat_activity where application_name='api-listen'"
```

**Xử lý:**

1. `/readyz` đỏ hoặc có cảnh báo [PostgresDown](#postgresdown): xử lý Postgres trước. Listener tự nối lại (tối đa 30 giây một lần) và gửi `resync` cho mọi trang.
2. Postgres khỏe mà vẫn mất: xem lỗi trong log. Hết `max_connections` thì tìm ai giữ kết nối trong `pg_stat_activity`. Sau đó `dc restart api`.
3. Không sửa được ngay: [tắt realtime](#tắt-nhanh-realtime) để web về đúng nhịp hỏi lại cũ.

**Leo thang:** kéo dài quá 30 phút.

### Backup trễ (healthchecks.io)

**Ý nghĩa:** `backup-db.sh` không ping `BACKUP_HEALTHCHECK_URL` trong hơn 26 giờ.

**Xử lý:** `systemctl status ocopify-backup.service`, `journalctl -u ocopify-backup.service -n 100`. Chạy tay: `sudo systemctl start ocopify-backup.service`.

**Leo thang:** trễ hơn 48 giờ (vượt RPO 24 giờ của DR-0058).

### Synthetic check `/healthz` lỗi

**Ý nghĩa:** người dùng không vào được `api` qua Cloudflare.

**Xử lý:** như bước 2 của [AlloyNotReporting](#alloynotreporting). Máy vẫn sống thì kiểm tunnel: `dc logs --tail=100 cloudflared`.

**Leo thang:** luôn leo thang.

---

## 3. Phát hành realtime đơn hàng (DR-0069)

Web lên khi merge vào `main`, API chỉ lên khi đẩy tag. Đẩy tag ngay sau khi merge: trong lúc chờ, web nhận 404 và chạy như trước.

### Kiểm SSE qua Cloudflare Tunnel (làm ngay sau khi API lên)

Chưa ai kiểm đường này trên tunnel thật; Quick Tunnel không hỗ trợ SSE nên không thử trước được. Cần một tài khoản khách và một đơn thử của tài khoản đó.

```bash
API=https://<api-domain>
read -r -p 'Email: ' EMAIL; read -r -s -p 'Password: ' PASS; echo
TOKEN=$(printf '{"email":"%s","password":"%s"}' "$EMAIL" "$PASS" |
  curl -s "$API/api/v1/auth/login" -H 'content-type: application/json' --data-binary @- |
  jq -r .data.accessToken)
curl -N -sS -i "$API/api/v1/realtime/orders" -H "authorization: Bearer $TOKEN" |
  while IFS= read -r line; do printf '%s %s\n' "$(date +%T)" "$line"; done
```

Để chạy **ít nhất 5 phút**. Đạt khi đủ cả bốn:

1. Header về ngay: `200`, `content-type: text/event-stream`.
2. Dòng `: ping` tới đều mỗi 25 giây, từng dòng một, không dồn thành cục.
3. Trong lúc đó, hủy hoặc xác nhận đơn thử ở cửa sổ khác: dòng `data: {"type":"order.changed",…}` hiện trong khoảng 2 giây.
4. Luồng không bị cắt trước phút thứ 15. Ở phút 15 token hết hạn và máy chủ đóng luồng, đó là đúng.

Không đạt thì tắt như dưới, ghi lại hiện tượng vào [DR-0069](../../docs/ai/decisions/0069-trang-thai-don-hang-realtime-bang-sse.md), rồi xét WebSocket.

### Tắt nhanh realtime

`REALTIME_ENABLED=false`: endpoint trả 503, `api` không mở `LISTEN`, web về hỏi lại định kỳ như trước. Trang đang mở tự thử lại sau khoảng 5 phút khi bật lại.

1. Thêm `REALTIME_ENABLED=false` vào Doppler `prod` (để lần deploy sau không bật lại).
2. Áp dụng ngay trên máy, không đợi deploy:

   ```bash
   echo "REALTIME_ENABLED='false'" >> .env.production
   dc up -d api
   ```

3. Kiểm: `dc logs --since=2m api | grep realtime/orders` thấy `503`, và lệnh đếm `api-listen` ở [RealtimeListenerDown](#realtimelistenerdown) trả `0`.

Bật lại: xóa biến trong Doppler và dòng trong `.env.production`, rồi `dc up -d api`.
