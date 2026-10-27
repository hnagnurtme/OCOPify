---
id: DR-0026
title: 'Bề mặt tự phục vụ của gian hàng: tiền tố key ảnh của R2 giữ nguyên, một endpoint cho cả trả lại lẫn thu hồi chứng nhận, và thao tác theo lô chạy bằng n request'
status: Đã chốt
date: 2026-10-22
lane: vendor-ops
author: Implementer / Opus 5
scope: apps/api/src/modules/{vendors,media,products}/**, apps/web/src/features/vendor-ops/**, apps/api/drizzle/0025_vendor_ops_foundation.sql
---

## Bối cảnh

Đợt bốn thi công `plan/06-vendor-selfserve.md` và `plan/07-vendor-compliance-aftersales.md`.
Mười một câu nghiệp vụ đã chốt ở [DR-0024](0024-be-mat-tu-phuc-vu-cua-gian-hang.md) và
[DR-0025](0025-media-gian-hang-chung-nhan-attp-va-phieu-ho-tro.md); DR này **không** mở lại câu nào
trong số đó. Nó ghi lại năm quyết định ở tầng thi công mà hai plan để ngỏ, và một chỗ cố ý lệch
bảng ánh xạ của DR-0025 vì hạ tầng lưu trữ hiện có quyết định hình dạng key.

## Quyết định

**1. Tiền tố key của ảnh giữ nguyên theo `R2StorageService`, không đổi sang `vendor-branding/` và
`vendor-products/`.** Ảnh đi qua `createMediaUpload` → `finalizeMediaUpload`, và hàm đó tự sinh key
`media/staging/<uuid>` rồi `media/public/<uuid>.webp` sau khi giải mã, xoá EXIF và mã hoá lại
(`r2-storage.service.ts:184-205`). Tài liệu chứng nhận **đúng** theo DR-0025: tiền tố
`vendor-certifications/`, và `bucketFor` nhận thêm tiền tố đó để định tuyến sang bucket private ở
cả bốn thao tác. Phần quan trọng của DR-0025 Q27 — bucket nào, `visibility` nào, `status` nào, và
client không gửi thứ nào trong ba — được thi công nguyên vẹn.

**2. Một endpoint cho cả "trả lại" lẫn "thu hồi".** `plan/07` §3.3 cho bề mặt sàn đúng ba endpoint,
trong đó `DELETE admin/vendor-certifications/:id/verification` là "thu hồi", nhưng bảng cột ở §3.2
có `rejection_reason` cho hồ sơ bị trả. Hai việc đó là một hành vi ở hai thời điểm, nên chúng dùng
chung endpoint: hồ sơ đang `PENDING` chuyển sang `REJECTED`, hồ sơ đang `VERIFIED` chuyển sang
`REVOKED`. Máy chủ chọn theo trạng thái nó đọc được; màn hình không phải biết.

**3. `code` của voucher khoá cùng bốn trường kia khi đã có lượt dùng.** `plan/06` §4.1 ràng buộc 2
liệt kê bốn trường giá trị và nói rõ sau khi có lượt dùng thì chỉ còn `expires_at`, `usage_limit`
và `is_active` sửa được. Mã voucher nằm trong tay người mua, nên đổi nó là cùng một kiểu bội ước
với đổi mức giảm. Khi `used_count = 0` thì mã vẫn sửa được, và mã trùng vẫn trả `409`.

**4. Thao tác theo lô ở `/vendor/products` chỉ có hai hành động: `Gửi duyệt` và `Tạm ẩn`.** Đó là
đúng hai chuyển trạng thái gian hàng sở hữu (DR-0012 Q9, Q17). Mỗi hành động bắn n request song
song qua `Promise.allSettled`, theo DR-0012 Q14; một dòng lỗi không kéo cả lô xuống. Tập dòng đã
chọn **không** nằm trên URL, khác mọi bộ lọc khác của màn hình.

**5. Ba nhánh RLS mới có thêm một nhánh đọc `customer` cho `vendors`.** `support_tickets` đòi người
mua đọc được gian hàng mình đang viết phiếu cho, mà `vendors_access_policy` chỉ có `admin`,
`vendor` và `public` (`0000_spicy_phalanx.sql:85-100`), nên một `INSERT` ở mode `customer` không
kiểm được gian hàng tồn tại. Nhánh thêm vào cho `customer` **đúng tập dòng** mà `public` đã thấy —
gian hàng `is_active` và chưa xoá — và không có nhánh ghi nào thêm.

## Vì sao

**1.** Viết một đường ký URL thứ hai cho ảnh, chỉ để key bắt đầu bằng `vendor-branding/`, là đúng
thứ `plan/07` §2.2 cấm: "dùng lại `MediaService` + `R2StorageService`, không viết đường ký URL thứ
hai". `finalizeMediaUpload` còn là nơi ảnh được giải mã lại và bỏ EXIF; bỏ qua nó để giữ một tiền
tố là đánh đổi an toàn lấy thẩm mỹ của tên key. Với tài liệu thì ngược lại: tiền tố **là** cơ chế
định tuyến bucket (DR-0023), nên ở đó tiền tố bắt buộc đúng.

**2.** Một hồ sơ bị trả mà không kèm lý do là ngõ cụt với người nộp — chính câu `plan/07` §3.2 nêu
khi thêm `rejection_reason`. Tách thành hai endpoint thì cột lý do có hai đường ghi và sàn phải nhớ
chọn đúng đường theo trạng thái; gộp một endpoint thì trạng thái quyết định, và quyết định đó nằm
trong service cùng chỗ với bảng chuyển trạng thái.

**3.** Mã giảm giá đã phát ra ngoài là một cam kết, y như mức giảm. Nếu đổi được mã của voucher
đang chạy thì người cầm mã cũ nhận `404` ở quầy.

**4.** Gian hàng không có đường nào tới `PUBLISHED` (DR-0012 Q7), nên một nút "bật bán hàng loạt"
chỉ có thể nghĩa là "gửi duyệt hàng loạt". Vẽ đúng tên của việc nó làm.

**5.** Không có nhánh đó thì người mua đăng nhập mở phiếu hỗ trợ luôn nhận `404` cho gian hàng có
thật — một lỗi câm ở tầng RLS, đúng loại mà §4q của `LANES.md` đã trả giá một lần.

## Phương án đã loại và vì sao

| Phương án                                                              | Vì sao loại                                                                                               |
| :--------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| Ký URL riêng cho ảnh gian hàng để giữ tiền tố `vendor-branding/` (1)   | Đường ký thứ hai mà `plan/07` §2.2 cấm; bỏ luôn bước giải mã và xoá EXIF                                  |
| Đổi `finalizeMediaUpload` để nhận tiền tố (1)                          | Đổi chữ ký của tầng dùng chung cho một nhãn tên file; bucket và visibility vốn đã đúng DR-0025            |
| Thêm `POST :id/rejection` tách khỏi `DELETE :id/verification` (2)      | Hai đường ghi vào một cột lý do; sàn phải tự nhớ chọn đúng đường theo trạng thái                          |
| Cho sửa `code` khi voucher đang chạy (3)                               | Mã cũ đang nằm trong tay người mua; đổi là bội ước y như đổi mức giảm                                     |
| Endpoint batch cho bật/tắt bán (4)                                     | DR-0012 Q14 đã chốt n request; một lỗi dòng không được kéo cả lô xuống                                    |
| Giữ tập dòng đã chọn trên URL (4)                                      | Một đường link khôi phục chủ ý, và người mở nó cách một cú bấm với việc tạm ẩn sáu sản phẩm họ không chọn |
| Bỏ kiểm gian hàng khi người mua mở phiếu, để khoá ngoại tự báo lỗi (5) | Lỗi khoá ngoại ra `409` không tên; nhánh đọc cho `customer` không mở thêm dòng nào ngoài `public`         |

## Phạm vi ảnh hưởng

- File mới của lane `vendor-ops` trong `apps/api/src/modules/vendors/**`: `vendor-vouchers.*`,
  `vendor-profile.*`, `vendor-certifications.*`, `support-tickets.*`,
  `admin-vendor-certifications.controller.ts`, `vendor-ops.context.ts`, `vendor-ops.constants.ts`,
  `errors/vendor-ops.errors.ts`, `dto/*`, `__tests__/*`.
- `apps/api/src/modules/media/**`: `vendor-media.controller.ts`, `vendor-media.service.ts`,
  `dto/vendor-media.dto.ts`, cộng một cột `vendorId` trên `InsertMediaAssetParams` và một trường
  `signedUrl` trên `MediaAssetResponseSchema`.
- `apps/api/src/modules/products/**`: `vendor-reviews.{controller,service}.ts`,
  `dto/query-vendor-reviews.dto.ts`, truy vấn mới trong `reviews.repository.ts`.
- `apps/api/src/integrations/storage/r2-storage.service.ts`: thêm `VENDOR_CERTIFICATION_PREFIX` vào
  `bucketFor`.
- `apps/api/drizzle/0025_vendor_ops_foundation.sql` và ba file schema Drizzle mới/sửa.
- `apps/web/src/features/vendor-ops/**` (mới), `locales/{vi,en}/vendorOps.json` (mới), năm route
  trong `router.tsx` và năm entry trong `nav.ts`.
- Có đổi hợp đồng API / schema không: **có** — bốn thay đổi schema và 23 endpoint mới. Thẩm quyền
  là người chủ phiên giao ngày 2026-10-22 ("không hỏi tôi bất cứ thứ gì"), cùng căn cứ đã dùng ở
  DR-0024 và DR-0025; mọi quyết định nghiệp vụ bên dưới đều đã chốt sẵn ở hai DR đó.

## Lệch Figma

| Figma                                          | Dùng thay                                                                      | Vì sao                                                                 |
| :--------------------------------------------- | :----------------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| `Tự tài trợ (HTX)` như một giá trị của bản ghi | Một chuỗi cố định trong `vendorOps.json`                                       | Không có cột nguồn tài trợ, và DR-0024 Q22 chốt là không thêm          |
| Một nút lưu duy nhất ở form sản phẩm           | `Lưu bản nháp` và `Gửi duyệt` tách đôi, nút gửi chỉ hiện với bản nháp đã có id | `plan/06` §4.4d; gửi duyệt là hành vi không đảo được từ phía gian hàng |
| `Đã xác minh` cạnh tên gian hàng               | Chỉ `Đang hoạt động` ở màn hồ sơ                                               | DR-0024 Q23 để dành "Đã xác minh" cho chứng nhận ATTP                  |
| `Xem sản phẩm liên kết` gợi ý một bộ lọc       | Điều hướng tới `/vendor/products`, không lọc                                   | DR-0025 Q29: giấy ATTP của cơ sở phủ mọi sản phẩm của cơ sở            |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — dòng lane `vendor-ops`, §5 lịch sử
- [x] `docs/ai/decisions/README.md`
- [x] `plan/HANDOFF.md`
- [ ] `docs/rules/11-ui-design-system.md` — không chạm: không thêm primitive, không thêm token
