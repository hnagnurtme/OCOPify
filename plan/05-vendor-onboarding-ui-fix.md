---
title: Sửa lệch giao diện luồng đăng ký HTX — từ /register tới màn chờ duyệt
description: Đối chiếu Figma với app đang chạy, liệt kê lỗi theo mức độ, và thứ tự sửa
status: done
updated: 2026-10-22
owner: Lane vendor
---

# Sửa lệch giao diện luồng đăng ký HTX

## 0. Cách đối chiếu

- Figma: section `Đăng ký HTX` `222:8979` (desktop `222:8980`, `263:9291`, `222:9345`, `222:9711`,
  `222:9899`, `222:11134`; mobile `661:46540`, `661:46466`, `661:46358`, `661:46327`) và section
  `auth` `264:9634` (desktop `268:10583`).
- App: dev server `:5173`, API chặn bằng stub e2e (`e2e/support/api-stub.ts`), chụp ở 1280×900 và
  390×844. Ảnh nằm ở scratchpad của phiên, không commit.
- Không xét lại các lệch đã chốt có lý do nghiệp vụ: địa chỉ hai cấp (DR-0002), bước 2 có đủ trường
  của schema (DR-0010), font Inter (quy trình Figma §4), nút Lưu nháp (DR-0020).

## 1. Lỗi phát hiện

### P0 — hỏng chức năng hoặc hiển thị sai rõ ràng

| #   | Màn              | Lỗi                                                                                                                                                                   | Chỗ                                                             |
| :-- | :--------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------- |
| 1   | Wizard `?step=1` | Card trống, không có nội dung, chỉ có thanh nút. `parseStep` chấp nhận 1 vì `VENDOR_APPLICATION_STEPS` có bước 1, nhưng trang không render gì cho bước 1.             | `hooks/use-wizard-step.ts:9`, `pages/vendor-apply-page.tsx:208` |
| 2   | Wizard mobile    | StepRail tràn ngang, nhãn bước 4 bị cắt ("Thiết lậ…"). Figma mobile không dùng rail, dùng thanh 4 đoạn + "Bước 2/4".                                                  | `shared/ui/step-rail.tsx:135`                                   |
| 3   | `/register`      | Icon đầu input (người, điện thoại, thư, khoá) không hiện; input vẫn chừa `pl-10` nên chữ lệch phải mà không có icon. Icon đặt tuyệt đối ở call site bị nền input che. | `features/auth/components/register-form.tsx:36-112`             |
| 4   | Mọi bước         | `StickyFormBar` đè lên giữa form (bước 2, 4) và lơ lửng dưới Card ở bước ngắn (1, 3), có bóng riêng, trông như khối rời.                                              | `pages/vendor-apply-page.tsx:259`                               |

### P1 — lệch bố cục so với Figma

| #   | Màn           | Figma                                                                                                                                          | App hiện tại                                                                               |
| :-- | :------------ | :--------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| 5   | StepRail      | 4 nút cách đều, nhãn canh giữa dưới nút; số `1 2 3 4`; bước đã qua là vòng xanh đặc kèm số                                                     | Nút đầu/cuối dính mép, khoảng cách không đều; số `01…04`; bước đã qua là dấu ✓ nền nhạt    |
| 6   | StepRail      | Bước chưa tới: vòng tròn đặc màu tối                                                                                                           | Vòng viền mảnh nền trắng                                                                   |
| 7   | Bước 2        | Lưới 2 cột: `Tên pháp nhân` + `Mã số thuế`; `Họ và tên` + `Số CCCD`                                                                            | Mọi trường một cột, form dài gấp đôi                                                       |
| 8   | Bước 2, 4     | Tiêu đề nhóm đánh số `1.` `2.` `3.`, cỡ nhỏ, có đường kẻ dưới                                                                                  | Không đánh số, cỡ chữ lớn hơn                                                              |
| 9   | Bước 2, 4     | Nhãn `Địa chỉ chi tiết` cách select phía trên một khoảng như các trường khác                                                                   | Nhãn dính sát select `Phường/Xã`                                                           |
| 10  | Bước 4        | Logo là ô tròn bên trái, `Tên gian hàng` + `Ảnh bìa` cột phải                                                                                  | `Tên gian hàng` một dòng, rồi Logo và Ảnh bìa hai ô bằng nhau                              |
| 11  | Bước 4        | `Số tài khoản` + `Tên chủ tài khoản` cùng một hàng                                                                                             | Mỗi trường một hàng                                                                        |
| 12  | Upload        | Icon mây trong đĩa tròn nhạt; "Nhấn để tải lên hoặc kéo thả vào đây"; dòng phụ chữ thường                                                      | Icon mũi tên trần; "Tải ảnh lên"; dòng phụ giãn chữ (tracking)                             |
| 13  | Tiêu đề Card  | Tiêu đề bước cỡ `heading`, mô tả nhỏ                                                                                                           | Tiêu đề cỡ `title`, nặng hơn Figma                                                         |
| 14  | Chữ           | Nhãn trường và nhãn rail không giãn chữ                                                                                                        | Nhãn rail, dòng phụ upload, hint có tracking rộng                                          |
| 15  | Màn chờ duyệt | Đĩa tròn + tiêu đề + đoạn cảm ơn; khung "Sàn OCOPify cam kết phản hồi trong vòng **24 giờ làm việc**"; nút chính full-width "Trở về trang chủ" | Thêm dãy chip StepChain và dòng "Tên pháp nhân"; nút viền nhỏ "Về trang chủ"; câu chữ khác |
| 16  | `/register`   | Thêm trường `Xác nhận mật khẩu`; SĐT và Email mỗi trường một hàng; nút Google nền trắng có viền                                                | Không có xác nhận mật khẩu; SĐT + Email cùng hàng; nút Google nền xanh nhạt                |

