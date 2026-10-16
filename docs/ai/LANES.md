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
| `node scripts/check-ui-conventions.mjs` | 864 vi phạm          | 2026-10-16 | Không lane nào được làm tăng |
| `just test`                             | 356 test xanh        | 2026-10-16 | Không giảm                   |
| i18n parity vi/en                       | 7 namespace, 527 key | 2026-10-16 | Khớp tuyệt đối               |

Đo lại và cập nhật bảng này sau mỗi lần merge vào `feat/vendor-admin`.

> **Con số cơ sở `lint-ui` đã chốt: 864 (2026-10-16, người chốt).**
> Con số 669 trước đây và con số 682 trong `plan/01-plan.md` §2.7b đều không khớp script. `node scripts/check-ui-conventions.mjs` trên `feat/vendor-admin` sạch báo **864 vi phạm trên 64 file**; đo lại trong worktree detached tại `8eb7f5e` — chính commit thêm script — cũng ra 864, nên không có hồi quy nào sau đó, chỉ là con số cũ chưa bao giờ đúng. Cách đếm giữ nguyên: script đếm **một vi phạm cho mỗi cặp (dòng, luật)**, nên một dòng khớp hai luật bị đếm hai lần.
>
> Phân bố cơ sở, đo cùng lần:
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
> Theo vùng: `features/home` 269, `features/vendors` 223, `features/products` 212, `features/auth` 96, `shared/ui` 43, `app/components` 11, `lib/i18n` 6, `lib/utils.ts` 3, `shared/icons` 1.
>
> Một chỗ còn lệch, chưa ai giải thích: `shared/ui` chiếm 43 trong số đó, trong khi `plan/HANDOFF.md` §2 bước 4 ghi 61 primitive port vào với **0 vi phạm**. Lane `ui-foundation` kiểm lại khi dọn tới vùng này.

---

## 2. Lane

| Lane            | Chủ (model) | Nhánh                     | Trạng thái                   | Commit cuối         | Việc tiếp theo                                                                                   | Chặn bởi                                                                                                                             |
| :-------------- | :---------- | :------------------------ | :--------------------------- | :------------------ | :----------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------- |
| `contract`      | Opus 5      | `feat/lane-contract`      | **Xong đợt một** — chờ merge | `1eb9d6f`+ (xem §5) | Nếu có dataset phường/xã: đặt `OCOP_WARDS_DATASET` rồi `just db-seed-master`. Ngoài ra lane rảnh | —                                                                                                                                    |
| `ui-foundation` | _chưa nhận_ | `feat/lane-ui-foundation` | Chưa bắt đầu                 | —                   | Khai sẵn 6 route + nav registry                                                                  | —                                                                                                                                    |
| `vendor`        | _chưa nhận_ | `feat/lane-vendor`        | Chưa bắt đầu                 | —                   | `ApplicationStatusPage` (plan §5.3), rồi nối bước 4 vào reference data                           | Hai việc kế thừa từ `contract`: thay `PAYOUT_BANKS` bằng `GET /api/v1/banks`, và gửi `bankCode` thay vì nhồi mã vào `bankName` — §4e |
| `admin`         | _chưa nhận_ | `feat/lane-admin`         | Chưa bắt đầu                 | —                   | ApprovalsTab (plan §5.4)                                                                         | `data-table` từ `ui-foundation`                                                                                                      |
| `auth-polish`   | _chưa nhận_ | `feat/lane-auth-polish`   | Chưa bắt đầu                 | —                   | `SupportModal` thay dead link `#support`                                                         | —                                                                                                                                    |
| `qa`            | _chưa nhận_ | `feat/lane-qa`            | Chưa bắt đầu                 | —                   | 5 kịch bản E2E                                                                                   | `vendor` + `admin`                                                                                                                   |

Phạm vi và cột `Sở hữu` của từng lane: [`00-orchestration.md`](00-orchestration.md) §2.

---

## 3. Câu hỏi mở — không agent nào tự chốt

| #   | Câu hỏi                                                   | Mã dùng trong code | Trạng thái | Ảnh hưởng                                                                                                     |
| :-- | :-------------------------------------------------------- | :----------------- | :--------- | :------------------------------------------------------------------------------------------------------------ |
| 1   | ~~Giới hạn file upload: 5MB (Figma) hay 10MB (backend)?~~ | —                  | Đã chốt    | **10MB** — [DR-0001](decisions/0001-gioi-han-file-upload-10mb.md). Code đã đúng; còn sửa dòng chữ trong Figma |
| 2   | ~~Mã số thuế 13 số: có gạch hay không gạch?~~             | —                  | Đã chốt    | `normalizeTaxId` lưu dạng có gạch (HANDOFF §2)                                                                |
| 3   | ~~`acceptApplication` có gửi email không?~~               | —                  | Đã chốt    | Cả ba hành động đều gửi mail sau commit                                                                       |

