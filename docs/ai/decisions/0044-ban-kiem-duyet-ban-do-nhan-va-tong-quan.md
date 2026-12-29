---
id: DR-0044
title: Bàn Kiểm duyệt dựng theo bản đồ nhãn Figma trên primitive sẵn có; `GET compliance/summary` trả bốn con số, năm hoạt động gần nhất và năm hồ sơ quá hạn
status: Đã chốt
date: 2026-11-06
lane: compliance
author: Lane compliance / Opus 5.5
scope: apps/api/src/modules/vendor-applications/compliance-*.*, apps/api/test/compliance-*.integration.spec.ts, apps/web/src/features/compliance-review/**, apps/web/src/lib/i18n/locales/*/compliance.json, apps/web/src/app/router.tsx (element của ba route /compliance*; thêm ba route con ở Pha 4)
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

**Sửa 2026-12-29:** danh sách hiện mọi chứng nhận hiện hành (`state=ALL`), sắp hết hạn trước. Trước đó màn chỉ lấy chứng nhận hết hạn trong 365 ngày, nên trống khi mọi giấy còn hạn dài. API thêm hai giá trị lọc `VALID` và `ALL`; bỏ trống `state` vẫn như cũ. Bộ lọc của màn dùng ngưỡng 30 ngày, khớp nhãn trạng thái.

**6. SLA backlog và leo thang (Pha 4, bước 4a; Figma `504:50363`; Q48).** Route `/compliance/applications/sla`, nằm dưới "Xét duyệt gian hàng" (plan/10 §5.2): đường dẫn là con của `/compliance/applications` nên sidebar tự tô đúng mục, **không thêm nav entry** (sidebar Figma `181:1395` chỉ có ba mục). Controller mới `ComplianceSlaController` (`ComplianceDesk`, mức class), service đọc/ghi qua `runAsAdmin`:

- `GET compliance/sla-backlog?severity=&overdue=UNDER_24H|FROM_24H_TO_72H|OVER_72H&reviewerId=<uuid>|UNASSIGNED&escalation=ESCALATED|NOT_ESCALATED&page&limit` — hồ sơ `SUBMITTED/RESUBMITTED` có `review_due_at < now()`, quá hạn lâu nhất trước. Mỗi dòng: `overdueMinutes`, `severity`, `reviewHoldStatus`, `assignedReviewer`, `escalatedAt`, `escalatedToName`.
- `GET compliance/sla-backlog/stats` — `backlog` (đang quá hạn), `awaitingEscalation` (quá hạn ≥ 48 giờ, chưa leo thang), `escalated` (trong backlog, đã leo thang), `dueSoon` (chưa quá hạn, đến hạn trong 6 giờ tới), `nextEscalationAt`.
- `GET compliance/reviewers` — `PLATFORM_ADMIN` đang hoạt động có `platform_desk = 'COMPLIANCE'` hoặc `NULL`.
- `POST compliance/applications/escalation` `{ applicationIds: uuid[1..100] }` → `200 { escalatedIds, skippedIds }`. Dòng đã leo thang hoặc không còn chờ thẩm định bị bỏ qua, không làm hỏng cả lô. Vị từ nằm trong `WHERE ... escalated_at IS NULL`, nên job và người bấm cùng lúc chỉ leo thang một lần.
- `PATCH compliance/applications/:id/triage` `{ assignedReviewerId?: uuid|null, severity?, reviewHoldStatus?: …|null }` → dòng backlog. Chỉ hồ sơ còn chờ thẩm định (409 `RESOURCE_CONFLICT`); chuyên viên ngoài bàn → 422 `VALIDATION_FAILED`.
- Người nhận leo thang (Q48): quản trị tổng (`platform_desk IS NULL`) đang hoạt động, **tài khoản cũ nhất** khi có nhiều người — `TODO(Q48)` ở `findEscalationHead` đến khi `/admin/users` đánh dấu được một Trưởng phòng. Không có quản trị tổng nào: thủ công trả 409, job bỏ qua.
- Ghi vết: thủ công ghi `vendor_application_events` (`APPLICATION_ESCALATED`, `APPLICATION_TRIAGED`) và `audit_logs` (`VENDOR_APPLICATION_ESCALATED`, `VENDOR_APPLICATION_TRIAGED`). Job chỉ ghi `audit_logs` với `actor_id NULL`, `source: SYSTEM_CRON`, vì `vendor_application_events.actor_id` NOT NULL.
- Cột "Trạng thái" Figma suy từ hai cột của 0038: có `review_hold_status` thì hiện "Tạm giữ"/"Chờ đối chiếu"; không có thì có chuyên viên là "Đang thẩm định", chưa có là "Mới tiếp nhận" (DR-0047 §4).