### P2 — mobile (390px)

| #   | Figma mobile                                                          | App hiện tại                          |
| :-- | :-------------------------------------------------------------------- | :------------------------------------ |
| 17  | App bar: "Đăng ký HTX" trái, logo phải; không có logo giữa và tagline | Logo + tagline giữa trang như desktop |
| 18  | Thanh tiến trình 4 đoạn + "Tên bước · Bước n/4"                       | StepRail tràn ngang (lỗi #2)          |
| 19  | Thanh nút cố định đáy màn: `Quay lại` + `Tiếp tục` full width         | StickyFormBar ba nút, đè nội dung     |
| 20  | Không có footer storefront                                            | Footer đầy đủ dưới form               |
| 21  | CCCD mặt trước/sau vẫn 2 cột                                          | Xếp một cột                           |

## 2. Quyết định đã chốt

Chủ sản phẩm đồng ý cả ba đề xuất dưới đây ngày 2026-10-22. Lý do và phương án bị loại ghi ở
[DR-0021](../docs/ai/decisions/0021-sua-lech-giao-dien-luong-dang-ky-htx.md).

Còn mở: thêm trường `Xác nhận mật khẩu` vào `/register` (lỗi #16) chạm schema đăng ký, nên tách
khỏi DR-0021 và chờ quyết định riêng. Các phần còn lại của lỗi #16 (bố cục, nút Google) vẫn làm ở
bước 2 của §3.

1. **Thanh nút** (lỗi #4, #19). Đề xuất: desktop đặt `Quay lại` / `Tiếp tục` trong đáy Card như
   Figma, `Lưu nháp` thành nút phụ cạnh `Quay lại`; mobile dùng thanh cố định đáy màn như Figma
   mobile. Lý do DR-0020 giữ sticky ("nút dưới nếp gấp") vẫn được giải quyết trên mobile, nơi form
   dài nhất.
2. **Bước 1 "Đăng ký"** (lỗi #1). Figma vẽ bước 1 là form tài khoản + OTP nằm trong wizard. App làm
   việc này ở `/register`, rồi chuyển vào `/vendor/apply`. Đề xuất: giữ `/register` (một luồng tài
   khoản duy nhất), bước 1 trên rail luôn ở trạng thái "đã xong" và không bấm được; `?step=1` chuyển
   về bước 2.
3. **Logo dọc** (lỗi DR-0020). Đề xuất: thêm biến thể `layout="stacked"` vào `cva` của `OcopifyLogo`
   thay vì sửa bố cục mặc định, nên sidebar và header storefront không đổi.

## 3. Thứ tự sửa

Mỗi bước một commit, kiểm `just lint-ui && just lint && just typecheck` và e2e smoke sau mỗi bước.

1. **Bước 1 trống** — `use-wizard-step.ts`: bước nhỏ hơn `FIRST_STEP` quy về `FIRST_STEP`; rail đánh
   dấu bước 1 `done`, không chọn được. Thêm case vào `e2e/wizard-step-url.spec.ts`.
2. **Icon `/register`** — chuyển 4 input sang prop `startIcon` của `Input`, bỏ `h-11 pl-10` và
   `rounded-overlay` ở call site (đồng thời gỡ vi phạm rule 11 §B3). SĐT và Email mỗi trường một
   hàng; nút Google nền trắng có viền. `Xác nhận mật khẩu` chưa làm (xem §2).
3. **StepRail** — nút cách đều và nhãn canh giữa; số không đệm `0`; bước đã qua là vòng đặc
   `bg-primary` kèm số; bước chưa tới là vòng đặc màu tối. `StepRail` chỉ có một call site
   (`vendor-apply-page.tsx`), nên đổi trong primitive không lan ra màn khác. Dưới `sm`, ẩn rail và
   hiện `WizardProgress` (component cục bộ, thanh 4 đoạn + "Bước n/4").
4. **Thanh nút** — desktop: nút trong đáy Card; mobile: `StickyFormBar` với `Quay lại` +
   `Tiếp tục`, `Lưu nháp` lên app bar mobile.
5. **Bố cục bước 2** — lưới `sm:grid-cols-2` cho cặp trường như Figma; tiêu đề nhóm đánh số; sửa
   khoảng cách nhãn `Địa chỉ chi tiết`.
6. **Bố cục bước 4** — logo tròn bên trái, tên + ảnh bìa bên phải; hàng `Số tài khoản` /
   `Tên chủ tài khoản`.
7. **`DocumentSlot`** — icon mây trong đĩa tròn nhạt, câu chữ theo Figma (khoá locale mới), bỏ
   tracking ở dòng phụ. Giữ giới hạn 10 MB theo DR-0001, không theo chữ "5MB" trong Figma.
8. **Tiêu đề Card và chữ** — tiêu đề bước về `text-heading`, bỏ tracking ở nhãn rail và hint.
9. **Màn chờ duyệt** — dựng theo `222:11134`: khung cam kết 24 giờ làm việc, nút chính full-width.
   StepChain và dòng "Tên pháp nhân" bỏ khỏi trạng thái `SUBMITTED`/`UNDER_REVIEW`; giữ cho các
   trạng thái khác nếu cần.
10. **Mobile** — `WizardLayout` dưới `sm`: app bar "Đăng ký HTX" + logo phải, ẩn tagline và
    footer; CCCD hai cột.
11. **Logo dọc** — prop `layout="stacked"` cho `OcopifyLogo`, chỉ `WizardLayout` dùng.
12. ~~**DR-0021**~~ — xong trước khi code (2026-10-22).

## 4. Kiểm sau khi xong

- Chụp lại 1280px và 390px cho bước 1–4, màn chờ duyệt và `/register`, đặt cạnh ảnh Figma.
- Không cuộn ngang ở 390px; control cao 44px; đi hết wizard bằng bàn phím.
- E2E smoke 5 kịch bản vẫn xanh.

## 5. Kết quả (2026-10-22)

- Bước 1–11 đã làm, mỗi bước một commit trên `refactor/ui`. Kiểm: 192 test web, 7 e2e smoke
  xanh, lint-ui sạch ở các file của luồng.
- Phát sinh trong lúc kiểm, đã sửa:
  - Người nộp chưa có hồ sơ nháp không tải được tệp: `upload()` thoát im lặng. Nay tệp được giữ ở
    trình duyệt và tự tải lên khi hồ sơ được lưu.
  - `persist()` thất bại khi bước 4 còn trống (`brandName: ''`), nên bước 2 của người mới không
    lưu được gì. Nay trường rỗng của bước 4 được bỏ qua.
  - Thêm xem trước ảnh, ngang hàng với tên tệp, không crop.
  - 3 e2e trong `wizard-step-url.spec.ts` đỏ từ commit `ffeb9d3`: `toHaveText` đọc cả số
    `aria-hidden` trong nút. Đổi sang `toHaveAccessibleName`.
- Còn mở:
  - `Xác nhận mật khẩu` ở `/register` (chạm schema đăng ký).
  - API chưa điền `signedUrl` cho tài liệu trong `GET /vendor-applications/me` (contract đã khai
    báo). Thiếu nó, ảnh đã tải lên ở phiên trước chỉ hiện tên tệp, không có ảnh xem trước.

## 6. Hai câu còn mở đã đóng (2026-10-22, [DR-0022](../docs/ai/decisions/0022-anh-tai-lieu-ho-so-va-xac-nhan-mat-khau.md))

- `signedUrl`: API trả đúng tên contract (trước đó là `downloadUrl`, nên cả trang admin cũng không mở
  được tài liệu), 600 giây cho chủ hồ sơ, 3.600 giây cho admin. Ô tải lấy bản mới nhất của mỗi loại.
- `Xác nhận mật khẩu`: thêm vào `/register`, chỉ kiểm ở trình duyệt; `RegisterDto` không đổi.
- Còn mở: tài liệu hồ sơ đang nằm trong bucket đọc công khai. Xem DR-0022 "Ngoài phạm vi".
