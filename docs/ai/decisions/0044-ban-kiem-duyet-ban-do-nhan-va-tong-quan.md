---
id: DR-0044
title: Bàn Kiểm duyệt dựng theo bản đồ nhãn Figma trên primitive sẵn có; `GET compliance/summary` trả bốn con số, năm hoạt động gần nhất và năm hồ sơ quá hạn
status: Đã chốt
date: 2026-11-06
lane: compliance
author: Lane compliance / Opus 5.5
scope: apps/api/src/modules/vendor-applications/compliance-summary.*, apps/web/src/features/compliance-review/**, apps/web/src/lib/i18n/locales/*/compliance.json, apps/web/src/app/router.tsx (element của ba route /compliance*)
---

## Bối cảnh

Lane `compliance` của đợt bảy (`plan/10` §2.1, bước 1a và 2a) dựng bốn màn của Ban Kiểm duyệt trên section Figma `222:11156`. Đã đọc bằng MCP `figma` ngày 2026-11-06 các node: Tổng quan `224:11157`, Danh sách hồ sơ `225:12208`, Chi tiết hồ sơ `225:12949`, modal Từ chối `226:13721`, modal Yêu cầu bổ sung `226:15400`, toast `226:15453`, Quản lý chứng nhận `226:15709`.

Màn Tổng quan cần một endpoint mới (`plan/10` §2.1 cột "Thiếu"). Prompt đợt bảy (Phần A7) để lane chọn hình response và ghi ở DR này.

## Quyết định

**1. Bản đồ nhãn.** Mọi nhãn lấy từ locale `compliance.json`. Số đo Figma quy về primitive `shared/ui` (`StatTile`, `Card`, `Alert`, `DataTable`, `Dialog`, `Select`, `Textarea`, `CheckboxField`, `Badge`) và token `globals.css`. Không thêm primitive. Không vẽ lại sidebar hay header: dùng shell chung (DR-0041).

| Màn        | Node Figma  | Route                          | Nhãn Figma giữ nguyên                                                                                                                                                                                                   |
| :--------- | :---------- | :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tổng quan  | `224:11157` | `/compliance`                  | "Hồ sơ chờ duyệt", "Gian hàng hoạt động", "Sắp hết hạn OCOP", "Chứng nhận OCOP", "Hoạt động gần đây", "Hồ sơ cần xử lý gấp", "Xử lý ngay"                                                                               |
| Danh sách  | `225:12208` | `/compliance/applications`     | "Hồ sơ chờ duyệt", "Danh sách nhà cung cấp mới đăng ký cần thẩm định.", cột "Mã HS", "Tên Chủ thể / HTX", "Loại hình", "Ngày gửi"                                                                                       |
| Từ chối    | `226:13721` | modal trên trang chi tiết      | "Từ chối hồ sơ", cảnh báo vĩnh viễn, "Lý do từ chối (Bắt buộc):", "Chi tiết lý do…", "Hủy bỏ", "Xác nhận Từ chối"                                                                                                       |
| Bổ sung    | `226:15400` | modal trên trang chi tiết      | "Yêu cầu bổ sung hồ sơ", "Chọn các lỗi cần khắc phục (Bắt buộc):", "Ghi chú chi tiết gửi HTX:", "Gửi yêu cầu"                                                                                                           |
| Chi tiết   | `225:12949` | `/compliance/applications/:id` | "Thông tin Pháp lý", "Người đại diện", "Quyết định OCOP", "Thanh toán & Vận hành", "Tài khoản nhận tiền", "Chủ TK:", "Địa chỉ lấy hàng", "Loại hình: … • Đã gửi: …", nút "Từ chối", "Y/C Bổ sung", "Phê duyệt" ở header |
| Toast      | `226:15453` | sau "Phê duyệt"                | "Đã phê duyệt hồ sơ thành công. Email đã được gửi cho đối tác." (đã đúng, giữ)                                                                                                                                          |
| Chứng nhận | `226:15709` | `/compliance/certifications`   | "Quản lý Chứng nhận OCOP", "Theo dõi thời hạn chứng nhận của các sản phẩm trên sàn.", cột "Mã QĐ", "Tên Sản Phẩm", "Thuộc Gian Hàng", "Hạng Sao", "Ngày hết hạn", "Trạng thái", "Thêm thủ công"                         |

