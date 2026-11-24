# Plan 14: Dựng hạ tầng production trên AWS Lightsail bằng Terraform

> **Trạng thái:** đề xuất, chưa thi công.
>
> **Ngày:** 2026-11-24. **Luật áp dụng:** [docs/rules/10-infra-devops.md](../docs/rules/10-infra-devops.md).
> **Ngân sách:** 140 USD credit AWS trong 6 tháng (khoảng 23 USD/tháng).
> **Tài khoản AWS:** account con trong một AWS Organization, đăng nhập qua SSO role `AccountFullAccessRole`. SCP chặn tạo IAM user.

---

## 1. Mục tiêu và phạm vi

Một máy Lightsail chạy toàn bộ backend bằng Docker Compose:

| Thành phần      | Hiện tại                     | Sau plan                              |
| --------------- | ---------------------------- | ------------------------------------- |
| `api`           | VM cũ (đang tạm dừng deploy) | Lightsail                             |
| `ai-worker`     | Chỉ build image, chưa deploy | Lightsail                             |
| Postgres        | Neon                         | `postgres:16-alpine` tự host trên máy |
| Redis           | Redis Cloud                  | `redis:7-alpine` tự host trên máy     |
| TLS, ingress    | Cloudflare Tunnel            | Giữ nguyên                            |
| Secret          | Doppler                      | Giữ nguyên                            |
| Image           | GHCR, `linux/amd64`          | Giữ nguyên                            |
| Backup DB       | Neon tự lo                   | `pg_dump` hằng ngày lên Cloudflare R2 |
| Terraform state | Không có                     | Bucket R2 riêng                       |

**Ngoài phạm vi:** web và mobile, multi-AZ, auto scaling, load balancer, quản lý DNS Cloudflare bằng Terraform.

**Máy:** Lightsail bundle 12 USD (2 GB RAM, 2 vCPU, 60 GB SSD, 3 TB transfer, x86), region `ap-southeast-2` (Sydney; SCP chỉ cho tạo Lightsail ở region này, DR-0058 mục 5). Tổng 6 tháng khoảng 72 USD máy cộng 10–15 USD snapshot.

---

## 2. Thứ tự và lý do

| Pha | Nội dung                                      | Chặn bởi            |
| --- | --------------------------------------------- | ------------------- |
| 0   | Chốt quyết định, kiểm SCP                     | Không               |
| 1   | Chuẩn bị ngoài repo: R2, SSH key, SSO profile | Pha 0               |
| 2   | Viết Terraform trong `infra/terraform/`       | Pha 0               |
| 3   | `terraform apply`, kiểm máy                   | Pha 1, 2            |
| 4   | Sửa compose và `deploy.sh` cho stack mới      | Pha 0 (song song 2) |
| 5   | Backup lên R2 và diễn tập restore             | Pha 3, 4            |
| 6   | Chuyển dữ liệu từ Neon, nối CD, mở lại deploy | Pha 5               |

Pha 2 và pha 4 sửa file khác nhau nên làm song song được.

---

## 3. Pha 0: chốt quyết định

### 0a. Decision Record

Viết DR (dùng skill `dr`) cho các quyết định sau:

1. **Bỏ Neon và Redis Cloud, tự host trên Lightsail.** Lý do: gộp chi phí vào credit AWS, một máy dễ vận hành.
2. **Luật E2 (point-in-time recovery).** Backup `pg_dump` hằng ngày không đáp ứng E2: có thể mất tối đa 24 giờ dữ liệu. Chọn một:
   - (a) Chấp nhận RPO 24 giờ trong giai đoạn MVP, ghi rõ ngoại lệ trong DR.
   - (b) Thêm WAL-G đẩy WAL lên R2 để có PITR. Phức tạp hơn và tốn RAM hơn.
   - Đề xuất: (a), xem lại khi có khách thật.
3. **Cách CD vào máy qua SSH.** Workflow `cd.yml` hiện SSH từ GitHub runner vào VM. Nếu firewall chỉ mở SSH cho IP cá nhân thì runner bị chặn. Chọn một:
   - (a) SSH qua Cloudflare Tunnel + Cloudflare Access service token. Đóng hẳn cổng 22. Runner dùng `cloudflared access ssh`.
   - (b) Mở cổng 22 cho mọi IP, chỉ cho phép key, có `fail2ban`.
   - Đề xuất: (a). Đúng luật F1 và F2.

### 0b. Kiểm SCP

Region `ap-southeast-2` (đã kiểm 2026-11-24: Lightsail ở Singapore bị SCP chặn, `us-east-1` chỉ cho đọc):

- Vào Lightsail, bấm _Create instance_ đến bước cuối, không tạo. Không có lỗi `explicit deny` là được.
- Chạy `aws lightsail get-bundles --region ap-southeast-2 --profile <sso-profile>`. Ghi lại `bundleId` của gói 12 USD.
- Chạy `aws lightsail get-blueprints --region ap-southeast-2` và ghi lại `blueprintId` của Ubuntu 24.04.

