---
title: Bảng lane
description: Bảng sống — ai giữ lane nào, trạng thái, cái đang chặn, câu hỏi mở
status: living
updated: 2026-10-16
owner: Solution Architecture
---

# Bảng lane

> **File này là bảng sống.** Mỗi agent cập nhật **đúng dòng lane của mình**, không sửa dòng lane khác. Luật: `docs/rules/12-ai-agent-protocol.md` §E3.
>
> Nhánh gốc: `feat/vendor-admin`. Chia lane và thứ tự merge: [`00-orchestration.md`](00-orchestration.md).

---

## 1. Số cơ sở (Gate 0)

| Chỉ số                                  | Giá trị cơ sở        | Ngày đo    | Điều kiện                    |
| :-------------------------------------- | :------------------- | :--------- | :--------------------------- |
| `node scripts/check-ui-conventions.mjs` | 669 vi phạm          | 2026-10-16 | Không lane nào được làm tăng |
| `just test`                             | 356 test xanh        | 2026-10-16 | Không giảm                   |
| i18n parity vi/en                       | 7 namespace, 527 key | 2026-10-16 | Khớp tuyệt đối               |

Đo lại và cập nhật bảng này sau mỗi lần merge vào `feat/vendor-admin`.

> **Con số cơ sở `lint-ui` đang sai, chờ người chốt (ghi 2026-10-16, phiên điều phối).**
> `node scripts/check-ui-conventions.mjs` trên `feat/vendor-admin` (worktree sạch, commit `a3ad7f4`) báo **864 vi phạm trên 64 file**, không phải 669. Đo lại ở commit `8eb7f5e` — chính commit thêm script — cũng ra **864**, nên đây không phải hồi quy do commit sau đó, mà là con số cơ sở chưa bao giờ khớp với script. Repo còn một con số thứ ba: `plan/01-plan.md` §2.7b ghi 682 và bảng phân bố trong đó cộng lại chỉ 363.
>
> Script đếm **một vi phạm cho mỗi cặp (dòng, luật)**, nên một dòng khớp hai luật bị đếm hai lần; đó là cách giải thích khả dĩ cho chênh lệch giữa ba con số, nhưng chưa ai xác nhận.
>
> Phân bố thật đo được hôm nay:
>
> | Nhóm                         |  Số |
> | :--------------------------- | --: |
> | B2 cỡ chữ ngoài thang        | 243 |
> | A2 radius ngoài thang        | 179 |
> | B4 icon viết `h-N w-N`       | 173 |
> | A4 palette Tailwind mặc định | 144 |
> | A4 màu hard-code `[#...]`    |  57 |
> | A5 arbitrary length          |  33 |
> | A2 shadow ngoài thang        |  26 |
> | C4 emoji trên giao diện      |   9 |
>
> Theo vùng: `features/home` 269, `features/vendors` 223, `features/products` 212, `features/auth` 96, `shared/ui` 43, `app/components` 11, `lib/i18n` 6, `lib/utils.ts` 3, `shared/icons` 1. Lưu ý `shared/ui` có 43 vi phạm, trong khi `plan/HANDOFF.md` §2 bước 4 ghi 61 primitive port vào với **0 vi phạm** — hai câu này không thể cùng đúng.
>
> Gate 0 chưa xanh vì mục này. Lane `ui-foundation` **không** bắt đầu dọn trước khi người chốt con số cơ sở, vì ngưỡng "không được tăng" của mọi lane khác treo vào nó.

---

## 2. Lane

| Lane            | Chủ (model) | Nhánh                     | Trạng thái   | Commit cuối | Việc tiếp theo                                            | Chặn bởi                                |
| :-------------- | :---------- | :------------------------ | :----------- | :---------- | :-------------------------------------------------------- | :-------------------------------------- |
| `contract`      | _chưa nhận_ | `feat/lane-contract`      | Chưa bắt đầu | —           | Endpoint reference data (provinces/districts/wards/banks) | —                                       |
| `ui-foundation` | _chưa nhận_ | `feat/lane-ui-foundation` | Chưa bắt đầu | —           | Khai sẵn 6 route + nav registry                           | —                                       |
| `vendor`        | _chưa nhận_ | `feat/lane-vendor`        | Chưa bắt đầu | —           | `ApplicationStatusPage` (plan §5.3)                       | reference data từ `contract` cho bước 4 |
| `admin`         | _chưa nhận_ | `feat/lane-admin`         | Chưa bắt đầu | —           | ApprovalsTab (plan §5.4)                                  | `data-table` từ `ui-foundation`         |
| `auth-polish`   | _chưa nhận_ | `feat/lane-auth-polish`   | Chưa bắt đầu | —           | `SupportModal` thay dead link `#support`                  | —                                       |
| `qa`            | _chưa nhận_ | `feat/lane-qa`            | Chưa bắt đầu | —           | 5 kịch bản E2E                                            | `vendor` + `admin`                      |

Phạm vi và cột `Sở hữu` của từng lane: [`00-orchestration.md`](00-orchestration.md) §2.

---

## 3. Câu hỏi mở — không agent nào tự chốt

| #   | Câu hỏi                                                   | Mã dùng trong code | Trạng thái | Ảnh hưởng                                                                                                     |
| :-- | :-------------------------------------------------------- | :----------------- | :--------- | :------------------------------------------------------------------------------------------------------------ |
| 1   | ~~Giới hạn file upload: 5MB (Figma) hay 10MB (backend)?~~ | —                  | Đã chốt    | **10MB** — [DR-0001](decisions/0001-gioi-han-file-upload-10mb.md). Code đã đúng; còn sửa dòng chữ trong Figma |
| 2   | ~~Mã số thuế 13 số: có gạch hay không gạch?~~             | —                  | Đã chốt    | `normalizeTaxId` lưu dạng có gạch (HANDOFF §2)                                                                |
| 3   | ~~`acceptApplication` có gửi email không?~~               | —                  | Đã chốt    | Cả ba hành động đều gửi mail sau commit                                                                       |