**2. `GET /api/v1/compliance/summary`.** Controller mới `ComplianceSummaryController` trong `modules/vendor-applications`, `@CheckPolicies((a) => a.can('manage', 'ComplianceDesk'))` ở mức class. Service đọc qua `runAsAdmin('compliance:summary', …)`. Response (bọc `{ data }`):

```ts
{
  pendingApplications: {
    total: number;
    submittedToday: number;
  }
  activeVendors: {
    total: number;
    newThisMonth: number;
  }
  ocopCertifications: {
    active: number;
    expiringWithin30Days: number;
  }
  recentActivity: Array<{
    id: number; // vendor_application_events.id
    applicationId: string;
    legalName: string;
    eventType: string; // APPLICATION_ACCEPTED | _REJECTED | _NEED_INFO | _CREATED | ...
    actorName: string | null; // users.full_name của người làm
    createdAt: string;
  }>; // 5 dòng mới nhất
  urgentApplications: Array<{
    id: string;
    legalName: string;
    reviewDueAt: string;
    overdueHours: number; // số giờ đã quá review_due_at, làm tròn xuống
  }>; // tối đa 5 hồ sơ SUBMITTED/RESUBMITTED quá hạn, quá lâu nhất trước
}
```

Định nghĩa:

- `pendingApplications.total`: hồ sơ `SUBMITTED` hoặc `RESUBMITTED`, cùng vị từ với `GET admin/vendor-applications/stats` (`awaitingReview`). `submittedToday`: số hồ sơ có `submitted_at` từ 00:00 hôm nay giờ `Asia/Ho_Chi_Minh`.
- `activeVendors.total`: `vendors.is_active = true AND deleted_at IS NULL`. `newThisMonth`: trong số đó, `created_at` từ ngày 1 tháng này giờ `Asia/Ho_Chi_Minh`.
- `ocopCertifications`: chứng nhận sản phẩm hiện hành (`is_current`, `VERIFIED`, chưa xoá, sản phẩm chưa xoá; cùng vị từ `CURRENT_PRODUCT_CERTIFICATION` của `admin-insights`). `active`: `issued_at <= now() < expires_at`. `expiringWithin30Days`: `now() < expires_at <= now() + 30 ngày`. Chỉ tính chứng nhận OCOP của sản phẩm; chứng nhận cơ sở (`vendor_certifications`) không phải OCOP.
- `urgentApplications`: dùng `review_due_at < now()`, cùng vị từ "quá hạn" của hàng đợi.

**3. Từ chối có mã lý do, không đổi DTO.** Dropdown có năm mã: `DOCUMENTS_INVALID`, `CERTIFICATE_INVALID`, `INFORMATION_MISMATCH`, `NOT_ELIGIBLE`, `OTHER`. Web ghép nhãn mã và chi tiết thành chuỗi `reason` hiện có (`"<nhãn>: <chi tiết>"`, hoặc chỉ nhãn khi chi tiết trống). `OTHER` bắt buộc chi tiết. Cột lưu mã là việc Pha 3a: `TODO(plan10-3a)`.

**4. Yêu cầu bổ sung.** Checkbox map vào `requestedChanges.fields` hiện có (danh sách trường của `VENDOR_APPLICATION_STEPS`, để wizard tô đúng trường). Theo Figma "(Bắt buộc)", phải chọn ít nhất một mục mới gửi được.

**5. Quản lý chứng nhận** đọc `GET admin/certification-expiries?kind=PRODUCT_OCOP` (đã ở `ComplianceDesk`). Nút "Thêm thủ công" hiện nhưng tắt, kèm gợi ý: `POST admin/products/:id/certifications` đòi `documentAssetId`, mà tải tệp quản trị (`admin/media`) vẫn hỏi `manage all`, nên nhân sự bàn Kiểm duyệt không tải được giấy chứng nhận. `TODO(plan10-1a-admin-media)`.

## Vì sao

