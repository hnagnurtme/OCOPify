---
id: DR-0061
title: Trong MVP, bucket backup `ocopify-db-backup` nằm chung tài khoản Cloudflare với media và tạm dùng chung token R2 của media qua Doppler reference; token riêng cho backup là việc còn nợ
status: Đã chốt
date: 2026-11-28
lane: infra
author: Solution Architect / Opus 5.5
scope: Doppler `prod` (R2_BACKUP_*), infra/terraform/README.md, .env.production.example, scripts/backup-db.sh, scripts/restore-db.sh
---

## Bối cảnh

DR-0058 chọn `pg_dump -Fc` hằng ngày lên R2, giữ 14 ngày. Phần hướng dẫn đi kèm yêu cầu bucket backup nằm ở một **tài khoản Cloudflare riêng**, khác tài khoản chứa media: `infra/terraform/README.md:41`, `.env.production.example:36`, và chú thích trong `scripts/backup-db.sh:30` và `scripts/restore-db.sh:31`. Khi bật backup ngày 2026-11-28, bucket `ocopify-db-backup` đã được tạo trong **chính tài khoản media** (`R2_ACCOUNT_ID`). Kiểm từ máy operator: credential media list được object, ghi và xoá được object thử trong bucket này, còn `ListBuckets` bị `AccessDenied`.

Chủ dự án chốt trong phiên 2026-11-28: chấp nhận dùng chung tài khoản cho MVP. Lúc đầu chốt kèm token riêng cho backup; sau đó trong cùng phiên chọn **tạm dùng lại token media** để bật backup ngay, token riêng làm sau.

## Quyết định

1. Trong MVP, bucket `ocopify-db-backup` nằm cùng tài khoản Cloudflare với các bucket media.
2. **Tạm thời**, backup dùng chung token R2 của media. Trong Doppler `prod`, `R2_BACKUP_ACCESS_KEY_ID` là reference `${R2_ACCESS_KEY_ID}`, `R2_BACKUP_SECRET_ACCESS_KEY` là reference `${R2_SECRET_ACCESS_KEY}`, `R2_BACKUP_ACCOUNT_ID` là reference `${R2_ACCOUNT_ID}`. Script vẫn chỉ đọc tên `R2_BACKUP_*`.
3. **Việc còn nợ:** tạo token R2 riêng, chỉ có quyền Object Read & Write trên `ocopify-db-backup`, đặt giá trị thật vào hai biến `R2_BACKUP_*_KEY*`. Cùng lúc thu hẹp token media về các bucket media, để token của API không còn quyền trên bucket backup. Không phải sửa code.
4. Ngoại lệ dùng chung tài khoản hết hiệu lực cùng ngoại lệ RPO 24 giờ của DR-0058: khi có khách thanh toán thật, chuyển bucket backup sang tài khoản riêng trong cùng DR chọn PITR. Việc ở mục 3 phải xong trước mốc đó.

## Vì sao

- Có backup lên R2 ngay hôm nay tốt hơn chờ token riêng: trong lúc chờ, chỉ có snapshot Lightsail và luật E1 chưa đạt. Chủ dự án chọn bật trước.
- Dùng reference thay vì chép giá trị: khi xoay key media, biến backup đổi theo, không lệch. Khi có token riêng, chỉ thay reference bằng giá trị thật.
- Token riêng vẫn là đích: API bị chiếm thì kẻ tấn công lấy được `R2_ACCESS_KEY_ID`. Chỉ token riêng mới chặn khoá đó xoá hay ghi đè dump.
- Tách tài khoản chỉ thêm bảo vệ trước hai rủi ro hiếm hơn: tài khoản Cloudflare media bị chiếm, hoặc bị khoá hay xoá. Trong MVP, dữ liệu chưa có giao dịch thật (DR-0058), và snapshot hằng ngày của Lightsail vẫn chạy ở AWS. Hai rủi ro này vẫn còn một bản sao độc lập ngoài Cloudflare.
- Code không phải đổi: script đọc `R2_BACKUP_ACCOUNT_ID` riêng, nên chuyển tài khoản sau này chỉ là đổi giá trị trong Doppler và chép dữ liệu sang bucket mới.

