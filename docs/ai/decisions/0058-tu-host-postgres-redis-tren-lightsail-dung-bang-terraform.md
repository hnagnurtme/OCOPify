---
id: DR-0058
title: Backend production chạy trên một máy AWS Lightsail dựng bằng Terraform, tự host Postgres và Redis, chấp nhận RPO 24 giờ trong giai đoạn MVP, CD vào máy qua Cloudflare Access và đóng cổng 22
status: Đã chốt
date: 2026-11-24
lane: infra
author: Solution Architect / Opus 5.5
scope: infra/terraform, infra/ansible, infra/postgres, docker-compose.prod.yml, scripts/deploy.sh, scripts/backup-db.sh, scripts/restore-db.sh, .github/workflows/cd.yml
---

## Bối cảnh

Dự án có 140 USD credit AWS dùng trong 6 tháng (khoảng 23 USD/tháng). Account AWS là account con trong một AWS Organization; SCP chặn tạo IAM user (`iam:GetLoginProfile` bị explicit deny). Hiện `api` chạy trên một VM cũ (deploy đang tạm dừng qua biến `DEPLOY_VM_ENABLED`, `.github/workflows/cd.yml:93`), Postgres ở Neon, Redis ở Redis Cloud (`docker-compose.prod.yml:2`). `ai-worker` chỉ gọi Gemini API (`apps/ai-worker/pyproject.toml`), không chạy model local, và mới chỉ được build image, chưa deploy. Kế hoạch chi tiết ở [plan/14](../../../plan/14-provisioning-lightsail-terraform.md).

Chủ dự án chốt các đề xuất của plan 14 pha 0 trong phiên 2026-11-24 ("checkout nhánh mới và tiến hành").

## Quyết định

1. Toàn bộ backend (`api`, `ai-worker`, Postgres 16, Redis 7, `cloudflared`) chạy bằng Docker Compose trên **một** instance Lightsail gói 12 USD (2 GB RAM, 2 vCPU, 60 GB SSD), region `ap-southeast-2` (Sydney). Instance, static IP, key pair và firewall khai báo bằng Terraform trong `infra/terraform/`, state lưu trên Cloudflare R2.
2. Backup Postgres bằng `pg_dump -Fc` hằng ngày lên Cloudflare R2, giữ 14 ngày, cộng snapshot tự động của Lightsail. **RPO là 24 giờ.** Đây là ngoại lệ có thời hạn của luật E2 (`docs/rules/10-infra-devops.md:124`), hết hiệu lực khi có khách thanh toán thật; khi đó phải có DR mới chọn PITR (WAL-G lên R2) hoặc DB managed.
3. Firewall Lightsail chỉ mở cổng 22 cho alias `lightsail-connect` (SSH trên trình duyệt của console AWS, phải đăng nhập AWS mới dùng được), cộng dải IP tạm cho lần bootstrap đầu, xóa sau khi Access chạy. Người và GitHub Actions vào SSH qua Cloudflare Tunnel, xác thực bằng Cloudflare Access (service token cho CD). **Đường SSH của mục này đã được thay bởi [DR-0060](0060-ssh-cua-cd-qua-tailscale-thay-cloudflare-access.md) (Tailscale), vì Cloudflare Zero Trust cần phương thức thanh toán.** Phần firewall còn hiệu lực.
4. Cấu hình máy (swap, timezone, SSH, unattended upgrades, Docker, Doppler CLI, rclone, thư mục deploy, script backup và systemd timer, deploy key của CD) do playbook Ansible trong `infra/ansible/` quản lý. Terraform không chạy `user_data`. CD vẫn chỉ lo container.
5. Region là `ap-southeast-2` (Sydney), bundle `small_3_2`. Kiểm ngày 2026-11-24 bằng lệnh đọc và lệnh ghi có tham số cố ý sai (không tạo tài nguyên): SCP `p-dy1f2ln0` của Organization chặn Lightsail ở `ap-southeast-1`, `ap-northeast-1`, `us-east-2`, `us-west-2`; ở `us-east-1` chỉ cho đọc, chặn `CreateInstances`, `ImportKeyPair`, `AllocateStaticIp`. Chỉ `ap-southeast-2` cho cả đọc và ghi. Độ trễ từ Việt Nam khoảng 120–150 ms mỗi lượt, chấp nhận trong MVP; Cloudflare đứng trước nên TLS và tài nguyên tĩnh vẫn ở edge gần người dùng.

## Vì sao