1. Bốn con số của Figma đều đếm được từ bảng có sẵn, không cần migration. Gộp vào một endpoint để trang Tổng quan chỉ có một trạng thái tải và một trạng thái lỗi.
2. "Hồ sơ chờ duyệt" dùng lại đúng vị từ của `stats`: hai màn cùng bàn không được nói hai con số khác nhau cho cùng một nhãn.
3. Chip "+3 so với hôm qua" của Figma cần số hồ sơ chờ duyệt lúc cuối ngày hôm qua. Không bảng nào lưu ảnh chụp đó. Số hồ sơ mới nộp hôm nay là con số đúng, gần nghĩa nhất.
4. Mã lý do ghép vào `reason` giữ nguyên hợp đồng `reject` và email cho HTX, đúng prompt lane.

## Phương án đã loại và vì sao

| Phương án                                                                                     | Vì sao loại                                                                                      |
| :-------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------- |
| Trang Tổng quan gọi ba endpoint cũ (`stats`, `certification-expiries/stats`, `admin/vendors`) | `admin/vendors` hỏi `manage all`: nhân sự bàn nhận 403. Không có endpoint nào trả feed hoạt động |
| Tính "so với hôm qua" bằng số hồ sơ đã quyết hôm qua                                          | Không phải cùng đại lượng với số đang chờ; chip sẽ nói sai                                       |
| Thêm cột `rejection_reason_code` ngay                                                         | Migration là Pha 3a của lane `contract`; prompt cấm lane này sửa `schema/**`                     |
| Mở `admin/media` cho `ComplianceDesk` để bật "Thêm thủ công"                                  | `modules/media` không thuộc lane này (`plan/10` §4). Ghi vào `LANES.md` cột "Chặn bởi"           |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/modules/vendor-applications/compliance-summary.{controller,service,repository,openapi}.ts`, module đăng ký controller; `packages/api-contract/{openapi.json,src/generated.ts}` (sinh lại); `apps/web/src/features/compliance-review/**`; `locales/{vi,en}/compliance.json`; `router.tsx` (đổi element hai route `/compliance` và `/compliance/certifications`).
- Blast radius: endpoint mới, không caller cũ. Modal Từ chối và Bổ sung chỉ dùng ở `application-detail-page.tsx`.
- Có đổi hợp đồng API / schema không: **có, thêm một endpoint đọc**. Không đổi DTO hay response cũ, không đổi schema DB. Phạm vi endpoint đã được người dùng duyệt qua `plan/10` §2.1; hình response do lane chọn theo prompt đợt bảy Phần A7, nên trạng thái là Đã chốt.

## Lệch Figma (nếu có)

| Figma                                                                                               | Dùng thay                                                                           | Vì sao                                                                                                                                                 |
| :-------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header mỗi màn có ô "Tìm kiếm nhanh..." (`225:11828`)                                               | Không có ô tìm toàn cục; danh sách có ô tìm riêng trong toolbar bảng                | Header dùng chung (DR-0041) không có tìm kiếm toàn cục; chưa có endpoint tìm chéo                                                                      |
| Chip "+3 so với hôm qua" dưới "Hồ sơ chờ duyệt"                                                     | "+N hồ sơ mới hôm nay"                                                              | Vì sao 3                                                                                                                                               |
| Chip "+12 trong tháng này" (màu xanh)                                                               | Giữ nghĩa, số lấy từ `vendors.created_at` của gian hàng đang hoạt động              | —                                                                                                                                                      |
| Màu nền icon ô KPI `#FFEDD4`, `#DCFCE7`, `#FFE2E2`, `#DBEAFE`                                       | `iconTone` của `StatTile`: `warning`, `success`, `danger`, `info`                   | Rule 12 §B: số đo quy về token                                                                                                                         |
| Khối "Hoạt động gần đây" ghi "10 phút trước bởi Nguyễn Văn Admin"                                   | Thời điểm tương đối + `users.full_name` của người làm; không có tên thì bỏ vế "bởi" | Sự kiện `APPLICATION_CREATED` do chính ứng viên tạo, vẫn có tên                                                                                        |
| Khối "Hồ sơ cần xử lý gấp" tô `#FEF2F2`                                                             | `Alert tone="danger"`                                                               | Token                                                                                                                                                  |
| Bảng danh sách: cột "Mã HS" dạng `APP-1002`                                                         | `HS-` + 8 ký tự đầu của UUID, viết hoa                                              | Hồ sơ không có mã số tuần tự                                                                                                                           |
| Badge "Chờ duyệt"                                                                                   | "Chờ thẩm định" (nhãn `SUBMITTED` hiện có)                                          | Một trạng thái một tên ở bảng, trang ứng viên và email (ràng buộc lane)                                                                                |
| Cột cuối danh sách là nút "…" (more)                                                                | Nút hành động có chữ ("Thẩm định", "Xem lại", "Xem kết quả")                        | Hàng đợi có một hành động mỗi dòng; menu một mục là thêm một lần bấm                                                                                   |
| Nút "Lọc trạng thái" ở góc phải                                                                     | `Select` trạng thái trong toolbar bảng, cùng hai ô ngày                             | Bộ lọc hiện có, giữ trên URL (rule 04 §C3)                                                                                                             |
| Modal Từ chối: một bước                                                                             | Một bước, cảnh báo đỏ luôn hiện ở đầu modal, như Figma                              | Bỏ bước xác nhận thứ hai cũ; cảnh báo của Figma đảm nhận vai trò đó                                                                                    |
| Modal Bổ sung: hai checkbox mô tả lỗi                                                               | Checkbox theo trường của `VENDOR_APPLICATION_STEPS`, nhóm theo bước                 | Wizard chỉ tô được trường nó biết; mô tả lỗi viết ở ô ghi chú                                                                                          |
| Màu nút "Gửi yêu cầu" `#F54900`, tiêu đề `#9F2D00`                                                  | `Button` mặc định, tiêu đề `Dialog` mặc định                                        | Không có biến thể cam; thêm biến thể là sửa `shared/ui` (ngoài lane)                                                                                   |
| Chi tiết: khung xem tài liệu có bốn tab ("Giấy phép ĐKKD", "CCCD - Mặt trước", …) và vùng xem trước | Danh sách liên kết tài liệu, mở signed URL ở tab mới, đặt trên "Lịch sử xử lý"      | Chưa có primitive xem PDF/ảnh nhúng; thêm là sửa `shared/ui` (ngoài lane). Lịch sử xử lý giữ trên trang (không có trong Figma) vì nó trả lời "ai chậm" |
| Chi tiết: badge `APP-1002` cạnh tên                                                                 | `Badge tone="info"` với mã `HS-…`                                                   | Như cột "Mã HS"                                                                                                                                        |
| Chi tiết: "⭐⭐⭐ 3 Sao" màu `#D08700`                                                              | `Badge tone="warning"` "3 sao"                                                      | Rule lint-ui cấm emoji                                                                                                                                 |
| Chi tiết: nút "Y/C Bổ sung" nền cam `#FFF7ED`, "Phê duyệt" `#00A63E`                                | `Button variant="outline"` và `Button` mặc định                                     | Không có biến thể cam; màu chính là token `primary`                                                                                                    |
| Bảng chứng nhận: cột "Thao tác" với nút icon                                                        | Không có cột thao tác                                                               | Chưa có hành động nào nhân sự bàn gọi được trên một dòng (sửa/thu hồi nằm ở trang sản phẩm quản trị, `manage all`)                                     |
| "Thêm thủ công" bấm được                                                                            | Tắt, kèm gợi ý                                                                      | Quyết định 5                                                                                                                                           |
| Badge "OCOP 3★" màu đồng `#CD7F32`                                                                  | `Badge tone="warning"` + chữ "OCOP 3 sao"                                           | Không có token màu hạng sao; rule lint-ui cấm emoji ★                                                                                                  |
| Màu nền mục sidebar đang chọn `#EAF7F0`                                                             | Token nền mục đang chọn của sidebar hiện có                                         | DR-0043 để designer chốt một token; sidebar dùng chung đã có token đó                                                                                  |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` (dòng lane `compliance`)
- [x] `plan/10-platform-staff-roles.md` §3.1 (dòng 1a, 2a của lane)
- [x] `docs/ai/decisions/README.md`