**7. Thẩm định gia hạn chứng nhận OCOP (Pha 4, bước 4b; Figma `504:50694`; Q49).** Trên `product_certifications`. Route `/compliance/certifications/renewals` (danh sách, Figma không vẽ) và `/compliance/certifications/renewals/:id` (màn Figma), dưới "Quản lý chứng nhận". Controller `ComplianceRenewalsController` (`compliance/renewals`, `ComplianceDesk`):

- "Hồ sơ gia hạn" = dòng `PENDING`/`NEED_INFO` chưa xoá, có bản bị thay: `renews_certification_id`, **hoặc** — khi cột đó trống — chứng nhận `is_current` khác của cùng sản phẩm. Lý do: chưa đường ghi nào điền `renews_certification_id` (gian hàng không tự nộp chứng nhận sản phẩm; "Thêm thủ công" của quản trị không gửi cột này). `TODO(plan10-4b-vendor-renewal)`.
- `GET compliance/renewals?status=&page&limit` — sắp theo ngày hết hạn của bản cũ, gần nhất trước, kèm `daysUntilPreviousExpiry` (làm tròn lên, âm khi đã hết hạn).
- `GET compliance/renewals/:id` → `{ renewal, previous, product, vendor, affectedProducts, daysUntilPreviousExpiry }`. Mỗi bản có `document { fileName, url }`, `url` là signed URL 15 phút (`STORAGE_PROVIDER`), `null` khi ký lỗi. Dòng không thay bản nào → 404.
- "Sản phẩm bị ảnh hưởng": sản phẩm của hồ sơ, cộng các sản phẩm chưa xoá cùng gian hàng có chứng nhận hiện hành **cùng số quyết định** với bản cũ. Ở DB mỗi sản phẩm giữ một bản chứng nhận riêng; một quyết định OCOP thường phủ một dòng sản phẩm.
- "Phê duyệt gia hạn" gọi endpoint có sẵn `POST admin/product-certifications/:id/verification` (đã ở `ComplianceDesk` từ 0d): nó khoá sản phẩm, gỡ `is_current` bản cũ, đặt bản mới. Không viết lại luồng đó. Hệ quả: chỉ duyệt được khi `issued_at <= now()`; bản gia hạn có ngày cấp tương lai bị từ chối với thông báo sẵn có của service — `TODO(plan10-4b-future-issue)`, sửa thuộc `modules/products` (ngoài lane).
- `POST compliance/renewals/:id/info-request` `{ note }` — `PENDING → NEED_INFO`, ghi `review_note`.
- `POST compliance/renewals/:id/rejection` `{ note }` — `PENDING|NEED_INFO → REVOKED` kèm `verified_by_user_id`, `verified_at`, `review_note`, `is_current = false`. Bảng không có `REJECTED`; `REVOKED` có ghi chú và chưa từng hiện hành là cách đọc "bị từ chối". Cả hai ghi `audit_logs` (`PRODUCT_CERTIFICATION_RENEWAL_NEED_INFO`, `..._REJECTED`).
- `NEED_INFO` hiện là ngõ cụt: không đường nào đưa nó về `PENDING` (`PATCH admin/product-certifications/:id` chỉ nhận `PENDING`). Màn tắt nút duyệt và nói rõ đang chờ gian hàng. `TODO(plan10-4b-vendor-renewal)`.

**8. Hai job định kỳ**, cùng pattern `OrderExpirationWorker` (`setInterval` trong `onModuleInit`, cờ chống chạy chồng, service idempotent):