- **Chi phí:** Lightsail 12 USD/tháng đã gồm IPv4, đĩa và 3 TB transfer, 6 tháng là 72 USD. EC2 `t4g.small` cộng EBS và IPv4 khoảng 21 USD/tháng (126 USD/6 tháng). Thêm DB managed (Lightsail DB từ 15 USD/tháng, RDS `db.t4g.micro` khoảng 15–18 USD/tháng) thì vượt 140 USD.
- **RAM đủ:** NestJS khoảng 400 MB, FastAPI khoảng 150 MB, Postgres đã tune khoảng 500 MB, Redis giới hạn 64 MB, OS khoảng 300 MB. Tổng khoảng 1,4 GB trên 2 GB, có thêm 2 GB swap.
- **Kiến trúc x86:** CD đã build `linux/amd64` và ghi rõ arm64 dưới QEMU làm crash node (`.github/workflows/cd.yml:80`). Lightsail chạy x86 nên không phải đổi pipeline.
- **Không cần IAM:** backup dùng token R2 chỉ có quyền trên một bucket, nên SCP chặn IAM user không ảnh hưởng. Lợi thế chính của EC2 là gắn IAM Role cho máy, không còn cần thiết.
- **Terraform:** dựng lại được máy khi mất, cấu hình nằm trong repo để review, và gắn tag `project`/`env` cho mọi tài nguyên (luật G1).
- **Cloudflare Access cho SSH:** CD SSH từ runner GitHub có IP thay đổi (`cd.yml:150-177`). Nếu chỉ mở cổng 22 cho IP cá nhân thì runner bị chặn; mở cho mọi IP thì trái luật F1 và F2. Tunnel đã có sẵn cho `api`.
- **Ansible cho cấu hình máy:** script `user_data` chỉ chạy lần boot đầu; sửa nó sau khi tạo máy không có tác dụng, và bước tay (timer backup, token Doppler, deploy key) dần lệch khỏi repo. Playbook chạy lại được nhiều lần, có `--check --diff` để xem trước.
- **RPO 24 giờ:** giai đoạn MVP chưa có giao dịch thật; WAL-G thêm một tiến trình, thêm RAM và thêm một đường restore phải diễn tập. Đổi lại, ngoại lệ có điều kiện hết hạn rõ ràng.

## Phương án đã loại và vì sao

| Phương án                                              | Vì sao loại                                                                                                            |
| :----------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| Giữ Neon + Redis Cloud, chỉ chạy app trên AWS          | Phải trả hoặc chịu giới hạn gói free của hai bên ngoài credit AWS; chủ dự án muốn gom về một nơi                       |
| Lightsail ở Singapore hoặc `us-east-1`                 | SCP của Organization chặn (`p-dy1f2ln0`, kiểm 2026-11-24); `us-east-1` chỉ cho đọc                                     |
| EC2 `t4g.small` (ARM)                                  | Đắt hơn khoảng 75% (126 so với 72 USD/6 tháng) và phải build image arm64, vốn đã crash dưới QEMU (`cd.yml:80`)         |
| EC2 `t3.small` (x86)                                   | Khoảng 24 USD/tháng, vượt ngân sách 6 tháng                                                                            |
| Lightsail Managed Database hoặc RDS                    | Từ 15 USD/tháng riêng phần DB; cộng máy app thì vượt 140 USD                                                           |
| Lightsail gói 4 GB (24 USD)                            | 144 USD/6 tháng, vượt ngân sách; nâng gói sau qua snapshot khi cần                                                     |
| Backup lên AWS S3 bằng IAM user                        | SCP chặn tạo IAM user; Lightsail không gắn được IAM Role                                                               |
| WAL-G lên R2 để có PITR ngay                           | Thêm độ phức tạp và RAM khi chưa có giao dịch thật; để dành cho DR sau                                                 |
| Mở cổng 22 cho mọi IP, chỉ cho phép key, có `fail2ban` | Trái luật F1 và F2; bề mặt tấn công thừa khi Tunnel đã có                                                              |
| Mở cổng 22 cho dải IP của GitHub Actions               | Dải IP rất lớn và đổi thường xuyên; thực tế gần như mở cho mọi IP                                                      |
| Cấu hình máy bằng script `user_data` của Lightsail     | Chỉ chạy một lần lúc boot; Terraform phải bỏ qua thay đổi của nó, nên cấu hình máy lệch khỏi repo sau lần sửa đầu tiên |
| Tạo máy bằng tay trên console                          | Không dựng lại được khi mất máy, không review được, dễ quên tag                                                        |

## Phạm vi ảnh hưởng

- File chạm: `infra/terraform/**` (mới), `infra/ansible/**` (mới), `infra/postgres/initdb/**` (mới), `docker-compose.prod.yml`, `scripts/deploy.sh`, `scripts/backup-db.sh` (mới), `scripts/restore-db.sh` (mới), `.github/workflows/cd.yml`, `.gitignore`.
- Blast radius (từ `codegraph_explore` cho `DATABASE_URL REDIS_URL envSchema`): `envSchema` (`apps/api/src/config/env.schema.ts:23`) có 4 caller trong `apps/api/src/config/`. Schema không đổi: `DATABASE_URL`, `MIGRATION_DATABASE_URL` và `REDIS_URL` vẫn là URL, chỉ đổi giá trị trong Doppler sang `postgres:5432` và `redis:6379`. Luật `DATABASE_URL` khác `MIGRATION_DATABASE_URL` (`env.schema.ts:178`) vẫn giữ: app nối bằng `boilerplate_app`, migration nối bằng superuser `postgres`.
- Mật khẩu role: `migrate.ts:50` chỉ đồng bộ mật khẩu `boilerplate_app` ngoài production, và `00-roles.sql` tạo role với mật khẩu cố định khi role chưa có. Vì vậy Postgres tự host phải tạo ba role với mật khẩu lấy từ Doppler **trước** lần migration đầu, qua script trong `/docker-entrypoint-initdb.d/`.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma (nếu có)

Không có. Quyết định thuần hạ tầng.

## Docs đã cập nhật kèm

- [x] `plan/14-provisioning-lightsail-terraform.md`
- [x] Khác: `infra/terraform/README.md` (runbook dựng máy, nâng gói, restore)