## Rủi ro đã chấp nhận

| Rủi ro                                                                                                         | Hậu quả                                    | Thứ còn lại để khôi phục                                                           |
| :------------------------------------------------------------------------------------------------------------- | :----------------------------------------- | :--------------------------------------------------------------------------------- |
| Tài khoản Cloudflare media bị chiếm (lộ mật khẩu, phiên đăng nhập, API token cấp tài khoản)                    | Kẻ tấn công xoá được cả media lẫn mọi dump | Snapshot Lightsail hằng ngày ở AWS                                                 |
| Tài khoản Cloudflare bị khoá, xoá, hoặc thanh toán lỗi                                                         | Mất cùng lúc media và backup               | Snapshot Lightsail hằng ngày ở AWS                                                 |
| Tạm thời: API bị chiếm, lộ `R2_ACCESS_KEY_ID` (token này ghi và xoá được `ocopify-db-backup`, kiểm 2026-11-28) | Kẻ tấn công xoá được mọi dump              | Snapshot Lightsail hằng ngày ở AWS; hết rủi ro khi xong việc nợ ở mục Quyết định 3 |
| Có người sửa nhầm lifecycle rule của tài khoản media                                                           | Rule có thể xoá dump sớm hơn 14 ngày       | Healthchecks chỉ báo khi thiếu ping, không báo khi dump bị xoá                     |

## Phương án đã loại và vì sao

| Phương án                                                                              | Vì sao loại                                                                                                 |
| :------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------- |
| Tài khoản Cloudflare riêng cho backup, như README và `.env.production.example` yêu cầu | Đúng nhất, nhưng chủ dự án chọn hoãn trong MVP để không quản thêm một tài khoản; lý do ở mục "Vì sao"       |
| Chép giá trị key media vào `R2_BACKUP_*`                                               | Khi xoay key media, biến backup giữ key cũ và backup lỗi; reference không có vấn đề này                     |
| Bỏ hai biến `R2_BACKUP_*_KEY*`, cho script đọc thẳng `R2_ACCESS_KEY_ID`                | Phải sửa script, rồi sửa lại khi có token riêng; reference trong Doppler đạt cùng kết quả mà không đổi code |
| Backup lên AWS S3 cùng tài khoản với Lightsail                                         | SCP của Organization chặn tạo IAM user (DR-0058)                                                            |
| Hoãn bật backup đến khi có tài khoản riêng                                             | Trong lúc chờ, chỉ có snapshot Lightsail; luật E1 của `docs/rules/10-infra-devops.md` chưa đạt              |

## Phạm vi ảnh hưởng

- File chạm: `docs/ai/decisions/0060-*.md` (mới), `docs/ai/decisions/README.md`, `infra/terraform/README.md`, `.env.production.example`, `scripts/backup-db.sh`, `scripts/restore-db.sh` (chỉ chú thích). Doppler `prod` thêm năm biến `R2_BACKUP_*` và `BACKUP_HEALTHCHECK_URL`.
- Blast radius: `codegraph_explore` không index script shell và file env (truy vấn `scripts/backup-db.sh scripts/restore-db.sh R2_BACKUP_ACCOUNT_ID` không khớp file nào). Theo `grep -rl "R2_BACKUP_\|ocopify-db-backup"`, chỉ sáu file nhắc tới: `.env.production.example`, `infra/terraform/README.md`, `infra/ansible/inventory/group_vars/all.yml`, `plan/14-provisioning-lightsail-terraform.md`, `scripts/backup-db.sh`, `scripts/restore-db.sh`. Không có code ứng dụng nào đọc các biến này.
- Có đổi hợp đồng API / schema không: **không**. Quyết định chạm quyền truy cập (rule 12 §D2) nên chủ dự án đã chốt trực tiếp trong phiên 2026-11-28.

## Lệch Figma (nếu có)

Không có. Quyết định thuần hạ tầng.

## Docs đã cập nhật kèm

- [x] `infra/terraform/README.md`: bucket nằm chung tài khoản media, tạm dùng token media
- [x] `.env.production.example`: chú thích biến `R2_BACKUP_*`
- [x] Chú thích trong `scripts/backup-db.sh` và `scripts/restore-db.sh`
