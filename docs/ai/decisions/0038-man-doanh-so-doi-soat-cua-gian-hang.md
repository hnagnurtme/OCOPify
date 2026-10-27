---
id: DR-0038
title: Màn Doanh số & Đối soát đọc sổ cái theo từng đơn, và nói đúng cơ chế chi trả thay vì mã kỳ
status: Đã chốt
date: 2026-10-27
lane: vendor-finance
author: Implementer / Opus 5
scope: apps/api/src/modules/vendor-finance/**, apps/web/src/features/vendor-finance/**, apps/web/src/lib/i18n/locales/{vi,en}/vendorFinance.json
---

## Bối cảnh

`plan/08-vendor-orders-finance-dashboard.md` §4.2 giao bốn endpoint chỉ đọc và màn
`/vendor/finance` dựng theo Figma `200:14226`. Hai chỗ Figma vẽ một thứ mà dữ liệu không có:
`Payout-Notice` ghi mã kỳ đối soát, và `Bank-Widget` vẽ một tài khoản nhận tiền mà bảng
`vendors` không giữ. Thêm một chỗ nữa không nằm trong plan: bộ xuất OpenAPI chỉ nhìn thấy
controller đã đăng ký trong `AppModule`, mà `apps/api/src/app.module.ts` là file hội tụ của
bước 7.

## Quyết định

1. `Payout-Notice` in ra cơ chế thật — giao thành công, giữ thêm `payoutPolicy.holdHours` giờ,
   đối soát COD đã `SETTLED`, không có tranh chấp mở, rồi giải ngân — và số giờ đến từ phản hồi
   `GET /vendor/finance/summary`, không phải một chuỗi cứng trong giao diện.
2. `Bank-Widget` đọc tài khoản nhận tiền từ `GET /api/v1/vendor-applications/me` và chỉ hiển
   thị, có che số tài khoản. Không có nút sửa.
3. Biểu đồ doanh thu dựng bằng thẻ `div` trên nền token, kèm một bảng số có thể mở ra, thay vì
   thêm thư viện vẽ biểu đồ.
4. Khoảng thời gian mặc định của cả bốn endpoint là ba mươi ngày gần nhất, do server quyết, và
   giao diện không dựng bộ lọc ngày nào.
5. Module được đăng ký vào `apps/api/src/app.module.ts` trong **một commit riêng**, hai dòng.

## Vì sao

1. `EscrowSchedulerService.processEligiblePayouts` lặp từng sub-order và `recordVendorPayout`
   ghi một hàng `vendor_ledger_entries` khoá theo `VENDOR_PAYOUT_RECORD:SUB_ORDER:<id>`. Không
   có bảng kỳ, không có cột kỳ, kể cả trong `metadata` — `bankTransferRef` mang mã đơn. In
   "Kỳ 1 tháng 02/2026" là in một con số không ai tra ngược được. Đưa số giờ giữ xuống từ API
   giữ cho giao diện và `ESCROW_HOLD_DURATION_MS` không trôi khỏi nhau trong im lặng.
2. `vendor_applications_access_policy` chỉ có nhánh `admin` và `customer`; trong chế độ truy cập
   `vendor` bảng này trả về không hàng nào. Nên một endpoint dưới `/vendor/finance` không thể
   trả tài khoản ngân hàng, còn bản ghi hồ sơ của chính người nộp thì đọc được. Mở nhánh
   `vendor` cho bảng đó là một migration, mà migration thuộc lane `contract` (AGENTS.md §15).
3. Một thư viện biểu đồ mang theo thang màu riêng, tức một hệ thiết kế thứ hai cạnh
   `globals.css` (rule 11). Màn này cần đúng một chuỗi tổng theo mốc thời gian.
4. Figma `200:14226` không vẽ bộ lọc ngày. Tự thêm một bộ lọc là tự đặt ra định nghĩa thứ hai
   của chữ "kỳ" ngay trên màn hình vừa bỏ mã kỳ đi.
5. Xem bảng "Phương án đã loại".

## Phương án đã loại và vì sao

| Phương án                                                                | Vì sao loại                                                                                                                                                         |
| :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gom `vendor_ledger_entries` theo tháng để dựng lại "kỳ" ở tầng đọc       | Một kỳ dựng ở tầng đọc không khớp với bất kỳ lần chuyển khoản thật nào; gian hàng đối chiếu sao kê ngân hàng sẽ thấy lệch và không có mã nào để tra                 |
| Tạo bảng `vendor_payouts` và sửa `EscrowSchedulerService` để gom theo kỳ | `plan/08` §0 đã chốt Đường A. Chuyển sang chi trả gộp là một đợt riêng và vẫn là câu hỏi nghiệp vụ chưa ai trả lời (`plan/08` §7 câu 2)                             |
| Hardcode 72 giờ trong chuỗi i18n                                         | Hai nguồn sự thật cho cùng một con số, và nguồn trong giao diện không ai sửa khi `ESCROW_HOLD_DURATION_MS` đổi                                                      |
| Thêm endpoint `/vendor/finance/bank-account` đọc bằng `runAsAdmin`       | Bỏ qua RLS để đọc dữ liệu của chính gian hàng là mở một lối đi admin mà không ai gác; `runAsAdmin` là escape hatch, không phải cách đọc dữ liệu nghiệp vụ           |
| Cho `Bank-Widget` sửa tài khoản                                          | Đổi tài khoản nhận tiền phải qua xác minh; `plan/08` §4.2 để việc đó cho đợt sau                                                                                    |
| Để `app.module.ts` nguyên vẹn và không chạy `just contract`              | `openapi.json` không có bốn đường dẫn mới thì bước 5 không có kiểu nào để dùng, mà bước 5 cũng là việc của lane này. Hai bước cùng một lane không thể chặn lẫn nhau |
| Đăng ký tạm, chạy `just contract`, rồi hoàn nguyên `app.module.ts`       | `openapi.json` khi đó mô tả những đường dẫn mà mã nguồn trên nhánh không phục vụ — công việc `openapi-drift` của CI sẽ đỏ, và sự lệch đó không hiện ở đâu cả        |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/modules/vendor-finance/**` (mới), `apps/api/src/app.module.ts` (hai
  dòng, commit riêng), `packages/api-contract/{openapi.json,src/generated.ts}` (sinh lại),
  `apps/web/src/features/vendor-finance/**` (mới),
  `apps/web/src/lib/i18n/locales/{vi,en}/vendorFinance.json` (mới),
  `apps/web/src/lib/i18n/index.ts` (bốn dòng khai namespace, theo DR-0012 Q15),
  `apps/web/test/vendor-finance-page.test.tsx` (mới).
- Blast radius: không sửa primitive nào trong `shared/ui`, không sửa `globals.css`, không sửa
  schema, không migration. Module API mới không được module nào khác import.
- Có đổi hợp đồng API / schema không: **có**, nhưng chỉ là **thêm** bốn đường dẫn mới và bốn
  schema phản hồi mới; không sửa và không xoá đường dẫn nào đang có. Không chạm
  `packages/shared-types/**`.

## Lệch Figma

| Figma                                                                    | Dùng thay                                                                              | Vì sao                                                                               |
| :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- |
| `Payout-Notice`: "Kỳ 1 tháng 02/2026", "thanh toán tiếp theo ngày 15/02" | Năm bước của cơ chế escrow, số giờ giữ lấy từ API                                      | Không có bản ghi kỳ nào để đọc (`plan/08` §3.2)                                      |
| `Payouts-Table-Card`: một dòng là một đợt chi trả                        | Một dòng là một đơn hàng con đã quyết toán; cột mã đơn là link sang `/vendor/orders/…` | `recordVendorPayout` ghi một bút toán cho mỗi đơn                                    |
| Nút "Sao kê chi tiết" mở màn sao kê riêng                                | Mã đơn trong bảng là một liên kết sang chính đơn đó                                    | Sao kê của một dòng chính là chi tiết đơn hàng con (`plan/08` §3.2)                  |
| `Bank-Widget` có nút sửa                                                 | Chỉ hiển thị, số tài khoản che bốn số cuối                                             | Đổi tài khoản nhận tiền phải qua xác minh, ngoài phạm vi đợt này                     |
| Không vẽ bộ chọn ngày/tuần/tháng cho biểu đồ                             | `SegmentedControl` ba mức, lưu ở `?granularity=`                                       | Một chuỗi ba mươi điểm theo ngày không đọc được ở mức quý; mức gom là lựa chọn người |

### Đối chiếu Figma `200:14226` — phiên có tool Figma, 2026-10-27

Màn được dựng lần đầu bởi một phiên không đọc được Figma. Lượt này đọc thật
`200:14224` / `200:14226` / `221:8545` / `221:8559` và so từng khối.

**Đã sửa theo Figma:**

| Khối                | Figma                                                                                      | Trước                                                      | Nay                                                                                                                                                               |
| :------------------ | :----------------------------------------------------------------------------------------- | :--------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Header-Right`      | Chip "Cửa hàng Hoạt động" (`221:8556`)                                                     | Không có chip trên màn này                                 | `ShopStatusChip` qua `titleAdornment`, như màn Tổng quan                                                                                                          |
| `KPI-Grid`          | Bốn thẻ không icon: nhãn 13 → số 24 extrabold → chú thích 12 kèm mũi tên, tông thương hiệu | Chip icon vuông bên trái, nhãn viết hoa `text-caption`     | Bỏ chip icon; nhãn `text-label`, số `text-title font-extrabold`, chú thích có `ArrowUpRight`                                                                      |
| `KPI-Grid` nội dung | Tổng doanh thu tháng · Chờ giải ngân Escrow · Đã chi trả thực tế · Cước cấn trừ & Phí      | Số dư khả dụng · Đang giữ escrow · Doanh thu kỳ · Hoa hồng | Đúng bốn ô của Figma (`periodRevenueMinor`, `heldEarningsMinor`, `periodPaidOutMinor`, `periodCommissionMinor`); số dư khả dụng xuống dòng chú thích của ô thứ ba |
| `Payouts-Table`     | Cột cuối là chip trạng thái (`221:8649`)                                                   | Không có cột trạng thái                                    | Thêm cột `status`, chip `success` "Đã chi trả"                                                                                                                    |
| Card padding        | 20px (`221:8565`, `221:8629`)                                                              | `Card` mặc định 16px                                       | `p-5` cho các thẻ KPI                                                                                                                                             |

**Đã khớp sẵn, không phải sửa:** nền `Payout-Notice` (`#EAF7F0` = `bg-primary-light`
của `Alert tone="info"`), bo góc 12px của thẻ = `rounded-surface`, thứ tự năm khối
trong `Main-Scroll`, `Bank-Widget` cột hẹp bên phải biểu đồ, nền `#F8FAFC` của
hàng tiêu đề bảng = `bg-muted` trong `DataTable`.

**Figma vẽ nhưng API không có dữ liệu — không dựng:** bốn cột tiền của
`Payouts-Table-Card` ("Tổng doanh thu", "Phí sàn (3%)", "Cước cấn trừ",
"Voucher HTX"). `VendorPayoutPageResponseDto` chỉ trả `amountMinor`,
`balanceAfterMinor`, `bankTransferRef`, `description`, `settledAt` cho mỗi bút
toán — bốn số kia nằm trên `sub_orders`, không trên `vendor_ledger_entries`.
Muốn có thì phải join thêm ở `vendor-finance.repository.ts` và đổi DTO, tức đổi
hợp đồng; nằm ngoài lượt đối chiếu hình thức này.

**Cố ý giữ khác (ngoài hai điểm đã chốt ở trên):** chữ "Kỳ đối soát" ở cột đầu
đổi thành "Mã đơn" — cùng lý do mỗi dòng là một đơn.

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không cần: không thêm primitive, không thêm token
- [ ] `plan/HANDOFF.md` — không cần: `plan/08` không nằm trên nhánh gốc của HANDOFF
- [x] `docs/ai/LANES.md` — thêm dòng lane `vendor-finance` của đợt năm và mục §4s