| 4 | Địa chỉ lấy hàng: hai cấp (Tỉnh → Phường/Xã) hay ba cấp (có Quận/Huyện)? | — | Chờ người | [DR-0002](decisions/0002-dia-chi-lay-hang-hai-cap.md). Seed nạp 34 tỉnh sau sáp nhập, tức mô hình hai cấp, nhưng `vendor_applications.pickup_address_district` và `createVendorApplicationSchema.pickupAddressDistrict` vẫn còn. Không có bảng `districts`, không có bảng `wards`, không có seed cho cả hai |
| 5 | Danh mục ngân hàng: hằng số trong frontend hay bảng `banks` + endpoint? | — | Chờ người | [DR-0003](decisions/0003-danh-muc-ngan-hang-nhan-tien.md). `BANK_OPTIONS` gửi `bank.code` vào cột `bank_name` — giá trị gửi lên không khớp cột nhận nó |

Pha A của ba lane đợt ba sẽ thêm câu hỏi vào bảng này. Dự kiến thuộc loại cần người chốt: ai được xuất bản sản phẩm (gian hàng hay quản trị sàn), khoá gian hàng thì sản phẩm đang bán xử lý thế nào, quản trị sàn được nâng role tới mức nào. Agent không tự trả lời — rule 12 §D2.

Câu 4 và câu 5 đã chốt ngày 2026-10-17 và đã thi công. Còn một câu mở mới, số 6, thuộc loại bảo mật — xem §4f.

| #   | Câu hỏi                                                                                                   | Mã dùng trong code | Trạng thái | Ảnh hưởng                                                                                                          |
| :-- | :-------------------------------------------------------------------------------------------------------- | :----------------- | :--------- | :----------------------------------------------------------------------------------------------------------------- |
| 6   | `vendor_collections` và `vendor_vouchers` có `vendor_id` nhưng **không có RLS**. Policy nào áp cho chúng? | —                  | Chờ người  | §4f. Đây là lỗ cách ly giữa hai gian hàng, không phải việc trang trí. Agent không tự viết RLS policy (rule 12 §D2) |

Thêm câu hỏi mở: thêm một dòng vào bảng này **và** ghi `TODO(<mã>)` tại chỗ trong code.

---

## 4. Nợ đã biết, không phải việc của lane nào trừ khi ghi rõ

| Nợ                                                                                    | Chủ             | Ghi chú                                                                                                                                  |
| :------------------------------------------------------------------------------------ | :-------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| 864 vi phạm `lint-ui`                                                                 | `ui-foundation` | Phân bố theo nhóm: plan §2.7b                                                                                                            |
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

## 4c. Đếm dòng trong bảng có RLS: `psql` thường trả 0, và số 0 đó không có nghĩa là bảng rỗng

Phiên điều phối 2026-10-17 đã kết luận sai một lần, nên ghi lại cách đo đúng.

Chạy:

```bash
docker exec boilerplate-postgres psql "postgres://boilerplate_app:app@localhost:5432/boilerplate_dev" \
  -c "select count(*) from provinces;"
# 0
```

Số 0 đó là RLS fail-closed, không phải bảng rỗng. `app.access_mode` chưa được đặt, nên policy không khớp dòng nào (AGENTS.md §4). Bảng thật có **41 tỉnh thành và 7 vùng**.

Hai cách đo đúng:

```bash
# 1. Trong một transaction có access_mode, giống đường mà API đi
docker exec boilerplate-postgres psql "postgres://boilerplate_app:app@localhost:5432/boilerplate_dev" \
  -c "begin; select set_config('app.access_mode','public',true); select count(*) from provinces; commit;"

# 2. Bằng vai sở hữu, chỉ để chẩn đoán — vai này bỏ qua policy
docker exec boilerplate-postgres psql "postgres://postgres:postgres@localhost:5432/boilerplate_dev" \
  -c "select count(*) from provinces;"
```

Cùng một lệnh, ba kết quả khác nhau tuỳ vai và tuỳ `access_mode`. Trước khi báo "dữ liệu không có", đo bằng cách 1.

## 4d. `db:seed-master` từng trỏ vào máy của người khác

`apps/api/src/core/database/seed-master-data.ts` đặt đường dẫn dataset là một literal: `/Users/luongvanvo/Documents/DUT/KY 7/PBL6/crawler/data/output/ocop_master_dataset.json`. Script `throw` ngay khi file không tồn tại, và chỗ `throw` đứng **trước** phần nạp vùng miền và tỉnh thành — hai thứ khai bằng hằng số trong chính file đó và không cần dataset.

Nay đường dẫn đọc từ `OCOP_MASTER_DATASET`, mặc định `apps/api/data/ocop_master_dataset.json`; không có file thì script nạp xong dữ liệu tham chiếu rồi dừng với exit 0 và in ra cách nạp tiếp. Dataset crawler (~360 sản phẩm kèm media) không nằm trong repo.

---

