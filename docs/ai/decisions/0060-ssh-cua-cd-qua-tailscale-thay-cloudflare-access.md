---
id: DR-0060
title: CD và người vận hành SSH vào máy Lightsail qua Tailscale thay cho Cloudflare Access; bỏ route SSH khỏi Cloudflare Tunnel
status: Đã chốt
date: 2026-11-24
lane: infra
author: Solution Architect / Opus 5.5
scope: .github/workflows/cd.yml, cloudflared/config.yml, docker-compose.prod.yml, infra/ansible, infra/terraform, infra/alloy/RUNBOOK.md
---

## Bối cảnh

DR-0058 mục 3 cho CD và người vận hành SSH vào máy qua Cloudflare Tunnel, xác thực bằng Cloudflare Access, để đóng cổng 22. Khi bật deploy lần đầu (2026-11-24), job deploy của CD lỗi `dial tcp 56.10.147.172:443: connect: connection timed out`. Điều tra trong phiên này cho thấy ba việc:

- Bản ghi DNS `ssh.trunganh.tech` trỏ vào IP của máy VM cũ, không trỏ vào tunnel `ocopify` (`c6fad6c1-ee51-4f90-81c6-a643da85e0f1`). Phép thử HTTPS trả `522` sau 20 giây.
- Sau khi trỏ lại DNS vào tunnel, `ssh.trunganh.tech` trả `200` mà không chuyển sang trang đăng nhập. Nghĩa là chưa có ứng dụng Access nào. Ai có `cloudflared` cũng chạm được `sshd` của máy production.
- Tạo ứng dụng Access và service token cần bật Cloudflare Zero Trust, mà Zero Trust (kể cả gói miễn phí) bắt khai báo phương thức thanh toán. Chủ dự án không có phương thức thanh toán.

## Quyết định

1. **Đường SSH:** máy Lightsail tham gia một tailnet Tailscale với tên máy `ocopify-prod` và tag `tag:ocopify-prod`. Người vận hành và runner GitHub Actions SSH vào máy qua tailnet. Dùng `sshd` sẵn có, xác thực bằng key; không dùng Tailscale SSH.
2. **CD:** job deploy dùng `tailscale/github-action` với OAuth client có tag `tag:ci`. Mỗi lần chạy, runner thành một node tạm, tự rời tailnet khi job xong. Secret `VM_HOST` là `ocopify-prod`. `CF_ACCESS_CLIENT_ID` và `CF_ACCESS_CLIENT_SECRET` không còn dùng.
3. **Quyền trong tailnet:** policy của tailnet chỉ cho `tag:ci` và thành viên tailnet tới `tag:ocopify-prod:22`. Máy production không được mở kết nối tới các node khác.
4. **Tunnel:** bỏ route `ssh.trunganh.tech` khỏi `cloudflared/config.yml` và xoá bản ghi DNS. Tunnel chỉ còn phục vụ `api.trunganh.tech`.
5. **Ansible:** role mới `tailscale` cài gói và đưa máy vào tailnet bằng auth key đọc từ shell của người vận hành (`TAILSCALE_AUTHKEY`), không lưu trong repo. Inventory mặc định vào máy bằng `ocopify-prod` qua tailnet; đường `bootstrap_ip` giữ nguyên cho lần dựng máy đầu.
6. **Cổng 22:** firewall Lightsail không mở cổng nào cho Tailscale; kết nối đi qua relay DERP nếu không xuyên NAT trực tiếp được. Sau khi CD chạy được qua tailnet, đóng dải bootstrap bằng `terraform apply` với `bootstrap_ssh_cidrs` rỗng, như DR-0058 đã định.

## Vì sao

- **Không cần thanh toán:** gói Personal của Tailscale miễn phí, đăng nhập bằng GitHub hoặc Google, không hỏi thẻ.
- **Giữ cổng 22 đóng:** Tailscale chỉ cần kết nối ra ngoài, đúng luật F1, F2 như Cloudflare Access. Không phải mở cổng 22 cho dải IP của GitHub Actions, phương án DR-0058 đã loại.
- **Đóng lỗ hở hiện tại:** route SSH trên tunnel không có Access thì `sshd` lộ ra cho mọi người. Mọi kết nối qua tunnel đến từ cùng một IP nội bộ của Docker, nên bot dò mật khẩu sẽ làm fail2ban ban IP đó và khoá luôn CD.
- **RAM:** `tailscaled` tốn khoảng 30–50 MB. Self-hosted runner tốn khoảng 150–250 MB trên máy 2 GB đã có stack và Alloy (DR-0059).
- **Ít thay đổi:** CD vẫn SSH và `scp` như cũ, chỉ đổi cách tới máy. `deploy.sh` không đổi.

## Phương án đã loại và vì sao

| Phương án                                            | Vì sao loại                                                                                                |
| :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| Cloudflare Access như DR-0058                        | Bật Zero Trust bắt khai báo phương thức thanh toán; chủ dự án không có                                     |
| Giữ route SSH trên tunnel, không có Access           | `sshd` lộ cho bất kỳ ai có `cloudflared`; fail2ban có thể ban IP nội bộ của Docker và khoá CD; trái F1, F2 |
| Self-hosted runner GitHub Actions trên máy Lightsail | Tốn 150–250 MB RAM trên máy 2 GB đã sát giới hạn; runner chạy code của workflow ngay trên máy production   |
| Mở cổng 22 cho dải IP của GitHub Actions             | Dải IP rất lớn và đổi thường xuyên, gần như mở cho mọi IP (đã loại ở DR-0058)                              |
| Tailscale SSH thay cho `sshd`                        | Thêm một cơ chế xác thực nữa phải quản lý; key SSH và `VM_KNOWN_HOSTS` của CD đã có sẵn                    |
| Deploy kiểu pull (máy tự kéo image theo lịch)        | Mất bước smoke test và rollback do CD điều khiển; deploy không còn gắn với commit cụ thể                   |

## Phạm vi ảnh hưởng

- File chạm: `.github/workflows/cd.yml`, `cloudflared/config.yml`, `docker-compose.prod.yml` (bỏ `extra_hosts: host.docker.internal` của service `cloudflared`, chỉ route SSH cần), `infra/ansible/roles/tailscale/**` (mới), `infra/ansible/site.yml`, `infra/ansible/inventory/prod.yml`, `infra/ansible/inventory/group_vars/all.yml`, `infra/terraform/README.md`, `infra/terraform/outputs.tf` và `infra/terraform/variables.tf` (chỉ sửa description), `infra/alloy/RUNBOOK.md`, `docs/ai/decisions/0058-*.md` (ghi chú mục 3 bị thay), `docs/ai/decisions/README.md`.
- Blast radius: chỉ hạ tầng. Không chạm code ứng dụng, không có symbol nào trong `codegraph`. `deploy.sh` và các bước upload trong `cd.yml` không đổi. Trong `docker-compose.prod.yml` chỉ service `cloudflared` đổi; các service khác giữ nguyên.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma (nếu có)

Không có. Quyết định thuần hạ tầng.

## Docs đã cập nhật kèm

- [x] `infra/terraform/README.md` (mục SSH)
- [x] `docs/ai/decisions/0058-tu-host-postgres-redis-tren-lightsail-dung-bang-terraform.md` (ghi chú mục 3)
