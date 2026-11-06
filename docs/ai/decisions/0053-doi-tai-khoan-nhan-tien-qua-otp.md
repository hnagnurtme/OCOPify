---
id: DR-0053
title: Gian hàng đổi tài khoản nhận tiền qua một yêu cầu chờ OTP email; tài khoản thụ hưởng chuyển từ hồ sơ đăng ký sang bảng `vendor_payout_accounts`
status: Đã chốt
date: 2026-11-06
lane: vendor-ops + contract
author: Solution Architect / Opus 5.5
scope: /vendor/settings (Figma `497:42257`, card `497:42421`, khối OTP `497:42444`); apps/api/src/modules/vendors/**, apps/api/src/modules/auth/otp.service.ts, apps/api/src/core/otp/** (mới), apps/api/src/modules/admin-finance/finance-payouts.repository.ts, apps/api/src/modules/admin-finance/finance-tax.repository.ts, apps/api/src/modules/vendor-applications/vendor-application-review.service.ts, apps/api/drizzle/0046_*, apps/web/src/features/vendor-ops/**
---

## Bối cảnh

Người dùng yêu cầu `/vendor/settings` khớp Figma `497:42257`, và chọn làm **đầy đủ hai đầu** cho
card `Thay đổi tài khoản ngân hàng` (`497:42421`) — thứ [DR-0030](0030-bon-man-vendor-con-lai-theo-figma.md)
đã cố ý bỏ vì "không endpoint đọc/ghi tài khoản ngân hàng sau duyệt". Spec chức năng 1.3
(`docs/business-docs/OCOPify_Functional_Specification.md:118-119`) đòi hai điều: tài khoản nhận
tiền có tên chủ khớp pháp nhân hoặc người đại diện, và **mọi** thay đổi số tài khoản phải qua OTP.

Hôm nay tài khoản thụ hưởng chỉ sống ở bốn cột `bank_*` của `vendor_applications`
(`apps/api/src/core/database/schema/vendor-applications.ts:66-74`). Kỳ chi trả đọc chúng qua
`FinancePayoutsRepository.findBeneficiaries` (`finance-payouts.repository.ts:262-289`, hồ sơ
`ACCEPTED` mới nhất, Q47 của `plan/10`) và chụp vào `payout_items.beneficiary_*` lúc lập kỳ; báo
cáo thuế đọc cùng nguồn (`finance-tax.repository.ts:260,287`). Bảng `vendor_applications` không có
nhánh RLS `vendor` (DR-0038 mục 2).

`OtpService` (`apps/api/src/modules/auth/otp.service.ts`) đã có cơ chế: mã 6 số `randomInt`, băm
SHA-256 lưu Redis, TTL **300 giây**, cooldown gửi lại **60 giây**, tối đa **5** lần nhập sai rồi
xoá mã. Nhưng khoá Redis cứng theo tiền tố `auth:email-otp:` + băm email, nên gọi thẳng nó cho việc
đổi ngân hàng sẽ **dùng chung khe** với OTP kích hoạt tài khoản của cùng địa chỉ email: một mã đổi
ngân hàng sẽ kích hoạt được email, và ngược lại.

Figma vẽ đủ luồng: nhập ngân hàng + số tài khoản mới + chủ tài khoản, hộp cảnh báo "Đang chờ xác
thực OTP … Tài khoản hiện tại vẫn được sử dụng cho đến khi xác thực thành công", sáu ô OTP, đồng hồ
"Mã có hiệu lực trong 02:34", nút `Gửi lại mã`, `Hủy thay đổi`, `Xác thực & cập nhật`.

## Quyết định

**1. Lưu trữ: bảng mới `vendor_payout_accounts`, không ghi đè `vendor_applications.bank_*`.**
Mỗi dòng là một phiên bản tài khoản nhận tiền của một gian hàng:

| Cột                                                              | Ghi chú                                                                       |
| :--------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| `id uuid PK`, `vendor_id uuid NOT NULL FK vendors`               | `ON DELETE RESTRICT`                                                          |
| `bank_code text NOT NULL FK banks.code`                          | Danh mục DR-0003                                                              |
| `bank_name text NOT NULL`                                        | Tên ngân hàng chụp lúc yêu cầu, cùng lý do như cột trên `vendor_applications` |
| `account_number text NOT NULL`, `account_holder text NOT NULL`   | Chuẩn hoá: số bỏ khoảng trắng; chủ tài khoản in hoa không dấu                 |
| `status text NOT NULL`                                           | `PENDING_OTP`, `ACTIVE`, `SUPERSEDED`, `CANCELLED`, `EXPIRED` (CHECK)         |
| `source_application_id uuid NULL FK vendor_applications`         | Có giá trị với dòng sinh từ hồ sơ được duyệt                                  |
| `requested_by_user_id uuid NULL FK users`                        | `NULL` chỉ với dòng sinh từ hồ sơ                                             |
| `expires_at timestamptz NULL`                                    | Bắt buộc khi `PENDING_OTP`                                                    |
| `otp_send_count int NOT NULL DEFAULT 0`                          | Trần số lần gửi mã cho một yêu cầu                                            |
| `activated_at`, `superseded_at`, `cancelled_at timestamptz NULL` | CHECK khớp trạng thái                                                         |
| `created_at`, `updated_at`                                       |                                                                               |

Hai unique index một phần: tối đa một `ACTIVE` và tối đa một `PENDING_OTP` cho mỗi `vendor_id`.
RLS: `admin` đọc/ghi tất cả; `vendor` đọc và ghi dòng có `vendor_id = app.vendor_id`; không chế độ
nào ngoài `admin` được DELETE (cùng mẫu `deny_non_admin_delete()` của DR-0047). Migration `0046`
**backfill** một dòng `ACTIVE` cho mỗi gian hàng từ hồ sơ `ACCEPTED` mới nhất, đúng phép chọn
`findBeneficiaries` đang dùng, nên kỳ chi trả kế tiếp không đổi người nhận.

Từ migration đó, `vendor_payout_accounts` (dòng `ACTIVE`) là nguồn duy nhất của tài khoản thụ hưởng:

- `findBeneficiaries` và `finance-tax.repository.ts` đọc dòng `ACTIVE`; `payout_items.source_application_id`
  vẫn điền từ `source_application_id` của dòng đó (có thể `NULL` sau một lần đổi).
- `VendorApplicationReviewService` khi duyệt hồ sơ chèn dòng `ACTIVE` (và chuyển dòng `ACTIVE` cũ,
  nếu có, sang `SUPERSEDED`) trong cùng transaction.

Q47 ("lấy từ hồ sơ đăng ký đã duyệt") bị **thay thế** bởi quyết định này — xem câu hỏi Q57.

**2. Năm endpoint dưới `/api/v1/vendor/bank-account`**, controller mới
`VendorBankAccountController` trong `apps/api/src/modules/vendors/`:

| Method + path                                           | Body                                         | Kết quả                                                                                                                      |
| :------------------------------------------------------ | :------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- |
| `GET /vendor/bank-account`                              | —                                            | `{ active: BankAccountView \| null, pending: PendingChangeView \| null }`                                                    |
| `POST /vendor/bank-account/change-request`              | `{ bankCode, accountNumber, accountHolder }` | 201 `PendingChangeView`. Tạo dòng `PENDING_OTP`, gửi OTP. Đã có pending → 409 `BANK_CHANGE_ALREADY_PENDING`                  |
| `POST /vendor/bank-account/change-request/otp`          | —                                            | 200 `PendingChangeView` (gửi lại). Cooldown → 429 `secondsRemaining`; quá trần gửi → 409 `BANK_CHANGE_OTP_SEND_LIMIT`        |
| `POST /vendor/bank-account/change-request/verification` | `{ otp }` (`^\d{6}$`)                        | 200 `{ active }`. Trong một transaction: pending → `ACTIVE`, `ACTIVE` cũ → `SUPERSEDED`. Sai/hết hạn → 400 `InvalidOtpError` |
| `DELETE /vendor/bank-account/change-request`            | —                                            | 204. Pending → `CANCELLED`, xoá OTP. Không có pending → 204 (idempotent)                                                     |

Số ít `change-request` vì mỗi gian hàng chỉ có tối đa một yêu cầu đang chờ; không cần id trên path.
`BankAccountView` = `{ bankCode, bankName, bankShortName, accountNumberMasked, accountHolder, activatedAt }`.
`PendingChangeView` = `BankAccountView` thiếu `activatedAt`, cộng `{ expiresAt, otpExpiresAt,
resendAvailableAt, deliveryHint }` — `deliveryHint` là email đã che (`tr*****@gmail.com`).
Số tài khoản **không bao giờ** trả đầy đủ, kể cả của yêu cầu đang chờ: chỉ `••••` + 4 số cuối.

`POST change-request` kiểm phía server: `bankCode` có trong `banks` và đang bật; `accountNumber`
6–19 chữ số sau khi bỏ khoảng trắng; `accountHolder` 2–100 ký tự; tài khoản mới khác tài khoản
`ACTIVE`. Tên chủ tài khoản (Q58, đã chốt): server so tên in hoa không dấu với `vendors.name` hoặc `vendors.legal_representative_name`; lệch thì 422 `BANK_ACCOUNT_HOLDER_MISMATCH`. Tài khoản mới có hiệu lực ngay khi OTP đúng, không qua bàn duyệt.

Yêu cầu `PENDING_OTP` hết hạn sau **15 phút** (`expires_at`); dòng quá hạn được coi như không tồn
tại ở mọi endpoint và chuyển `EXPIRED` lười (lần đọc/ghi kế tiếp), không cần job.

**3. OTP: tách cơ chế của `OtpService` ra `core/otp`, theo mục đích.** Thêm
`apps/api/src/core/otp/otp-challenge.service.ts` với `issue(purpose, subject)` và
`verify(purpose, subject, code)`; khoá Redis `otp:<purpose>:<sha256(subject)>`, cùng ba hằng số
của `OtpService` (TTL 300 s, cooldown 60 s, 5 lần sai). `OtpService` của auth chuyển thành lớp
mỏng gọi `OtpChallengeService` với tiền tố cũ được giữ nguyên byte-cho-byte, nên OTP email đang
bay không mất và `auth.service.spec.ts` không đổi kỳ vọng. Mục đích mới: `vendor-bank-change`,
`subject` = id của dòng `PENDING_OTP` — mã gắn chặt với **đúng** yêu cầu đó, huỷ hoặc thay yêu cầu
là mã cũ vô hiệu. Trần gửi: **5 lần** cho một yêu cầu (`otp_send_count`).

Kênh gửi: **email** tới địa chỉ đăng nhập của người đang thao tác (`MailService`, template mới
`sendBankChangeOtpMail`), vì repo không có nhà cung cấp SMS. Sau khi kích hoạt, gửi email thông
báo "tài khoản nhận tiền đã đổi" tới **mọi** thành viên `OWNER` đang hoạt động của gian hàng.

**4. Quyền: chỉ `OWNER`, qua `can('manage', 'Payout')`, không qua `update Vendor`.**
`packages/shared-types/src/auth/ability.ts:122-128` cấp `update Vendor` cho cả `OWNER` và `ADMIN`
của gian hàng, nhưng `manage Payout` chỉ cho `OWNER`. Bốn endpoint ghi gác
`@CheckPolicies((a) => a.can('manage', 'Payout'))`; `GET` gác `can('read', 'Vendor')` để `ADMIN`
và `STAFF` thấy tài khoản đã che (chỉ 4 số cuối). Không thêm subject hay rule CASL mới.

**5. Audit:** mỗi bước ghi một dòng `audit_logs` trong cùng transaction với thay đổi dữ liệu:
`VENDOR_BANK_CHANGE_REQUESTED`, `VENDOR_BANK_CHANGE_OTP_RESENT`, `VENDOR_BANK_CHANGE_VERIFIED`,
`VENDOR_BANK_CHANGE_CANCELLED`, và `VENDOR_BANK_CHANGE_OTP_FAILED` cho mỗi lần sai (ghi ngoài
transaction nghiệp vụ vì lần sai không đổi dữ liệu). Metadata chỉ mang `bankCode` và 4 số cuối;
không bao giờ mang số đầy đủ hay mã OTP.

**6. Web:** card `Thay đổi tài khoản ngân hàng` nằm trong cột biểu mẫu của `/vendor/settings`,
dưới card hotline, đúng vị trí Figma. Hook `use-bank-account.ts` trong `features/vendor-ops/api`.
Card là một form **riêng**, không gộp vào `StickyFormBar` của hồ sơ — hai lần lưu, hai luồng lỗi.
Nhóm `Tài khoản ngân hàng` quay lại vòng `Mức độ hoàn thiện`: xong khi có `active` **và** không có
`pending`, đúng câu Figma "Hoàn tất OTP ngân hàng để đạt 100%". `ADMIN`/`STAFF` thấy tài khoản đã
che và không thấy form.

## Vì sao

- **Không ghi đè `vendor_applications.bank_*`.** Comment tại `vendor-applications.ts:66-70` nói rõ
  hồ sơ là bằng chứng của ngày nộp; ghi đè nó xoá dấu vết "ai đổi gì, khi nào". Ngoài ra bảng đó
  không có nhánh RLS `vendor`, nên ghi từ phía gian hàng phải đi qua `runAsAdmin` — chính lối thoát
  DR-0038 đã loại.
- **Bảng phiên bản thay vì hai cột "pending" trên `vendors`.** Kỳ chi trả cần biết tài khoản nào
  `ACTIVE` tại thời điểm lập kỳ; lịch sử đổi là thứ kế toán hỏi khi một lệnh chi bị trả về. Một bảng
  có trạng thái trả lời cả hai và cho unique index một phần chặn hai tài khoản cùng `ACTIVE`.
- **OTP theo mục đích.** Dùng thẳng `generateAndStoreOtp(email)` là dùng chung khe Redis với kích
  hoạt email — một lỗ thật, không phải lý thuyết. Gắn `subject` vào id yêu cầu là cách duy nhất để
  "huỷ thay đổi" thật sự vô hiệu mã đã gửi.
- **`manage Payout`.** Đây là rule sẵn có đúng nghĩa "dòng tiền là của OWNER"; dùng `update Vendor`
  sẽ cho cả `ADMIN` đổi nơi nhận tiền, trái với yêu cầu người dùng (chỉ OWNER).
- **Email.** Không có nhà cung cấp SMS trong `docs/business-docs/handover_docs/04_API_Integration_Matrix.md`.

## Phương án đã loại và vì sao

| Phương án                                                     | Vì sao loại                                                                                                                                   |
| :------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| Ghi đè `vendor_applications.bank_*` của hồ sơ `ACCEPTED`      | Xoá bằng chứng hồ sơ; không có nhánh RLS `vendor` nên phải `runAsAdmin`; không lịch sử                                                        |
| Tạo hồ sơ `vendor_applications` mới cho mỗi lần đổi ngân hàng | Kéo theo cả state machine duyệt hồ sơ, tài liệu, SLA 24h cho một thay đổi bốn trường                                                          |
| Thêm `pending_bank_*` + `bank_*` lên `vendors`                | Không lịch sử; kỳ chi trả và thuế vẫn phải biết đọc hai nơi; `vendors` có RLS ghi của gian hàng rộng hơn mức cần cho dữ liệu tiền             |
| Gọi thẳng `OtpService.generateAndStoreOtp(email)`             | Chung khe Redis với OTP kích hoạt email (`auth:email-otp:`); mã đổi ngân hàng kích hoạt được tài khoản và ngược lại                           |
| Thêm tham số `purpose` vào chữ ký hiện có của `OtpService`    | Đổi chữ ký của 4 call site auth chỉ để phục vụ một module khác; `vendors` phải import `AuthModule`, mà `AuthModule` không export `OtpService` |
| Lưu yêu cầu chờ chỉ trong Redis                               | Mất khi Redis flush, không audit được, `GET` sau F5 không biết có yêu cầu đang chờ                                                            |
| Gác bằng `update Vendor`                                      | Cho cả `ADMIN` của gian hàng đổi tài khoản nhận tiền                                                                                          |
| OTP qua SMS như Figma ghi "gửi tới số 0986 ••• 668"           | Không có nhà cung cấp SMS; email là kênh duy nhất đang chạy                                                                                   |
| Gộp card ngân hàng vào form hồ sơ và `StickyFormBar`          | Hai luồng có hai bước xác nhận khác nhau; một nút Lưu cho cả hai buộc người dùng nhập OTP để đổi mô tả cửa hàng, hoặc ngược lại               |

## Phạm vi ảnh hưởng

- File chạm: xem `plan/11-vendor-settings-bank-change.md` §3.
- Blast radius (từ `codegraph_explore`):
  - `OtpService` — 4 call site trong `auth.module.ts`, `auth.service.ts`; test `auth.service.spec.ts`.
    Chuyển thành lớp mỏng, giữ tiền tố khoá, không đổi chữ ký public.
  - `UpdateVendorSelfProfileDto` — **không đổi**; DTO mới riêng cho ngân hàng.
  - `findBeneficiaries` — người gọi duy nhất là `FinancePayoutsService` lập kỳ; test
    `finance-writes.service.spec.ts`, `finance-rules.spec.ts`.
  - `finance-tax.repository.ts` — báo cáo thuế đọc số tài khoản; `tax-validation.rules.ts` không đổi.
- Có đổi hợp đồng API / schema không: **có** — năm endpoint mới, một bảng mới, một migration có
  backfill, đổi nguồn đọc của kỳ chi trả. DR **Đã chốt 2026-11-06**: người dùng chọn làm đầy đủ hai đầu và chấp nhận đề xuất của kiến trúc sư cho Q57–Q62 (xem `docs/ai/LANES.md` §3).

## Lệch Figma

| Figma                                                             | Dùng thay                                                        | Vì sao                                                                      |
| :---------------------------------------------------------------- | :--------------------------------------------------------------- | :-------------------------------------------------------------------------- |
| `497:42429` "Mã OTP đã gửi tới số 0986 ••• 668"                   | "Mã OTP đã gửi tới email `tr*****@gmail.com`"                    | Không có nhà cung cấp SMS                                                   |
| `497:42448` đồng hồ "Mã có hiệu lực trong 02:34"                  | Đồng hồ đếm ngược tới `otpExpiresAt` (tối đa 05:00)              | TTL thật của `OtpService` là 300 giây                                       |
| `497:42450` sáu ô OTP tự vẽ                                       | `OtpInput` của `shared/ui`                                       | Primitive đã có                                                             |
| Không vẽ tài khoản đang dùng                                      | Một dòng `DataList` "Tài khoản hiện tại" (đã che) phía trên form | Hộp cảnh báo nói "tài khoản hiện tại vẫn được sử dụng" mà không cho thấy nó |
| `497:42443` "Tên chủ tài khoản khớp hồ sơ pháp lý." là khẳng định | Giữ chữ như gợi ý nhập; server kiểm thật và trả 422 khi lệch     | Luật khớp tên đã chốt ở Q58                                                 |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không cần, không primitive mới
- [x] `docs/ai/LANES.md` — §3 thêm Q57–Q62
- [x] Khác: `plan/11-vendor-settings-bank-change.md` (kế hoạch thi công); `docs/ai/decisions/README.md`
- [x] Khi chốt: gạch Q47 trong `plan/10-platform-staff-roles.md` §6 và trỏ về DR này

## Ghi chú thi công (2026-11-06)

Cài đặt khác ba chỗ so với văn bản trên, cùng lý do thực dụng:

- `otpExpiresAt` và `resendAvailableAt` của `PendingChangeView` có thể là `null`: sau khi tải lại trang,
  mã đã hết hạn (5 phút) nhưng yêu cầu còn sống (15 phút), hoặc được phép gửi lại ngay. `null` cho
  web biết "hiện nút gửi lại" thay vì phải đoán từ một mốc thời gian đã qua.
- Đọc danh sách OWNER để gửi email "tài khoản đã đổi" đi qua `runAsAdmin('vendor bank change owner notice')`,
  vì `users` không đọc chéo người dùng được từ chế độ `vendor`. Truy vấn chỉ lấy OWNER `ACTIVE` của đúng
  gian hàng đó và chỉ chạy sau khi giao dịch đổi tài khoản đã commit.
- Migration `0046` chỉ backfill hồ sơ có ngân hàng nằm trong danh mục `banks`, số tài khoản 6–19 chữ số
  sau khi bỏ khoảng trắng và tên chủ tài khoản 2–100 ký tự; dòng không đạt ràng buộc không thể chèn và
  đọc là "chưa có tài khoản" cho tới khi OWNER khai qua luồng mới.