- `ComplianceEscalationWorker`, quét mỗi 5 phút. Mốc là **17:00 Asia/Ho_Chi_Minh gần nhất đã qua** (10:00 UTC, VN không có giờ mùa hè); leo thang hồ sơ chờ thẩm định chưa leo thang có `review_due_at <= mốc − 48 giờ`, tối đa 200 dòng một lượt. Server tắt lúc 17:00 thì lượt sau bù; quét lúc 18:00 không kéo hồ sơ vừa qua 48 giờ sau 17:00 (nó chờ 17:00 hôm sau). Ngưỡng 48 giờ lấy từ cảnh báo Figma `504:50443`.
- `ComplianceCertificationExpiryWorker`, quét mỗi 15 phút: sản phẩm `PUBLISHED` có chứng nhận `is_current` với `expires_at <= now()` → `DRAFT`, `published_at NULL` (đúng bước `unpublishProduct` làm), một dòng `audit_logs` `PRODUCT_AUTO_HIDDEN_CERTIFICATION_EXPIRED` mỗi sản phẩm, rồi xoá cache catalog sau commit. Chứng nhận giữ `is_current`; sản phẩm mới là thứ bị ẩn. Ghi `products` từ module của lane qua repository riêng vì `ProductsModule` không export `ProductPublicationService`.

Lỗi dùng lại mã có sẵn (`RESOURCE_CONFLICT`, `VALIDATION_FAILED`, `PRODUCT_CERTIFICATION_NOT_FOUND`): `common/` ngoài lane.

## Vì sao

1. Bốn con số của Figma đều đếm được từ bảng có sẵn, không cần migration. Gộp vào một endpoint để trang Tổng quan chỉ có một trạng thái tải và một trạng thái lỗi.
2. "Hồ sơ chờ duyệt" dùng lại đúng vị từ của `stats`: hai màn cùng bàn không được nói hai con số khác nhau cho cùng một nhãn.
3. Chip "+3 so với hôm qua" của Figma cần số hồ sơ chờ duyệt lúc cuối ngày hôm qua. Không bảng nào lưu ảnh chụp đó. Số hồ sơ mới nộp hôm nay là con số đúng, gần nghĩa nhất.
4. Mã lý do ghép vào `reason` giữ nguyên hợp đồng `reject` và email cho HTX, đúng prompt lane.
5. Leo thang neo theo mốc 17:00 gần nhất, không theo lúc quét: job idempotent, chịu được server khởi động lại và nhiều replica, và đúng câu Figma "lúc 17:00 hôm nay".
6. Duyệt gia hạn qua endpoint xác minh có sẵn để chỉ một chỗ đổi chứng nhận hiện hành; hai lối từ chối là phần 0039 mới mở ra.

## Phương án đã loại và vì sao

