---
id: DR-0003
title: Danh mục ngân hàng nhận tiền lên bảng `banks` với endpoint công khai, thay hằng số trong frontend
status: Đã chốt (phần nạp dữ liệu được thay bởi DR-0056)
date: 2026-10-17
lane: contract
author: Solution Architecture / Opus 5
scope: apps/web/src/features/vendor-onboarding/banks.ts, apps/api/src/core/database/schema/ (bảng banks mới), apps/api/src/modules/catalog/**, packages/shared-types/src/domain/vendor-application.schema.ts
---

## Bối cảnh

Lane `contract` nhận việc dựng endpoint công khai cho `banks`
(`plan/HANDOFF.md` §6 mục 3). Khảo sát cho thấy danh mục ngân hàng hiện là một hằng số
trong frontend: `PAYOUT_BANKS` tại `apps/web/src/features/vendor-onboarding/banks.ts:18`,
được `BANK_OPTIONS` map thành `SelectOption`
(`api/use-reference-data.ts:46`). Không có bảng `banks`, không có endpoint, không có cột mã
ngân hàng — `vendor_applications.bank_name` là text, và comment ngay trong `banks.ts:10` đã
ghi là một cột `bank_code` sẽ cho phép map tên đã lưu về một dòng danh mục mà không phải so
chuỗi.

Hệ quả hiện tại: `BANK_OPTIONS` đặt `value: bank.code` nhưng cột lưu là `bankName`. Tức giá
trị gửi lên là `'VCB'` trong khi tên cột và luật validate nói đây là tên ngân hàng.

## Quyết định

Danh mục ngân hàng chuyển thành bảng `banks` (`code`, `name`, `short_name`, `is_active`,
`sort_order`), nạp bằng `db:seed-master`, lộ ra bằng `GET /api/v1/banks` trong module
`catalog`, `@Public()` + `TransactionManager.runAsPublic`, cùng khuôn với endpoint provinces.
`vendor_applications` nhận thêm cột `bank_code` tham chiếu `banks.code`; `bank_name` giữ
nguyên làm bản chụp tên lúc nộp.

**Đã chốt ngày 2026-10-17** bởi người giữ sản phẩm. Đã thi công trong migration
`0015_loose_pestilence.sql`: bảng `banks`, cột `vendor_applications.bank_code`, RLS
(`public` đọc dòng `is_active`, chỉ `admin` ghi), trigger `updated_at`, thu hồi quyền DELETE
của vai runtime. Seed nạp 40 ngân hàng, lấy đúng danh sách đang có trong
`apps/web/src/features/vendor-onboarding/banks.ts`, thêm `shortName` suy ra từ phần trong
ngoặc của tên đăng ký.

## Vì sao

Hai lý do kiểm được, cả hai nằm trong code hôm nay.

Thứ nhất, giá trị đang gửi lên không khớp cột nhận nó: `value: bank.code` vào
`bankName`. Hoặc frontend phải gửi tên, hoặc backend phải có cột mã. Giữ nguyên là lưu
`'VCB'` trong một cột mà mọi chỗ đọc đều coi là tên ngân hàng để in ra cho người.

Thứ hai, danh mục ngân hàng đổi theo thực tế — sáp nhập, đổi tên, ngừng nhận chuyển khoản.
Nằm trong bundle frontend thì mỗi lần đổi là một lần build và deploy web; nằm trong bảng thì
là một dòng `UPDATE` và một lần hết hạn cache phía client (`REFERENCE_STALE_TIME`, một giờ,
`use-reference-data.ts:12`).

Giữ `bank_name` làm bản chụp vì tên ngân hàng tại thời điểm nộp hồ sơ là chứng cứ của hồ sơ
đó; danh mục đổi tên sau không được làm đổi nội dung một hồ sơ đã nộp.

## Phương án đã loại và vì sao

| Phương án                                                         | Vì sao loại                                                                                                                    |
| :---------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| Giữ hằng số trong frontend, không dựng endpoint                   | Mỗi lần danh mục đổi là một lần deploy web; và không sửa được chỗ lệch `code` vào cột `bank_name`                              |
| Giữ hằng số nhưng đổi `value: bank.code` thành `value: bank.name` | Vá đúng chỗ lệch với một dòng, nhưng file đó thuộc lane `vendor`, và vẫn để danh mục nằm trong bundle                          |
| Dựng endpoint đọc từ hằng số phía backend, không có bảng          | Vẫn phải deploy API để đổi một dòng danh mục, và không có chỗ nào đánh dấu một ngân hàng ngừng nhận chuyển khoản               |
| Thay `bank_name` bằng `bank_code`, không giữ cả hai               | Hồ sơ đã nộp sẽ đổi nội dung khi danh mục đổi tên — một hồ sơ là chứng cứ tại một thời điểm, không phải một view trên danh mục |

## Phạm vi ảnh hưởng

- File chạm (nếu được chốt): `apps/api/src/core/database/schema/banks.ts` (mới),
  `schema/vendor-applications.ts`, `schema/index.ts`, `seed-master-data.ts`,
  `apps/api/src/modules/catalog/**`, một migration mới trong `apps/api/drizzle/`,
  `packages/shared-types/src/domain/vendor-application.schema.ts`.
- `apps/web/src/features/vendor-onboarding/banks.ts` và `api/use-reference-data.ts` thuộc lane
  `vendor`. Lane `contract` **không** sửa chúng; ghi vào `docs/ai/LANES.md` cột "Chặn bởi"
  (rule 12 §E1).
- Blast radius (`codegraph_explore`): `BankReference` 1 call site, `PAYOUT_BANKS` chỉ đọc ở
  `use-reference-data.ts`. Bảng `banks` là bảng mới nên blast radius bằng không.
  `createVendorApplicationSchema` là nguồn luật cho cả bốn chỗ validate của
  `plan/01-plan.md` §6.
- Có đổi hợp đồng API / schema không: **có**. `just contract` đã chạy; `openapi.json` và
  `generated.ts` commit kèm.
- Hằng số `PAYOUT_BANKS` trong `apps/web` **vẫn còn**: file đó thuộc lane `vendor`. Danh sách
  nay tồn tại ở hai nơi cho tới khi lane `vendor` chuyển sang `GET /api/v1/banks`. Ghi ở
  `docs/ai/LANES.md` cột "Chặn bởi" của lane `vendor`.

## Lệch Figma (nếu có)

| Figma | Dùng thay | Vì sao                                        |
| :---- | :-------- | :-------------------------------------------- |
| —     | —         | Figma không nói danh mục ngân hàng lấy từ đâu |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không liên quan
- [x] `plan/HANDOFF.md` — §1 và §6 đã cập nhật
- [x] `docs/ai/LANES.md` — thêm câu hỏi mở §3 và cập nhật dòng lane `contract`
