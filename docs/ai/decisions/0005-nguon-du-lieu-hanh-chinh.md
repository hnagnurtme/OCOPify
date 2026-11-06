---
id: DR-0005
title: Dữ liệu hành chính lấy từ dump `administrative-units.json`, danh sách tỉnh về đúng 34 đơn vị
status: Đã chốt (phần nạp dữ liệu được thay bởi DR-0056)
date: 2026-10-17
lane: contract
author: Solution Architecture / Opus 5
scope: apps/api/data/administrative-units.json, apps/api/src/core/database/seed-master-data.ts
---

## Bối cảnh

[DR-0002](0002-dia-chi-lay-hang-hai-cap.md) chốt địa chỉ lấy hàng hai cấp và dựng bảng
`wards`, nhưng bảng rỗng: dữ liệu phường/xã không nằm trong repo và cũng không nằm trong hằng
số tỉnh thành của seed. Người giữ sản phẩm chỉ sang repo `/Users/anhnon/Viot/rts`, nơi có
`apps/api/src/core/database/data/administrative-units.json` — 3.355 dòng gồm 34 tỉnh thành và
3.321 phường/xã, hai cấp, đúng mô hình sau NQ 202/2025/QH15.

Đối chiếu dump với hằng số `PROVINCES_34` của OCOPify lộ ra một thứ khác: hằng số đó có **40**
dòng, không phải 34. Tám dòng là tỉnh đã bị sáp nhập và không còn tồn tại (Quảng Bình, Bình
Định, Bình Thuận, Bình Dương, Bà Rịa - Vũng Tàu, Long An, Tiền Giang, Trà Vinh), trong khi hai
đơn vị **còn tồn tại** lại thiếu (Quảng Trị, Vĩnh Long).

## Quyết định

1. `apps/api/data/administrative-units.json` là nguồn dữ liệu hành chính của repo này, commit
   vào git, nạp bởi `db:seed-master`. Đường dẫn đọc từ `OCOP_ADMIN_UNITS` nếu cần trỏ chỗ khác.
2. Hằng số đổi tên thành `PROVINCES` và còn **đúng 34 dòng**: bỏ tám tỉnh đã sáp nhập, thêm
   `QT` (Tỉnh Quảng Trị, `BTB_DHMT`) và `VL` (Tỉnh Vĩnh Long, `DBSCL`).
3. Khoá nối giữa hai danh sách là **tên tỉnh**, vì dump dùng mã số (`01`, `04`) còn repo này
   dùng mã chữ (`HN`, `CB`) và các bảng khác đã trỏ tới `provinces.id`. Tên nào có trong dump
   mà không có trong `PROVINCES` thì seed in cảnh báo, không bỏ qua im lặng.
4. Tỉnh không còn trong `PROVINCES` thì seed đặt `is_active = false`, **không** xoá.
5. `PROVINCE_MAPPING` (tên tỉnh trong dữ liệu crawler → mã tỉnh) trỏ tên cũ sang đơn vị đã
   nhận nó: Quảng Bình → `QT`, Bình Định → `GL`, Phú Yên → `DLK`, Bình Thuận → `LD`, Bình
   Dương và Bà Rịa - Vũng Tàu → `HCM`, Long An → `TNIN`, Tiền Giang → `DT`, Bến Tre và Trà
   Vinh và Vĩnh Long → `VL`.

Kết quả đo sau khi chạy: 34 tỉnh, 3.321 phường/xã, 40 ngân hàng, tất cả đọc được ở
`accessMode: 'public'`.

## Vì sao

Giữ một file commit thay vì gọi API công khai: CI không có internet ra ngoài, và một danh mục
hành chính đổi giữa lúc seed đang chạy tệ hơn một danh mục đổi trong một lần review. Lý do này
lấy nguyên từ `rts`, nơi cùng file đó được migrate theo cùng cách.

Tắt chứ không xoá tám tỉnh cũ: bảng khác trỏ tới chúng bằng `id`, và một hồ sơ nộp tháng trước
có thể đã ghi tên một trong số đó. `is_active = false` lấy chúng ra khỏi mọi danh sách công
khai mà vẫn đọc được lịch sử; `DELETE` thì không, và vai runtime cũng không có quyền đó.

Nối bằng tên chứ không bằng mã: hai hệ mã khác nhau, và mã chữ của repo này đã nằm trong
database cùng với mọi khoá ngoại trỏ vào. Đổi mã là viết lại quan hệ; nối bằng tên thì không
đổi gì và vẫn phát hiện được lệch.

`PROVINCE_MAPPING` phải trỏ sang đơn vị còn tồn tại, nếu không 1/3 gian hàng trong dữ liệu
crawler sẽ gắn vào một tỉnh đã bị tắt — tức một địa chỉ giao hàng không còn trên bản đồ.

## Phương án đã loại và vì sao

| Phương án                                   | Vì sao loại                                                                                                     |
| :------------------------------------------ | :-------------------------------------------------------------------------------------------------------------- |
| Chuyển `provinces.code` sang mã số của dump | Đổi mã là đổi khoá mà `PROVINCE_MAPPING` và dữ liệu đang có dựa vào, không đổi lấy gì                           |
| Giữ 40 dòng, chỉ thêm phường/xã             | Tám tỉnh đã sáp nhập không có phường/xã trong dump, nên chúng thành tỉnh rỗng trong ô chọn — chọn vào là bế tắc |
| Xoá hẳn tám tỉnh cũ                         | Có khoá ngoại trỏ tới; và mất dấu địa chỉ của hồ sơ nộp trước ngày sáp nhập                                     |
| Gọi provinces.open-api.vn lúc seed          | CI không ra được internet, và danh mục đổi giữa lúc chạy thì không ai thấy                                      |
| Để seed bỏ qua im lặng tỉnh lạ trong dump   | Lệch hai danh sách sẽ biểu hiện thành "thiếu phường", một thứ rất khó truy                                      |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/data/administrative-units.json` (mới, 541 KB),
  `apps/api/src/core/database/seed-master-data.ts`.
- Blast radius: `PROVINCES` chỉ dùng trong seed. `PROVINCE_MAPPING` dùng ở ba chỗ trong seed
  (gian hàng, sản phẩm, câu chuyện). Không file nào ngoài seed đọc hai hằng số này.
- Có đổi hợp đồng API / schema không: **không**. Chỉ dữ liệu và seed.

## Lệch Figma (nếu có)

| Figma | Dùng thay | Vì sao                     |
| :---- | :-------- | :------------------------- |
| —     | —         | Figma không nói về dữ liệu |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — §4d cập nhật theo nguồn dữ liệu mới
- [x] `plan/HANDOFF.md` — bỏ ghi chú "bảng `wards` đang rỗng"
- [ ] `docs/rules/11-ui-design-system.md` — không liên quan