Nếu Lightsail bị chặn: dừng plan, hỏi người quản lý Organization.

---

## 4. Pha 1: chuẩn bị ngoài repo

Người làm: chủ dự án, thao tác tay.

1. **SSO profile:** `aws configure sso`, đặt tên profile, ví dụ `ocopify-prod`.
2. **SSH key:** `ssh-keygen -t ed25519 -f ~/.ssh/ocopify-prod`. Private key không rời máy cá nhân; bản cho CD lưu trong GitHub secret `VM_SSH_KEY`.
3. **R2:**
   - Bucket `ocopify-tfstate` (private, bật object versioning nếu có).
   - Bucket `ocopify-db-backup` (private, lifecycle tự xóa object sau 14 ngày).
   - Hai API token riêng, mỗi token chỉ có quyền _Object Read & Write_ trên đúng một bucket.
4. **Doppler (config `prod`):** thêm `R2_BACKUP_ACCESS_KEY_ID`, `R2_BACKUP_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `POSTGRES_PASSWORD`. Sửa `DATABASE_URL` và `REDIS_URL` trỏ vào service nội bộ (`postgres:5432`, `redis:6379`) ở pha 6, không sửa sớm.

---

## 5. Pha 2: Terraform

Thư mục mới `infra/terraform/`:

| File                  | Nội dung                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `versions.tf`         | Terraform `>= 1.6`, provider `hashicorp/aws ~> 5.0`, backend `s3` trỏ R2                                             |
| `providers.tf`        | `region = "ap-southeast-2"`, `profile = var.aws_profile`, `default_tags` gồm `project=ocopify`, `env=prod` (luật G1) |
| `variables.tf`        | `aws_profile`, `ssh_public_key_path`, `bundle_id`, `blueprint_id`, `ssh_cidrs` (rỗng nếu chọn 0a-3a)                 |
| `main.tf`             | key pair, instance, static IP, attachment, public ports                                                              |
| `outputs.tf`          | `static_ip`, `instance_name`                                                                                         |
| `backend.hcl.example` | Mẫu `access_key`/`secret_key` cho state R2                                                                           |
| `README.md`           | Cách chạy `init`, `plan`, `apply`, và cách nâng gói thủ công                                                         |

Resource:

- `aws_lightsail_key_pair` dùng public key có sẵn.
- `aws_lightsail_instance`: `ip_address_type = "dualstack"`, `add_on` AutoSnapshot lúc `19:00` UTC, `lifecycle { prevent_destroy = true }`. Không dùng `user_data`.
- `aws_lightsail_static_ip` + `aws_lightsail_static_ip_attachment`.
- `aws_lightsail_instance_public_ports`: chỉ cổng 22 cho `ssh_cidrs`. Nếu `ssh_cidrs` rỗng thì không mở cổng nào. Không có rule IPv6.

**Rủi ro:** đổi `bundle_id`, `blueprint_id` hoặc `availability_zone` buộc Terraform tạo lại máy, mất Postgres. `prevent_destroy` chặn việc này. Nâng gói làm theo README: snapshot, tạo máy mới từ snapshot, `terraform import`.

`.gitignore` thêm: `infra/terraform/.terraform/`, `backend.hcl`, `*.tfvars`, `*.tfstate*`.

Cấu hình máy nằm ở `infra/ansible/` (DR-0058 mục 4), không ở `user_data`:

| Role      | Nội dung                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------- |
| `base`    | gói nền, timezone, `unattended-upgrades`, swap 2 GB, `vm.swappiness`, SSH chỉ key, `fail2ban`                 |
| `docker`  | repo apt của Docker, Docker Engine + compose plugin, log rotation, user `ubuntu` vào nhóm `docker`            |
| `doppler` | Doppler CLI, token service lấy từ biến môi trường `DOPPLER_SERVICE_TOKEN` của người chạy                      |
| `app`     | thư mục deploy, `postgres/initdb/10-roles.sh`, script backup/restore, systemd timer backup, deploy key của CD |

Lần chạy đầu đi qua IP tĩnh (`-e bootstrap_ip=...`), các lần sau qua Cloudflare Access.

CI thêm job `infra`: `terraform fmt -check`, `terraform validate`, `shellcheck`, `ansible-playbook --syntax-check`, `docker compose config`. CI không `apply` và không chạy playbook vào máy.

---

## 6. Pha 3: apply và kiểm máy

1. `terraform init -backend-config=backend.hcl`
2. `terraform plan`, đọc kỹ: chỉ có `create`, không có `destroy`.
3. `terraform apply`.
4. Tạo tay 3 metric alarm (provider chưa hỗ trợ), gửi email:
   - Burst capacity percentage `< 20%` trong 30 phút.
   - CPU utilization `> 80%` trong 15 phút.
   - Status check failed `>= 1` trong 5 phút.
5. SSH vào máy, kiểm: `docker version`, `docker compose version`, `free -h` (swap 2.0Gi), `systemctl status unattended-upgrades`, `doppler --version`.

---

## 7. Pha 4: compose và deploy script

### 4a. `docker-compose.prod.yml`

Thêm service, tất cả chỉ trong `internal-net`, không `ports`:

- `postgres`: `postgres:16-alpine` pin digest (B3), volume `pg-data`, tham số `shared_buffers=256MB`, `effective_cache_size=768MB`, `work_mem=4MB`, `maintenance_work_mem=64MB`, `max_connections=50`, `mem_limit: 600m`, healthcheck `pg_isready`. Mount `apps/api/src/core/database/sql/00-roles.sql` vào `/docker-entrypoint-initdb.d/` nếu migration chưa tạo role (kiểm trước).
- `redis`: `redis:7-alpine` pin digest, `--appendonly yes --maxmemory 64mb --maxmemory-policy noeviction`, volume `redis-data`, healthcheck `redis-cli ping`.
- `ai-worker`: image `${IMAGE_REGISTRY}/${IMAGE_REPO}/ai-worker:${TAG}`, `expose: 8000`, env từ `.env.production`, healthcheck `/healthz`.
- `api`: thêm `depends_on` postgres và redis với `condition: service_healthy`.
- Mọi service có `logging` giới hạn như `api`.

Giữ comment đầu file đúng thực tế (bỏ dòng "Postgres (Neon) and Redis (Redis Cloud) are managed services").

### 4b. `scripts/deploy.sh`

- Pull cả `api` và `ai-worker`.
- Trước migration: `up -d postgres redis`, chờ healthy. Hiện migration chạy `--no-deps` nên sẽ lỗi nếu DB chưa chạy.
- `prune_old_images` xử lý cả repo `ai-worker`.
- Kiểm health cả `ocopify-ai-worker`.
- Rollback đổi `TAG` cho cả hai service.
- Sửa comment "8 GB disk" thành dung lượng thật.

### 4c. `.github/workflows/cd.yml`

- Đổi tên job `deploy-api` thành `deploy-backend`.
- Nếu chọn 0a-3a: cài `cloudflared`, cấu hình SSH qua Access service token (secret `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET`).
- Cập nhật secret `VM_HOST`, `VM_USER=ubuntu`, `VM_KNOWN_HOSTS` cho máy mới.

---

## 8. Pha 5: backup và restore (luật E1)

- `scripts/backup-db.sh`: `docker compose exec -T postgres pg_dump -Fc` → `rclone rcat` lên `r2:ocopify-db-backup/YYYY/MM/DD/ocopify-<timestamp>.dump`. Lỗi thì exit khác 0.
- Chạy bằng systemd timer hằng ngày lúc 02:30 giờ Việt Nam (sau snapshot). Không dùng cron để có log trong `journalctl`.
- Cảnh báo khi backup lỗi: ping một healthcheck URL (ví dụ healthchecks.io) sau khi thành công; dịch vụ đó báo khi quá 26 giờ không có ping.
- `scripts/restore-db.sh`: tải bản mới nhất, `pg_restore` vào một container Postgres tạm, đếm số bảng và số dòng vài bảng chính.
- **Diễn tập restore** một lần trước pha 6, ghi kết quả vào runbook. Lặp lại mỗi tháng.

---

## 9. Pha 6: chuyển dữ liệu và mở deploy

1. Bật chế độ bảo trì hoặc báo trước giờ dừng.
2. `pg_dump` từ Neon → `pg_restore` vào Postgres trên Lightsail. So số dòng các bảng chính.
3. Đổi `DATABASE_URL`, `REDIS_URL` trong Doppler.
4. Chạy deploy tay một lần qua `workflow_dispatch`.
5. Kiểm `https://api.trunganh.tech/healthz`, `/readyz`, đăng nhập, một luồng đặt hàng.
6. `gh variable set DEPLOY_VM_ENABLED --body true`.
7. Giữ Neon và Redis Cloud thêm 7 ngày làm đường lui, sau đó xóa.

---

## 10. Definition of Done

- `terraform plan` sau khi apply báo `No changes`.
- Firewall Lightsail không mở cổng nào ngoài 22 cho IP được phép (hoặc không cổng nào nếu chọn Cloudflare Access).
- Push lên `main` deploy được cả `api` và `ai-worker`, healthcheck xanh.
- Có ít nhất một bản backup trên R2 và một lần restore thành công được ghi lại.
- 3 alarm Lightsail đã tạo và email đã xác nhận.
- DR của pha 0 đã ở trạng thái đã chốt.
- Budget: chi phí dự kiến dưới 20 USD/tháng.