Pha A của ba lane đợt ba sẽ thêm câu hỏi vào bảng này. Dự kiến thuộc loại cần người chốt: ai được xuất bản sản phẩm (gian hàng hay quản trị sàn), khoá gian hàng thì sản phẩm đang bán xử lý thế nào, quản trị sàn được nâng role tới mức nào. Agent không tự trả lời — rule 12 §D2.

Không còn câu hỏi nghiệp vụ nào mở cho luồng vendor onboarding.

Thêm câu hỏi mở: thêm một dòng vào bảng này **và** ghi `TODO(<mã>)` tại chỗ trong code.

---

## 4. Nợ đã biết, không phải việc của lane nào trừ khi ghi rõ

| Nợ                                                                                    | Chủ             | Ghi chú                                                                                                                                  |
| :------------------------------------------------------------------------------------ | :-------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| 669 vi phạm `lint-ui`                                                                 | `ui-foundation` | Phân bố theo nhóm: plan §2.7b                                                                                                            |
| `--color-*: initial` và `lint-ui` trong `verify` chưa bật                             | `ui-foundation` | Chỉ bật khi đã về 0, cùng một PR                                                                                                         |
| 3 token alias có `TODO(ui-tokens)` trong `globals.css`, 33 call site                  | `ui-foundation` | Thay call site rồi xoá block alias                                                                                                       |
| `features/auth/index.ts` còn re-export `AbilityContext`/`AbilityProvider`/`CanAction` | `auth-polish`   | Xoá khi đã sửa hết call site                                                                                                             |
| ~~`.env` local: `DATABASE_URL` sai mật khẩu~~                                         | —               | **Đã sửa 2026-10-16**, xem §4b. Lời khuyên `$$Secure` trong `plan/HANDOFF.md` §7 sai                                                     |
| ~~`FIGMA_API_KEY` để nguyên văn trong `.mcp.json`~~                                   | người           | **Đã sửa 2026-10-16**: `.mcp.json` và `.agents/mcp_config.json` nay đọc `${FIGMA_API_KEY}`. Việc còn lại của người: **xoay token Figma** |

---

## 4b. Hai thứ đã sửa, kèm lý do để không ai sửa lại

### `.env` — `DATABASE_URL` sai mật khẩu, không phải sai escape

`plan/HANDOFF.md` §7 ghi: `DATABASE_URL` chứa `Boilerplate_App_2026$Secure!Key`, Docker Compose nội suy `$Secure` thành rỗng, và cách sửa là escape thành `$$Secure`. Cả chẩn đoán và cách sửa đều không đúng:

1. Vai `boilerplate_app` được tạo với mật khẩu `'app'` — `apps/api/src/core/database/sql/00-roles.sql:17`. `.env.example:11` cũng dùng `app`. Mật khẩu `Boilerplate_App_2026$Secure!Key` **không thuộc vai nào**, nên dù escape đúng cũng không đăng nhập được.
2. API chạy trên host đọc `.env` qua dotenv, và dotenv **không** nội suy biến. Viết `$$Secure` ở đó nghĩa là mật khẩu có hai ký tự `$` thật.
3. Container `api` không bị ảnh hưởng dù `env_file: .env`: `docker-compose.yml:126` ghi đè `DATABASE_URL` bằng `postgres://postgres:postgres@postgres:5432/boilerplate_dev`.

Đã đặt `.env:13` về `postgres://boilerplate_app:app@localhost:5432/boilerplate_dev` và xác minh:

```bash
docker exec boilerplate-postgres psql "postgres://boilerplate_app:app@localhost:5432/boilerplate_dev" \
  -c "select current_user, current_setting('is_superuser');"
# boilerplate_app | off
```

`is_superuser = off` là phần quan trọng thứ hai: nó khẳng định app **không** chạy bằng vai bỏ qua RLS (AGENTS.md §3).

### `FIGMA_API_KEY` — đọc từ môi trường

`.mcp.json` và `.agents/mcp_config.json` nay ghi `"FIGMA_API_KEY": "${FIGMA_API_KEY}"`. Cả hai file đều git-ignored (`.gitignore:36` và `:26`), nên token chưa bao giờ rời máy — nhưng nó đã nằm trong file một thời gian, nên **xoay token** vẫn là việc phải làm.

Đặt token vào môi trường shell, không vào `.env` của repo:

```fish
set -Ux FIGMA_API_KEY figd_<token-moi>
```

Lưu ý về MCP Figma: repo khai server `figma-developer-mcp` (bên thứ ba) trong `.mcp.json`, và `.claude/settings.local.json` đang để nó trong `disabledMcpjsonServers`. Phiên Claude Code hiện dùng **Figma MCP chính thức** (`mcp__plugin_figma_figma__*`), nạp qua plugin, không qua `.mcp.json`. Toàn bộ `docs/ai/03-figma-ui-workflow.md` viết theo bộ chính thức: `get_design_context`, `get_screenshot`, `get_metadata`, `search_design_system`, `use_figma`. Bộ bên thứ ba có tên tool khác; đừng trộn hai bộ trong một quy trình.

---

## 5. Lịch sử merge

| Ngày | Lane | Nhánh | Ghi chú   |
| :--- | :--- | :---- | :-------- |
| —    | —    | —     | _chưa có_ |
