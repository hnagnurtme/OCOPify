---
id: DR-0039
title: Màn Tổng quan chỉ đọc bốn endpoint đã có, và khối nào không có dữ liệu thì bị bỏ chứ không được thêm endpoint
status: Đã chốt
date: 2026-10-27
lane: vendor-ui
author: Implementer / Opus 5
scope: apps/web/src/features/vendor-dashboard/**, apps/web/src/features/{vendor-orders,vendor-finance,vendor-catalog}/index.ts, apps/web/src/lib/i18n/locales/{vi,en}/vendorDashboard.json, apps/web/src/lib/i18n/index.ts
---

## Bối cảnh

Bước 6 của [`plan/08-vendor-orders-finance-dashboard.md`](../../../plan/08-vendor-orders-finance-dashboard.md) §6:
thay `EmptyState` + `comingSoon` ở `apps/web/src/features/vendor-dashboard/pages/vendor-dashboard-page.tsx`
bằng nội dung Figma `200:13299`. Plan §4.3 ra một ràng buộc cứng: **không thêm endpoint
mới**, mọi số liệu lấy từ bốn đường dẫn mà hai lane trước đã dựng
(`GET /vendor/orders/stats`, `GET /vendor/orders?limit=5`,
`GET /vendor/finance/summary`, `GET /vendor/finance/revenue-series`).

Ba chỗ buộc phải quyết. Thứ nhất, `Health-Widget` của bảng §4.3 đòi "điểm đánh giá trung
bình", mà không endpoint nào trong bốn cái đó trả điểm đánh giá. Thứ hai, `/vendor/finance/**`
được gác bằng `can('manage', 'Payout')` ở mức lớp
(`apps/api/src/modules/vendor-finance/vendor-finance.controller.ts:42`), tức một phiên STAFF
gọi vào sẽ nhận 403 — trong khi plan nói STAFF vẫn mở được màn này. Thứ ba, barrel của
`features/vendor-orders` và `features/vendor-finance` chỉ export page, nên lane này không có
đường hợp lệ nào để đọc hook của hai feature đó.

## Quyết định

1. Khối tiền — hai thẻ KPI tiền và `Chart-Container` — nằm trong component riêng, và trang chỉ
   render component đó bên trong `<CanAction I="manage" a="Payout">`. Query sống **bên trong**
   component, không nằm ở trang.
2. `Health-Widget` có ba chỉ số, không bốn: đơn chờ xác nhận còn trong hạn, đơn đã giao hoặc
   hoàn tất, tỉ lệ đơn bị huỷ. **Điểm đánh giá trung bình bị bỏ khỏi màn.**
3. `GET /vendor/orders/stats` được gọi đúng một lần, ở trang, rồi truyền xuống ba khối đọc nó
   (`Alert-SLA`, hai thẻ KPI đếm việc, `Health-Widget`).
4. Barrel của `vendor-orders` và `vendor-finance` thêm export **hook và kiểu**, không export
   component; barrel của `vendor-catalog` thêm export `useVendorCertifications`.
   `features/vendor-dashboard` không nhập đường dẫn sâu nào.
5. Khoảng thời gian do server quyết (ba mươi ngày gần nhất), hằng số `DASHBOARD_PERIOD` rỗng;
   màn Tổng quan **không** có bộ lọc ngày và **không** có bộ chọn mức gom.

## Vì sao

1. Gác bằng `CanAction` bọc component chứ không bằng điều kiện bên trong nó, vì câu hỏi không
   phải "vẽ hay không vẽ" mà "gọi hay không gọi". `CanAction` ở chế độ `hide` trả `null` nên
   children không được render, nên hook bên trong không chạy, nên hai request kia không bao giờ
   rời trình duyệt. Nếu đặt điều kiện bên trong component thì hook vẫn chạy trước khi điều kiện
   kịp nói gì, và một phiên STAFF mở Tổng quan sẽ thấy dải lỗi đỏ của hai request 403 trên một
   màn mà plan nói họ được phép mở. Chuỗi `a="Payout"` là đúng chỗ ở đây, khác hẳn với
   `subject('Order', row)` của DR-0037: ở đây câu hỏi là "vai này có được xem tiền của gian hàng
   đang thao tác không", mà `can('manage', 'Payout', { vendorId })` chỉ cấp cho OWNER
   (`packages/shared-types/src/auth/ability.ts:89`) và phiên luôn gắn đúng một `vendorId`.
2. Không endpoint nào trong bốn cái được phép gọi trả điểm đánh giá. Dựng khối đó buộc phải
   hoặc thêm endpoint (plan cấm), hoặc gọi sang bề mặt review của `features/vendor-ops` (barrel
   ở đó chỉ export page, và mở thêm một nguồn dữ liệu thứ năm cho một màn tổng hợp là cách một
   dashboard bắt đầu kéo theo cả ứng dụng), hoặc in một con số giả. Bỏ khối và ghi lại là lựa
   chọn duy nhất còn lại — đúng chữ của plan §4.3: "bỏ khối và ghi vào DR".
3. `useVendorOrderStats` có một query key duy nhất nên TanStack Query vẫn gộp request dù gọi ba
   lần; nhưng ba lần gọi là ba `data` có thể lệch nhau trong một lần render khi cache bị
   invalidate giữa chừng, và một dải cảnh báo nói "2 đơn quá hạn" bên trên một thẻ KPI nói con
   số khác là lỗi không ai tái hiện được. Một lần gọi, truyền xuống.
4. `eslint-plugin-boundaries` (`packages/eslint-config/react.js:51`) cấm nhập vào trong một
   feature khác ngoài `index.ts`. Hook và kiểu đi qua barrel giữ nguyên tinh thần rule 04 §A2:
   cái bị cấm đi qua ranh giới là **component**, vì component là thứ hai feature sẽ dùng chung
   mà không ai quyết định. Ba barrel đều được ghi chú tại chỗ nói rõ ai đọc và vì sao.
5. DR-0038 đã chốt đúng câu này cho `/vendor/finance`. Màn Tổng quan mà tự có bộ lọc ngày sẽ
   làm hai màn cùng chữ "doanh thu kỳ" nói hai con số khác nhau, và không màn nào sai.

## Phương án đã loại và vì sao

| Phương án                                                         | Vì sao loại                                                                                                                                                           |
| :---------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Thêm `GET /vendor/dashboard/overview` gom sẵn mọi số              | `plan/08` §4.3 cấm thẳng, và §3.3 giải thích vì sao bước 6 nằm sau bước 2 và 3: dashboard gọi lại endpoint tổng hợp của hai module kia, không dựng truy vấn thứ ba    |
| Thêm điểm đánh giá bằng cách gọi bề mặt review của `vendor-ops`   | Nguồn dữ liệu thứ năm cho một màn mà plan đã khoá ở bốn; barrel `vendor-ops` cũng chỉ export page                                                                     |
| Để `useFinanceSummary` chạy rồi ẩn thẻ khi `isError`              | Hook chạy nghĩa là request đã gửi; một phiên STAFF sẽ bắn hai request 403 mỗi lần mở trang, và log bảo mật sẽ đầy 403 của chính người dùng hợp lệ                     |
| Render thẻ KPI tiền rỗng (gạch ngang) cho STAFF                   | `plan/08` §4.3 nói thẳng "không render thẻ rỗng". Một thẻ "Số dư khả dụng: —" đọc ra là số dư bằng không, không phải là không được xem                                |
| Export `RevenueChartCard` của `vendor-finance` và dùng lại        | Component qua ranh giới feature là đúng cái rule 04 §A2 cấm, và thẻ ở đó mang `SegmentedControl` chọn mức gom — một điều khiển mà màn Tổng quan vừa quyết là không có |
| Export `CertificationAlert` của `vendor-catalog` thay vì chỉ hook | Cùng lý do trên. Hai màn nói hai câu khác nhau: màn sản phẩm nói về sản phẩm bị ẩn, màn Tổng quan dẫn người dùng sang hồ sơ chứng nhận                                |
| Đưa `useVendorOrderStats` vào từng khối cho gọn                   | Xem phần "Vì sao" mục 3                                                                                                                                               |
| Thêm thư viện vẽ biểu đồ cho `Chart-Container`                    | Mang theo thang màu riêng, tức một hệ thiết kế thứ hai cạnh `globals.css` (rule 11). DR-0038 đã loại đúng phương án này cho màn Doanh số                              |

## Phạm vi ảnh hưởng

- File chạm: `apps/web/src/features/vendor-dashboard/{format.ts,period.ts}` (mới),
  `apps/web/src/features/vendor-dashboard/components/**` (bảy file mới),
  `apps/web/src/features/vendor-dashboard/pages/vendor-dashboard-page.tsx` (viết lại),
  `apps/web/src/features/vendor-orders/index.ts`,
  `apps/web/src/features/vendor-finance/index.ts`,
  `apps/web/src/features/vendor-catalog/index.ts` (mỗi file thêm một khối export),
  `apps/web/src/lib/i18n/locales/{vi,en}/vendorDashboard.json` (mới),
  `apps/web/src/lib/i18n/index.ts` (bốn dòng khai namespace, theo DR-0012 Q15),
  `apps/web/test/vendor-dashboard-page.test.tsx` (mới).
- Blast radius: `VendorDashboardPage` chỉ có một call site là `router.tsx`, không bị chạm.
  Ba barrel chỉ **thêm** export, không đổi và không xoá export nào đang có, nên không call site
  nào của ba feature kia đổi hành vi. Không primitive nào trong `shared/ui` bị sửa, không chạm
  `globals.css`.
- Có đổi hợp đồng API / schema không: **không**. Không thêm endpoint, không sửa DTO, không
  migration, không chạm `apps/api/**` và không chạm `packages/**`. `just contract` không được
  chạy và `openapi.json` không đổi — đó là bằng chứng ràng buộc của plan đã được giữ.
- File hội tụ của bước 7 (`router.tsx`, `nav.ts`, `app.module.ts`, `locales/*/nav.json`) **không
  bị chạm**. Route `/vendor` đã tồn tại sẵn.

## Lệch Figma

Phiên này **không có tool Figma**, nên màn được dựng theo bảng khối của `plan/08` §4.3 và theo
primitive của các màn vendor đã có (`vendor-ops`, `vendor-orders`, `vendor-finance`).
**Độ khớp pixel với `200:13299` chưa được đối chiếu.** Phiên nào có tool Figma nên đo lại và ghi
bảng lệch vào đây.

| Figma                                       | Dùng thay                                                                          | Vì sao                                                                                                            |
| :------------------------------------------ | :--------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| `Health-Widget` có điểm đánh giá trung bình | Ba chỉ số lấy từ `/vendor/orders/stats`: trong hạn, đã giao/hoàn tất, tỉ lệ huỷ    | Không endpoint nào trong bốn endpoint được phép gọi trả điểm đánh giá (`plan/08` §4.3)                            |
| `KPI-Grid` bốn thẻ cho mọi người xem        | Hai thẻ đếm việc cho mọi vai; hai thẻ tiền chỉ OWNER thấy, STAFF thấy hàng hai thẻ | `can('manage', 'Payout')` chỉ cấp cho OWNER, và `/vendor/finance/**` cũng gác bằng đúng quyền đó                  |
| `Chart-Container` vẽ bằng thư viện biểu đồ  | Thẻ `div` trên nền token, kèm bảng số mở được bằng `<details>`                     | Cùng lý lẽ DR-0038: thư viện biểu đồ mang theo thang màu riêng                                                    |
| (chưa đối chiếu được các số đo cụ thể)      | `Card`, `Alert`, `ProgressBar`, `Badge`, `Skeleton`, `EmptyState` của `shared/ui`  | Cùng bộ primitive mà `/vendor/orders` và `/vendor/finance` dùng, để ba màn cùng sidebar không trôi ra ba kiểu thẻ |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không cần: không primitive mới, không token mới,
      không biến thể mới.
- [ ] `plan/HANDOFF.md` — không cập nhật: tài liệu đó thuộc `plan/01` và ghi trạng thái đợt năm
      vào đó sẽ gây hiểu nhầm, cùng lý do DR-0037 đã nêu.
- [x] `docs/ai/LANES.md` — dòng lane `vendor-ui` của đợt năm.
- [x] `docs/ai/decisions/README.md` — một dòng mục lục.