## 4e. Lane `contract` đã chạm bốn file của lane khác, và vì sao

Rule 12 §E1 nói không sửa file ngoài cột `Sở hữu`. Lane `contract` đã sửa bốn file ngoài cột đó, mỗi file đúng những dòng mà việc bỏ `pickupAddressDistrict` làm vỡ. Ghi ở đây để lane nhận lại không tưởng là mình bị tranh file.

| File                                                               | Lane sở hữu | Đã làm gì                                                               |
| :----------------------------------------------------------------- | :---------- | :---------------------------------------------------------------------- |
| `apps/web/src/features/vendor-onboarding/schemas/wizard.schema.ts` | `vendor`    | Bỏ `pickupAddressDistrict: true`, thêm `bankCode: true` trong `.pick()` |
| `apps/web/src/lib/i18n/locales/{vi,en}/compliance.json`            | `admin`     | Xoá key `pickupAddressDistrict` ở cả hai locale, giữ parity             |
| `packages/shared-types/test/vendor-application.schema.test.ts`     | `contract`  | Thuộc lane này; đổi test "bốn cấp" thành "hai cấp" cộng hai test mới    |

Lý do: bỏ field khỏi `createVendorApplicationSchema` làm `.pick()` ở `wizard.schema.ts` không compile, và `apps/web/test/step-fields.test.ts` khẳng định hai danh sách field phải khớp nhau. Để nguyên là nhánh này typecheck đỏ, tức vi phạm DoD mục 1. Cả hai lane `vendor` và `admin` đều **chưa bắt đầu**, nên không có nguy cơ conflict.

Hai việc còn lại, lane `contract` **không** làm, vì chúng là code sản phẩm của lane khác chứ không phải hệ quả compile:

1. `features/vendor-onboarding/banks.ts` vẫn giữ `PAYOUT_BANKS`. Danh sách nay nằm ở hai nơi — hằng số đó và bảng `banks` — cho tới khi lane `vendor` chuyển sang `GET /api/v1/banks`.
2. `api/use-reference-data.ts` vẫn đặt `value: bank.code` cho một form gửi lên `bankName`. Nay đã có `bankCode` trong hợp đồng, nên cách sửa là gửi `bankCode`, không phải đổi `value` thành tên.

## 4f. `vendor_collections` và `vendor_vouchers` không có RLS — lỗ cách ly giữa hai gian hàng

Phát hiện ngày 2026-10-17 khi chạy `just test-integration`, không phải do thay đổi của lane `contract`.

```
FAIL src/core/database/__tests__/rls-isolation.integration.spec.ts
  > coverage > every table with a vendor_id has RLS enabled and forced
AssertionError: expected [ 'vendor_collections', 'vendor_vouchers' ] to deeply equal []
```

Kiểm bằng `pg_class`: cả hai bảng có `relrowsecurity = false` và `relforcerowsecurity = false`, và không migration nào tạo policy cho chúng. Hai bảng được tạo ở `apps/api/drizzle/0013_strong_famine.sql`, commit `8eb7f5e`.

Hệ quả: hai bảng này mang `vendor_id` nhưng không có policy nào lọc theo `app.vendor_id`. Một phiên ở `accessMode: 'vendor'` đọc và ghi được bộ sưu tập và voucher của **mọi** gian hàng khác. Đây đúng là thứ AGENTS.md §4 và ADR-0003 nói tới.

Lane `contract` **không** tự viết policy: RLS thuộc rule 12 §D2, và theo AGENTS.md §15 nó đi một PR riêng, không gộp vào PR khác. Việc tiếp theo là người chốt phạm vi policy (gian hàng đọc được gì của chính mình, `public` có đọc voucher đang chạy không), rồi một PR chỉ có migration đó.

Cho tới lúc đó, `just test-integration` còn một test đỏ vì lý do này.

## 4g. `recommendations.integration.spec.ts` đỏ sau khi nạp seed, và vì sao

```
FAIL test/recommendations.integration.spec.ts
error: duplicate key value violates unique constraint "uq_provinces_code"
```

Fixture của spec đó `INSERT INTO provinces` với mã cứng `'HN'` và `'SG'` (`apps/api/test/recommendations.integration.spec.ts:181`). `seed-master-data.ts:118` nạp một tỉnh mã `'HN'`. Hai thứ dùng chung một database, nên hễ `just db-seed-master` đã chạy thì fixture này đâm vào unique constraint.

Không phải lỗi của seed và cũng không phải lỗi của RLS: là một fixture hard-code mã thật trong một database dùng chung. Cách sửa là cho fixture sinh mã riêng mỗi lần chạy, như các spec khác đang làm với `randomUUID()`. File thuộc lane `qa` (`apps/api/test/**`), nên lane `contract` không sửa.

---

## 5. Lịch sử merge

| Ngày | Lane | Nhánh | Ghi chú   |
| :--- | :--- | :---- | :-------- |
| —    | —    | —     | _chưa có_ |