| Phương án                                                                                     | Vì sao loại                                                                                                |
| :-------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| Trang Tổng quan gọi ba endpoint cũ (`stats`, `certification-expiries/stats`, `admin/vendors`) | `admin/vendors` hỏi `manage all`: nhân sự bàn nhận 403. Không có endpoint nào trả feed hoạt động           |
| Tính "so với hôm qua" bằng số hồ sơ đã quyết hôm qua                                          | Không phải cùng đại lượng với số đang chờ; chip sẽ nói sai                                                 |
| Thêm cột `rejection_reason_code` ngay                                                         | Migration là Pha 3a của lane `contract`; prompt cấm lane này sửa `schema/**`                               |
| Mở `admin/media` cho `ComplianceDesk` để bật "Thêm thủ công"                                  | `modules/media` không thuộc lane này (`plan/10` §4). Ghi vào `LANES.md` cột "Chặn bởi"                     |
| Thêm nav entry cho màn SLA và màn gia hạn                                                     | Sidebar Figma `181:1395` chỉ có ba mục; plan/10 §5.2 xếp hai màn vào mục cha. Đường dẫn con tự tô mục cha  |
| Job leo thang chạy đúng một lần lúc 17:00 (cron)                                              | Repo chưa có scheduler cron; bỏ lỡ một lần là mất một ngày. Mốc "17:00 gần nhất" cho cùng kết quả mà tự bù |
| Ghi `vendor_application_events` cho job với actor là quản trị tổng                            | Sai sự thật trong feed "Hoạt động gần đây" ("bởi <Trưởng phòng>"); job chỉ ghi `audit_logs`                |
| Tự viết lại luồng duyệt gia hạn trong lane                                                    | Hai chỗ đổi `is_current` sẽ lệch nhau; endpoint xác minh đã khoá sản phẩm đúng thứ tự                      |
| Gửi `user_notifications` cho Trưởng phòng khi leo thang                                       | CHECK `action_type` chỉ có `VIEW_ORDER/USE_VOUCHER/EXPLORE_VENDOR`; thêm giá trị là migration (ngoài lane) |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/modules/vendor-applications/compliance-summary.{controller,service,repository,openapi}.ts`, module đăng ký controller; `packages/api-contract/{openapi.json,src/generated.ts}` (sinh lại); `apps/web/src/features/compliance-review/**`; `locales/{vi,en}/compliance.json`; `router.tsx` (đổi element hai route `/compliance` và `/compliance/certifications`).
- Blast radius: endpoint mới, không caller cũ. Modal Từ chối và Bổ sung chỉ dùng ở `application-detail-page.tsx`.
- Pha 4: `compliance-sla.*`, `compliance-renewals.*`, `compliance-escalation.worker.ts`, `compliance-certification-expiry.worker.ts`, `dto/compliance-{sla,renewals}.dto.ts`, `errors/compliance.errors.ts`; test `__tests__/compliance-{sla,renewals}.service.spec.ts`, `__tests__/compliance-desk.policies.spec.ts`, `test/compliance-{sla,renewals}.integration.spec.ts` (viết, **chưa chạy**: DB dùng chung — pha merge chạy); web `pages/{sla-backlog,renewals-list,renewal-review}-page.tsx`, `components/{triage-dialog,remaining-days-badge}.tsx`, `api/use-{sla-backlog,renewals}.ts`, `sla-backlog.ts`, `test/compliance-{sla-backlog-page,renewal-review}.test.tsx`; `router.tsx` thêm ba route con trong khối `/compliance`.
- Pha 4 đổi hợp đồng: **có, thêm chín endpoint** (năm SLA, bốn gia hạn) và hai job; không đổi DTO/response cũ, không đổi schema (dùng cột của 0038, 0039).
- Có đổi hợp đồng API / schema không: **có, thêm một endpoint đọc**. Không đổi DTO hay response cũ, không đổi schema DB. Phạm vi endpoint đã được người dùng duyệt qua `plan/10` §2.1; hình response do lane chọn theo prompt đợt bảy Phần A7, nên trạng thái là Đã chốt.

## Lệch Figma (nếu có)

| Figma                                                                                               | Dùng thay                                                                                | Vì sao                                                                                                                                                 |
| :-------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header mỗi màn có ô "Tìm kiếm nhanh..." (`225:11828`)                                               | Không có ô tìm toàn cục; danh sách có ô tìm riêng trong toolbar bảng                     | Header dùng chung (DR-0041) không có tìm kiếm toàn cục; chưa có endpoint tìm chéo                                                                      |
| Chip "+3 so với hôm qua" dưới "Hồ sơ chờ duyệt"                                                     | "+N hồ sơ mới hôm nay"                                                                   | Vì sao 3                                                                                                                                               |
| Chip "+12 trong tháng này" (màu xanh)                                                               | Giữ nghĩa, số lấy từ `vendors.created_at` của gian hàng đang hoạt động                   | —                                                                                                                                                      |
| Màu nền icon ô KPI `#FFEDD4`, `#DCFCE7`, `#FFE2E2`, `#DBEAFE`                                       | `iconTone` của `StatTile`: `warning`, `success`, `danger`, `info`                        | Rule 12 §B: số đo quy về token                                                                                                                         |
| Khối "Hoạt động gần đây" ghi "10 phút trước bởi Nguyễn Văn Admin"                                   | Thời điểm tương đối + `users.full_name` của người làm; không có tên thì bỏ vế "bởi"      | Sự kiện `APPLICATION_CREATED` do chính ứng viên tạo, vẫn có tên                                                                                        |
| Khối "Hồ sơ cần xử lý gấp" tô `#FEF2F2`                                                             | `Alert tone="danger"`                                                                    | Token                                                                                                                                                  |
| Bảng danh sách: cột "Mã HS" dạng `APP-1002`                                                         | `HS-` + 8 ký tự đầu của UUID, viết hoa                                                   | Hồ sơ không có mã số tuần tự                                                                                                                           |
| Badge "Chờ duyệt"                                                                                   | "Chờ thẩm định" (nhãn `SUBMITTED` hiện có)                                               | Một trạng thái một tên ở bảng, trang ứng viên và email (ràng buộc lane)                                                                                |
| Cột cuối danh sách là nút "…" (more)                                                                | Nút hành động có chữ ("Thẩm định", "Xem lại", "Xem kết quả")                             | Hàng đợi có một hành động mỗi dòng; menu một mục là thêm một lần bấm                                                                                   |
| Nút "Lọc trạng thái" ở góc phải                                                                     | `Select` trạng thái trong toolbar bảng, cùng hai ô ngày                                  | Bộ lọc hiện có, giữ trên URL (rule 04 §C3)                                                                                                             |
| Modal Từ chối: một bước                                                                             | Một bước, cảnh báo đỏ luôn hiện ở đầu modal, như Figma                                   | Bỏ bước xác nhận thứ hai cũ; cảnh báo của Figma đảm nhận vai trò đó                                                                                    |
| Modal Bổ sung: hai checkbox mô tả lỗi                                                               | Checkbox theo trường của `VENDOR_APPLICATION_STEPS`, nhóm theo bước                      | Wizard chỉ tô được trường nó biết; mô tả lỗi viết ở ô ghi chú                                                                                          |
| Màu nút "Gửi yêu cầu" `#F54900`, tiêu đề `#9F2D00`                                                  | `Button` mặc định, tiêu đề `Dialog` mặc định                                             | Không có biến thể cam; thêm biến thể là sửa `shared/ui` (ngoài lane)                                                                                   |
| Chi tiết: khung xem tài liệu có bốn tab ("Giấy phép ĐKKD", "CCCD - Mặt trước", …) và vùng xem trước | Danh sách liên kết tài liệu, mở signed URL ở tab mới, đặt trên "Lịch sử xử lý"           | Chưa có primitive xem PDF/ảnh nhúng; thêm là sửa `shared/ui` (ngoài lane). Lịch sử xử lý giữ trên trang (không có trong Figma) vì nó trả lời "ai chậm" |
| Chi tiết: badge `APP-1002` cạnh tên                                                                 | `Badge tone="info"` với mã `HS-…`                                                        | Như cột "Mã HS"                                                                                                                                        |
| Chi tiết: "⭐⭐⭐ 3 Sao" màu `#D08700`                                                              | `Badge tone="warning"` "3 sao"                                                           | Rule lint-ui cấm emoji                                                                                                                                 |
| Chi tiết: nút "Y/C Bổ sung" nền cam `#FFF7ED`, "Phê duyệt" `#00A63E`                                | `Button variant="outline"` và `Button` mặc định                                          | Không có biến thể cam; màu chính là token `primary`                                                                                                    |
| Bảng chứng nhận: cột "Thao tác" với nút icon                                                        | Không có cột thao tác                                                                    | Chưa có hành động nào nhân sự bàn gọi được trên một dòng (sửa/thu hồi nằm ở trang sản phẩm quản trị, `manage all`)                                     |
| "Thêm thủ công" bấm được                                                                            | Tắt, kèm gợi ý                                                                           | Quyết định 5                                                                                                                                           |
| Badge "OCOP 3★" màu đồng `#CD7F32`                                                                  | `Badge tone="warning"` + chữ "OCOP 3 sao"                                                | Không có token màu hạng sao; rule lint-ui cấm emoji ★                                                                                                  |
| Màu nền mục sidebar đang chọn `#EAF7F0`                                                             | Token nền mục đang chọn của sidebar hiện có                                              | DR-0043 để designer chốt một token; sidebar dùng chung đã có token đó                                                                                  |
| `504:50363` tô "Tổng quan" ở sidebar                                                                | Mục "Xét duyệt gian hàng" sáng (route con)                                               | plan/10 §5.2                                                                                                                                           |
| `504:50363` nút "Lọc" sau bốn dropdown                                                              | Mỗi dropdown áp ngay, giữ trên URL                                                       | Như hàng đợi hồ sơ; một nút áp dụng là thêm một lần bấm                                                                                                |
| `504:50363` dropdown "Quá hạn: 24–72 giờ"                                                           | Ba khoảng: dưới 24 giờ, 24–72 giờ, trên 72 giờ (tính từ `review_due_at`)                 | Figma chỉ vẽ một giá trị; ba khoảng phủ kín backlog                                                                                                    |
| `504:50363` "Sắp về SLA — Đang được xử lý"                                                          | "Sắp đến hạn SLA — Trong 6 giờ tới"                                                      | Không bảng nào định nghĩa "về SLA"; số đếm được gần nghĩa nhất là hồ sơ sắp chạm hạn                                                                   |
| `504:50363` "+5 hồ sơ từ hôm qua", "Cập nhật lần cuối 15:54"                                        | Gợi ý tĩnh dưới mỗi ô; không dòng "Cập nhật lần cuối"                                    | Không lưu ảnh chụp hôm qua (như Vì sao 3); bảng có nút tải lại                                                                                         |
| `504:50363` cảnh báo "4 hồ sơ nghiêm trọng chưa có phản hồi"                                        | "N hồ sơ quá hạn trên 48 giờ chưa leo thang" + "lúc 17:00 hôm nay/ngày mai"              | Đếm đúng nhóm job sẽ chuyển; mức độ là nhãn tay, không phải điều kiện của job                                                                          |
| `504:50363` cột "Mã hồ sơ" `HS-2026-0918`                                                           | `HS-` + 8 ký tự UUID, như danh sách                                                      | Lệch đã có ở quyết định 1                                                                                                                              |
| `504:50363` chỉ có "Chi tiết" ở cột thao tác                                                        | Thêm nút "Phân loại" (dialog chuyên viên, mức độ, trạng thái phụ)                        | Ba cột đó phải đặt được ở đâu đó; Figma không vẽ chỗ nào                                                                                               |
| `504:50363` chọn dòng bằng checkbox ở đầu bảng                                                      | Checkbox mỗi dòng chưa leo thang; "Chọn cả trang" nằm trên toolbar                       | `DataTable` nhận tiêu đề cột là chuỗi; dòng đã leo thang không có checkbox                                                                             |
| Badge "Nghiêm trọng" `#E7000B`, "Đã gửi TP" tím `#7C3AED`, "Đang thẩm định" cam                     | `Badge` `danger`, `info`, `warning`                                                      | Không có token tím; số đo quy về token                                                                                                                 |
| `504:50694` tô "Tổng quan" ở sidebar                                                                | Mục "Quản lý chứng nhận" sáng (route con)                                                | plan/10 §5.2                                                                                                                                           |
| `504:50694` mã "HS-GH-2026-0142" ở phụ đề                                                           | "Gian hàng · Sản phẩm · Nộp ngày …"                                                      | Bản gia hạn không có mã hồ sơ riêng                                                                                                                    |
| `504:50694` mốc "02/10 Đang thẩm định"                                                              | Ba mốc: nộp, bản cũ hết hạn, hiệu lực mới (ngày cấp bản mới)                             | Không cột nào lưu lúc bắt đầu thẩm định                                                                                                                |
| `504:50694` mã sản phẩm "SP-OCOP-2038"                                                              | `slug` của sản phẩm                                                                      | Sản phẩm không có mã số                                                                                                                                |
| `504:50694` "tự động ẩn … trước 23:59 ngày hết hạn"                                                 | "… trước khi chứng nhận hết hạn"                                                         | Job dùng `expires_at` tới từng giây, không làm tròn về 23:59                                                                                           |
| `504:50694` khung nền xanh `#F3FAF6` cho trường đổi                                                 | Cả cột bản mới nền `primary-light`, giá trị đổi đậm màu `primary` + chữ ẩn "Đã thay đổi" | Màu không là kênh duy nhất (rule 11 §G2)                                                                                                               |
| `504:50694` nút "Yêu cầu bổ sung" nền cam, "Từ chối" đỏ đặc                                         | `Button` `outline` và `destructive`                                                      | Không có biến thể cam                                                                                                                                  |

## Điểm mở, gắn TODO trong code (Pha 4)

- `TODO(Q48)`: người nhận leo thang là quản trị tổng cũ nhất, đến khi có cách chỉ định Trưởng phòng.
- `TODO(plan10-4b-vendor-renewal)`: chưa đường ghi nào đặt `renews_certification_id` hay đưa `NEED_INFO` về `PENDING`; cần luồng gian hàng nộp gia hạn (ngoài lane: `modules/products`).
- `TODO(plan10-4b-future-issue)`: `verifyCertification` từ chối bản có `issued_at` tương lai, nên chưa duyệt sớm được bản gia hạn nộp trước ngày hiệu lực.
- `TODO(plan10-3a)`: cột `rejection_reason_code` đã có (0038) nhưng danh sách mã của web (DR-0044 §3) khác danh sách DB (DR-0047 §4); nối DTO `reject` là việc sau Pha 4.
- Q51–Q54 không áp vào bàn Kiểm duyệt; lane này không gắn TODO cho chúng.

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` (dòng lane `compliance`)
- [x] `plan/10-platform-staff-roles.md` §3.1 (dòng 1a, 2a của lane)
- [x] `docs/ai/decisions/README.md`
