# OCOPify — Lane `vendor-catalog`: quản sản phẩm trên bề mặt gian hàng

> **Trạng thái file này.** Đây là nội dung hoàn chỉnh của `plan/02-vendor-catalog.md`. Phiên chạy ở chế độ plan nên chỉ được ghi vào file kế hoạch của harness; người hoặc agent điều phối chép nguyên văn phần dưới (từ tiêu đề `# OCOPify — Lane vendor-catalog` trở xuống) vào `/Users/anhnon/OCOPify/plan/02-vendor-catalog.md`. Không sửa file nào khác.
>
> **Phạm vi:** route `/vendor/products` — endpoint backend giới hạn theo gian hàng trong module `products`, feature frontend `apps/web/src/features/vendor-catalog/**`, namespace locale `vendorCatalog` ở cả `vi` và `en`.
>
> **Sở hữu file** (`docs/ai/00-orchestration.md` §2): `apps/api/src/modules/products/**`, `apps/web/src/features/vendor-catalog/**`, `apps/web/src/lib/i18n/locales/{vi,en}/vendorCatalog.json`. Ngoài ba vùng này: ghi vào `docs/ai/LANES.md` cột `Chặn bởi`, không sửa (rule 12 §E1).
>
> **Nguồn thiết kế:** Figma `OCOPify` (`sLdzayGzNkNAJdylyXy7o6`), section `Vendor` (`61:4211`). Section này **không có** trong bảng node của `docs/ai/03-figma-ui-workflow.md` §1 bước 2 — xem §11.
>
> **Nguồn nghiệp vụ:** `docs/business-docs/OCOPify_Functional_Specification.md` Phân hệ 2 (Chức năng 2.1, 2.2) và Chức năng 1.4, ma trận RACI mục 4; `handover_docs/03_Product_Backlog.md` US-2.1, US-2.2, US-1.4; `handover_docs/06_Information_Architecture_Screens.md` Cụm 2 màn hình 3 và Cụm 3 màn hình 3.
>
> **Nguồn hợp đồng:** `apps/api/src/modules/products/`, `packages/api-contract/openapi.json`, `packages/shared-types/src/auth/ability.ts`.

---

## 1. Năm nguyên tắc

**Backend chỉ có bề mặt quản trị sàn, không có bề mặt gian hàng.** `AdminProductsController` có **15** endpoint (không phải 13 như `docs/ai/00-orchestration.md` §10 ghi — đếm tại `apps/api/src/modules/products/admin-products.controller.ts:61,71,82,97,110,121,136,149,160,173,188,201,212,223,235`), tất cả gác bằng một khai báo ở cấp class: `@UseGuards(PoliciesGuard)` cộng `@CheckPolicies((ability) => ability.can('manage', 'all'))` tại `admin-products.controller.ts:55-56`. `can('manage', 'all')` chỉ đúng với `PLATFORM_ADMIN` (`packages/shared-types/src/auth/ability.ts:56-59`). Nghĩa là hôm nay một chủ nhiệm HTX **không gọi được endpoint sản phẩm nào**, kể cả để đọc sản phẩm của chính mình. Lane này dựng bề mặt thứ hai, không nới guard của bề mặt thứ nhất.

**CASL đã sẵn sàng, RLS thì chưa.** `ability.ts:79` cấp `can('manage', 'Product', { vendorId })` cho mọi membership ACTIVE (OWNER, ADMIN, STAFF), lấy từ `user.activeVendorId`/`activeVendorRole`. `accessContextFor` ở `apps/api/src/core/guards/jwt-auth.guard.ts:26-39` đã trả `{ accessMode: 'vendor', vendorId }` cho đúng nhóm đó. Nhưng bốn policy RLS của `products`, `product_variants`, `product_images`, `product_certifications` **không có nhánh `vendor`** — xem §2.1. Tầng 1 (guard) và tầng 3 (RLS) không khớp nhau, và tầng 3 là tầng fail-closed, nên kết quả là 0 dòng. Không viết endpoint vendor nào trước khi §2.1 xong.

**Xuất bản không phải việc của gian hàng.** `product-publication.service.ts:21-121` thẩm định bảy điều kiện rồi mới `setPublicationStatus(..., 'PUBLISHED')` và kiểm lại bằng `isPubliclyEligible`. Nghiệp vụ nói rõ sản phẩm mới phải qua kiểm duyệt nội dung của quản trị sàn (Functional Spec Chức năng 2.1, gạch đầu dòng thứ tư; RACI dòng `Đăng bán Nông sản Khô`: HTX **Tạo & Quản lý**, Platform Admin **Kiểm duyệt nội dung**). Figma vẽ đúng chiều đó: nút `Gửi duyệt`, tab `Chờ duyệt (2)`, dòng `Hiển thị sau khi được phê duyệt`. Lane này **đề xuất** mô hình "gian hàng gửi duyệt, sàn xuất bản" và để câu chốt ở §14 — không tự chốt (rule 12 §D2).

**Tồn kho là thao tác hằng ngày, không phải một form.** US-2.2 và Functional Spec 2.2 đòi "sửa số lượng hoặc bật Tạm hết hàng chỉ với một chạm trên điện thoại". Figma `497:41783` dựng đúng thế: một bảng có cột `TỒN CÓ THỂ BÁN` sửa được tại chỗ, một công tắc `TẠM HẾT HÀNG`, một nút `Lưu 2 thay đổi` đếm số ô đã đổi. Màn hình chính của lane này là **bảng sửa tại chỗ**, không phải danh sách rồi bấm vào từng dòng.

**Không dùng lại gì từ `features/products`.** `apps/web/src/features/products/**` là storefront: `product-detail-page.tsx`, `product-gallery`, `qr-trace-modal`, `product-purchase-box`, `variant-selector`, `quantity-stepper`, `use-product-detail`, `use-vendor-products`. Mọi hook ở đó gọi endpoint công khai và trả `ProductCard`/`ProductDetail` — hình dạng của người mua, đã lọc qua `catalog_product_is_public`, nên **không bao giờ** chứa bản nháp hay sản phẩm chờ duyệt. Dùng lại là nhìn gian hàng của mình bằng mắt khách hàng và kết luận sai rằng sản phẩm đã mất.

---

## 2. Nợ kỹ thuật chặn đường

Năm món. Bốn món đầu nằm ngoài quyền ghi của lane này, nên chúng là nội dung cột `Chặn bởi` chứ không phải việc của pha B.

### 2.1. Bốn bảng sản phẩm không có nhánh RLS `vendor` (BLOCKER, chặn toàn bộ lane)

`apps/api/drizzle/0004_classy_spiral.sql:167-226` tạo bốn policy với thân y hệt nhau: `USING (current_setting('app.access_mode', true) = 'admin')` và `WITH CHECK` cùng điều kiện. `apps/api/drizzle/0006_storefront_access.sql:65-86` chỉ `ALTER ... USING` để thêm nhánh `public` (qua `catalog_product_is_public`), **không** chạm `WITH CHECK`. Không migration nào sau đó thêm nhánh `vendor` (`grep -l products_access_policy apps/api/drizzle/` chỉ ra `0004`, `0005`, `0006`, `0007`, `0017`; `0017` nói về `vendor_collections`).

Hệ quả đo được, không phải suy đoán: một transaction mở bằng `TransactionManager.runInVendorContext` đặt `app.access_mode = 'vendor'` (`apps/api/src/core/database/transaction.manager.ts:46-71`), và cả ba nhánh của policy đều false, nên `SELECT` trả 0 dòng và `INSERT`/`UPDATE` bị policy từ chối. Thêm nữa, `runInVendorContext` hiện **không có call site nào** trong `apps/api/src` — lane này là nơi đầu tiên dùng chế độ `vendor` cho dữ liệu sản phẩm.

Việc phải làm, do lane `contract` (orchestration §4: chỉ `contract` chạy `just db-generate`): một migration mới theo đúng khuôn `0017_vendor_scoped_rls.sql` — nhánh `vendor` trong `USING` và `WITH CHECK` cho `products` (`vendor_id = NULLIF(current_setting('app.vendor_id', true), '')::uuid`), cho `product_variants` và `product_certifications` (hai bảng này mang `vendor_id` riêng, xem `apps/api/drizzle/0004_classy_spiral.sql:125-133`), và cho `product_images` theo kiểu dẫn xuất từ `product_id` như `vendor_collection_products` làm. Hai ràng buộc đi kèm phải nêu trong migration: nhánh `vendor` của `USING` **không** lọc theo `status` (gian hàng phải đọc được bản nháp của chính mình), và nhánh `vendor` của `WITH CHECK` **không** được cho phép gian hàng tự đổi `status`/`published_at` — phần sau là nội dung câu hỏi §14 Q12.

### 2.2. Thiếu một trạng thái cho "chờ duyệt"

`apps/api/src/core/database/schema/products.ts:18` khai `ProductStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'`, và `check('ck_products_status', ...)` ở dòng 63 cưỡng chế đúng ba giá trị đó ở tầng DB. `QueryAdminProductsSchema` (`dto/query-products.dto.ts:46`) cũng chỉ nhận ba. Nhưng cả nghiệp vụ, IA và Figma đều có một trạng thái thứ tư: hồ sơ sản phẩm đã hoàn tất, gian hàng đã bấm `Gửi duyệt`, sàn chưa kiểm. Không có nó thì "gửi duyệt" không lưu được ở đâu, và tab `Chờ duyệt (2)` của Figma không có dữ liệu để đếm.

Việc phải làm, do lane `contract`: thêm `PENDING_REVIEW` vào enum, vào `ck_products_status`, và xuất `PRODUCT_STATUSES` từ `packages/shared-types/src/domain/enums.ts` (hiện file đó có `ENTITY_TYPES`, `APPLICATION_STATUSES`, `VENDOR_OPERATIONAL_STATUSES`, `VENDOR_MEMBERSHIP_STATUSES`, `DOCUMENT_TYPES` — **không** có hằng số nào cho sản phẩm). Chặn bởi câu hỏi §14 Q7.

### 2.3. Thiếu cột cho quy cách đóng gói và kích thước

US-2.1 ghi điều kiện nghiệm thu: "Yêu cầu nhập Trọng lượng và Kích thước bao bì". Functional Spec 2.1 cụ thể hơn: trọng lượng cố định (gam, kg) và kích thước ba chiều sau đóng hộp để bưu cục tính trọng lượng thể tích quy đổi. IA Cụm 2 màn hình 3 nhắc lại: "Kích thước 3 chiều (Dài x Rộng x Cao) sau đóng hộp". Figma `497:41555` có đủ sáu ô: `Khối lượng tịnh`, `Khối lượng cả bao bì`, `Dài`, `Rộng`, `Cao`, `Hạn sử dụng ... ngày kể từ NSX`, cộng `Quy cách đóng gói cố định` và `Thương hiệu`.

Bảng `product_variants` hôm nay không có cột nào trong số đó (`CreateProductVariantSchema` ở `dto/create-product-variant.dto.ts:4-13` chỉ có `sku`, `name`, `priceMinor`, `stockQuantity`, `isDefault`, `isActive`). Nghĩa là cước bưu chính của US-5.x không có đầu vào, và cam kết 50% hạn dùng của Chức năng 2.5 không có nơi lưu chu kỳ bảo quản.

Việc phải làm, do lane `contract`: cột trên `product_variants` — `net_weight_grams`, `gross_weight_grams`, `length_cm`, `width_cm`, `height_cm`, `shelf_life_days`, `packaging_spec` — kèm CHECK dương. Chặn bởi câu hỏi §14 Q13. Pha B của lane này **chỉ** hiển thị và sửa những cột đã có; sáu ô kia để sau, không hard-code giá trị giả.

### 2.4. Upload ảnh sản phẩm là một bề mặt admin, không có bề mặt gian hàng

`apps/api/src/modules/media/admin-media.controller.ts:33-34` gác cả controller bằng `can('manage', 'all')`, và policy `media_assets_access_policy` (`apps/api/drizzle/0003_medical_micromax.sql:115-130`) chỉ có nhánh `admin` và `public`. `ProductsService.updateImages` lại gọi `media.requirePublicImages(...)` trước khi ghi (`products.service.ts:457-460`), nên không có đường nào để một gian hàng tạo được asset rồi gắn vào sản phẩm của mình.

Module `media` **không thuộc lane nào** trong `docs/ai/00-orchestration.md` §2. Vì vậy pha B của lane này **không** làm upload ảnh. Màn hình hiển thị ảnh đã có và một dòng giải thích vì sao chưa thêm được; endpoint số 9 ở §6 khai sẵn nhưng không bật.

### 2.5. Danh sách admin không allow-list cột sắp xếp nào

`QueryAdminProductsSchema` không có `sortBy`/`sortOrder`, và `ProductsRepository.findAllForAdmin` hard-code `orderBy(desc(products.createdAt))` (`products.repository.ts:199`). `DataTableColumn.sortable` nói thẳng trong comment: cột `sortable` phải trỏ vào một field mà API allow-list, nếu không là 422 lúc chạy (`apps/web/src/shared/ui/table/column-def.ts:26-30`). Nên DTO mới của lane này phải allow-list tường minh ngay từ đầu, và bảng frontend chỉ đặt `sortable` cho đúng những cột trong allow-list đó (plan §12 mục 8 của `plan/01-plan.md`).

---

## 3. Route

Route đã tồn tại. `apps/web/src/app/router.tsx:131` có `<Route path="/vendor/products" element={<UnderConstruction />} />`, thêm ngày 2026-10-17 theo [DR-0007](../docs/ai/decisions/0007-bon-entry-sidebar-chua-co-route.md). `apps/web/src/app/navigation/nav.ts:84-88` khai entry `/vendor/products`, `labelKey: 'vendorProducts'`, icon `Package`, `can: { action: 'manage', subject: 'Product' }`, `inSidebar: true`, `group: 'vendor'`. Nhãn đã có ở cả hai locale (`nav.json:13`: "Sản phẩm" / "Products").

| Route              | Màn hình                                 | Điều kiện                  |
| :----------------- | :--------------------------------------- | :------------------------- |
| `/vendor/products` | Danh sách sản phẩm + sửa tồn kho tại chỗ | `can('manage', 'Product')` |

**Pha B chỉ đổi `element` của route này, không thêm route.** `router.tsx` thuộc `ui-foundation` (rule 12 §E2), và `apps/web/test/nav-registry.test.tsx` khẳng định mọi entry `inSidebar: true` phải có route đăng ký — thêm một route con là chạm file hội tụ và làm đỏ một test của lane khác.

Hệ quả thiết kế: **một route, mọi trạng thái nằm trên URL search params**, không có `/vendor/products/:id` và không có `/vendor/products/new`. Chi tiết và form sửa mở trong `SidePanel` hoặc `Dialog` của `shared/ui`, và URL phản ánh nó:

| Param             | Nghĩa                                                               |
| :---------------- | :------------------------------------------------------------------ |
| `?tab=`           | `selling` \| `pending` \| `hidden` \| `out-of-stock`                |
| `?page=`, `?q=`   | phân trang và tìm theo tên hoặc SKU                                 |
| `?sort=`          | `field:direction`, qua `serializeSort`/`parseSort`                  |
| `?product=<uuid>` | mở panel chi tiết của một sản phẩm                                  |
| `?cert=`          | lọc theo tình trạng chứng nhận (Figma: `Chứng nhận OCOP: Tất cả ⌄`) |

Lý do bắt buộc URL: F5 giữa lúc sửa tồn kho không được quay về tab đầu, và một chủ nhiệm HTX gửi link "mấy sản phẩm đang chờ duyệt" cho cán bộ sàn phải mở ra đúng chỗ đó (rule 04 §C3).

Khi gian hàng chưa `READY_FOR_SALE` hoặc `isActive = false`: trang vẫn mở, danh sách vẫn đọc được, nhưng có dải cảnh báo ở đầu và mọi hành động đổi trạng thái xuất bản bị `CanAction mode="disable"` kèm lý do. Không redirect — một gian hàng bị tạm khoá vẫn cần nhìn thấy hàng của mình.

---

## 4. Primitive cần

`apps/web/src/shared/ui/` có 61 primitive, 0 vi phạm `lint-ui` (`docs/ai/LANES.md` §1). Lane này **không cần primitive mới nào**. Bảng dưới là ánh xạ từ nhu cầu sang primitive đã có, để pha B không tự dựng lại.

| Nhu cầu                                            | Primitive đã có                                                                                 |
| :------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| Bảng sản phẩm, sáu trạng thái                      | `DataTable` + `DataTableColumn` + `SortState` (`shared/ui/table/`)                              |
| Thanh tìm kiếm và filter trong cùng thẻ            | `TableToolbar`, `FilterChips`, `ColumnVisibilityMenu`                                           |
| Bốn tab `Đang bán / Chờ duyệt / Tạm ẩn / Hết hàng` | `Tabs`                                                                                          |
| Ô sửa tồn kho tại chỗ                              | `NumberField`                                                                                   |
| Công tắc `Tạm hết hàng`                            | `CheckboxField` (xem §9 — không dựng switch mới)                                                |
| Panel chi tiết / form sửa                          | `SidePanel`, hoặc `Dialog` cho xác nhận                                                         |
| Xác nhận hành động không lùi được                  | `ConfirmDialog`                                                                                 |
| Trạng thái sản phẩm, hạng sao OCOP                 | `StatusChip`, `Badge`                                                                           |
| Ba thẻ số đầu trang                                | `Card` + `Stack` (Figma `497:41783` có `48 SKU đang bán`, `05 Sắp hết hàng`, `03 Tạm hết hàng`) |
| Dải cảnh báo chứng nhận sắp hết hạn                | `Alert`                                                                                         |
| Rỗng, lỗi, đang tải                                | `EmptyState`, `ErrorState`, `SkeletonTable`, `PageLoader`                                       |
| Thuộc tính dạng `<dl>` trong panel                 | `DataList`                                                                                      |
| Chân form sửa trên mobile                          | `StickyFormBar`                                                                                 |
| Gate quyền trên từng nút                           | `CanAction` (`mode="disable"` + `reason`, `shared/ui/can-action.tsx:41-43`)                     |
| Phân trang server                                  | `Pagination`                                                                                    |
| Tiêu đề trang                                      | `PageHeader`, `PageShell`                                                                       |

Nếu pha B thấy thiếu: đó là §D1 của rule 12 — được tự quyết, nhưng phải viết Decision Record **trước**, và sửa primitive có sẵn thay vì tạo bản song song. Và primitive mới thuộc `ui-foundation`, nên phải xin qua `LANES.md`, không tự sửa `shared/ui/`.

---

## 5. Màn hình

Một route, ba vùng, hai lớp nổi. Tất cả nhãn tiếng Việt dưới đây lấy từ Figma `659:45398` (mobile) và `497:41783` (desktop), đã đối chiếu với IA Cụm 2 màn hình 3.

### 5.1. Đầu trang — ba thẻ số và một dải cảnh báo

Ba thẻ: `SKU đang bán`, `Sắp hết hàng`, `Tạm hết hàng`. Số lấy từ `meta` của endpoint danh sách (§6 endpoint 1), không đếm ở client trên trang hiện tại — đếm trên 20 dòng của trang 1 rồi ghi "48" là một con số sai.

Dải `Alert` chỉ hiện khi có chứng nhận sắp hết hạn, nội dung theo Figma `497:42506`: `Chứng nhận <số> sẽ hết hạn sau <n> ngày` cộng câu giải thích hệ quả. Mốc cảnh báo 90/60/30 ngày là của Functional Spec 1.4 và US-1.4; FE **không** tự định nghĩa mốc, nó đọc từ dữ liệu chứng nhận và so với `expiresAt`. Khi đã có chứng nhận hết hạn: dải thứ hai nói thẳng số sản phẩm đang bị ẩn — "Các sản phẩm liên kết không còn hiển thị trên gian hàng cho đến khi hồ sơ gia hạn được duyệt". Câu này đúng với cơ chế thật: `catalog_product_is_public` (`apps/api/drizzle/0006_storefront_access.sql:39-58`) đòi một chứng nhận `is_current AND status = 'VERIFIED' AND expires_at > statement_timestamp()`, nên sản phẩm rơi khỏi storefront **mà `products.status` vẫn là `PUBLISHED`**. Chữ trên giao diện phải nói "đang bị ẩn", không nói "đã gỡ bán".

### 5.2. Bảng sản phẩm — màn hình chính

`DataTable` trong `Card isFlush`, `toolbar` là `TableToolbar` + `FilterChips`, `footer` là `Pagination`. Cột, theo đúng thứ tự Figma `497:41783` và bổ sung hai cột IA đòi:

| Cột            | `kind`     | `sortable`                       | Ghi chú                                          |
| :------------- | :--------- | :------------------------------- | :----------------------------------------------- |
| Sản phẩm       | `identity` | `name` (nếu allow-list)          | tên + dòng phụ quy cách; link mở `?product=<id>` |
| SKU            | `code`     | không                            | `tabular-nums` tự động theo `kind`               |
| Hạng sao OCOP  | `badge`    | không                            | `Badge`, lấy từ chứng nhận hiện hành             |
| Tồn có thể bán | `number`   | `stockQuantity` (nếu allow-list) | `NumberField` sửa tại chỗ                        |
| Giá            | `number`   | `priceMinor` (nếu allow-list)    | `Intl.NumberFormat`, biến thể mặc định           |
| Tạm hết hàng   | `boolean`  | không                            | công tắc, ghi `variant.isActive`                 |
| Trạng thái     | `status`   | không                            | `StatusChip`                                     |
| Cập nhật       | `datetime` | `updatedAt`                      | `priority: 2`, rơi dưới `lg`                     |
| Hành động      | `actions`  | không                            | `hideable: false`                                |

Sáu trạng thái của `DataTable` dùng đủ (`data-table.tsx:25`): `loading` lúc vào trang, `reloading` khi đổi filter — `placeholderData: keepPreviousData` như `use-applications.ts:52` để bảng không trắng, `ready`, `empty` (gian hàng chưa có sản phẩm nào: `EmptyState` với nút `Đăng sản phẩm mới`), `no-results` (có sản phẩm nhưng filter không khớp: nút xoá filter, **không** phải nút đăng sản phẩm), `error` (`ErrorState` + `refetch`).

Phân biệt `empty` và `no-results` không phải chi tiết: một HTX có 48 sản phẩm mà thấy "Bạn chưa có sản phẩm nào" sẽ nghĩ dữ liệu đã mất.

### 5.3. Sửa tồn kho theo lô

Cột `Tồn có thể bán` và `Tạm hết hàng` sửa được ngay trên dòng. Thay đổi tích vào một bộ nháp trong state cục bộ của trang; chân bảng hiện nút `Lưu <n> thay đổi` (Figma dùng đúng chữ này) và nút `Hoàn tác`. Khi lưu: gọi lần lượt endpoint 7 cho từng biến thể đã đổi, hiện tiến độ, và nếu một dòng lỗi thì **giữ nguyên ô đó ở trạng thái đã sửa kèm lỗi tại chỗ**, không rollback cả lô — một HTX sửa 5 dòng mà mất cả 5 vì dòng thứ 3 sai là tệ hơn.

Vì sao không auto-save từng ô: một chủ nhiệm HTX sửa tồn kho bằng điện thoại ngoài vườn, mạng chập chờn; mỗi ký tự một request là 20 request nửa chừng. Vì sao không một endpoint batch: xem §14 Q14.

Hai thứ phải đúng ngay: ô tồn kho là `NumberField` với `min=0` (khớp `stockQuantity: z.number().int().min(0)`), và khi về 0 thì dòng đổi sang nhãn `Hết hàng` ngay trên client — Functional Spec 2.2 nói nhãn đó khoá nút đặt mua, nên người bán phải thấy nó cùng lúc với khách.

### 5.4. Panel chi tiết một sản phẩm — `?product=<uuid>`

`SidePanel`. Trên: `DataList` các thuộc tính (tên, slug, ngành hàng, tỉnh xuất xứ, trạng thái, ngày xuất bản). Giữa: danh sách biến thể, mỗi dòng SKU + giá + tồn + cờ mặc định. Dưới: chứng nhận OCOP liên kết — số quyết định, hạng sao, cơ quan cấp, hiệu lực, trạng thái `PENDING`/`VERIFIED`, và số ngày còn lại. Cuối: album ảnh ở dạng chỉ đọc kèm một dòng nói rõ việc tải ảnh mới chưa mở (§2.4), không phải một vùng kéo-thả chết.

Các hành động trong panel, mỗi cái bọc `CanAction`: `Chỉnh sửa`, `Gửi duyệt` (chỉ khi `DRAFT`), `Tạm ẩn` (chỉ khi `PUBLISHED`), `Lưu kho`. Bốn hành động sau đều treo ở §14 — pha B dựng UI, gắn `TODO(<mã-câu-hỏi>)` và để nút ở `mode="disable"` cho tới khi câu hỏi được chốt. Rule 12 §A3 đòi đúng thế: `TODO(` phải có mục tương ứng trong `docs/ai/LANES.md`.

### 5.5. Form tạo và sửa sản phẩm

Figma `497:41555` dựng bốn bước: `1 Thông tin cơ bản`, `2 OCOP & pháp lý`, `3 Quy cách & vận chuyển`, `4 Xem lại`, cộng một thẻ `Tiến độ hoàn thiện` đếm "3/4 mục hợp lệ · Còn 1 lỗi chặn" và một dải lỗi chặn ở đầu.

Pha B dựng **bước 1 và bước 2**, đúng những trường hợp đồng đã có:

- Bước 1: `Tên sản phẩm` (`name`, min 1 max 255), `slug` (regex `^[a-z0-9]+(-[a-z0-9]+)*$` — cùng luật ở DTO `create-product.dto.ts:12-15` và CHECK `ck_products_slug`), `Ngành hàng` (`categoryId`), `Tỉnh xuất xứ` (`originProvinceId`), `Mô tả ngắn` (`summary`, max 500), `description` (max 10000).
- Bước 2: chọn chứng nhận OCOP để liên kết, hiển thị đúng khối xác nhận của Figma — số quyết định, hạng sao, hiệu lực đến ngày, chủ thể — và nhãn `Liên kết hợp lệ` chỉ hiện khi chứng nhận đó `VERIFIED` và còn hạn.

Bước 3 (quy cách, khối lượng, kích thước, hạn dùng) **không dựng** — §2.3. Khối `Vận chuyển lạnh` của Figma **không dựng và sẽ không dựng** — §11.

`isFeatured` và `featuredSortOrder` của `UpdateProductSchema` (`dto/update-product.dto.ts:18-19`) là công cụ biên tập trang chủ của sàn. DTO của gian hàng phải `omit` hai field đó; để lọt là cho một HTX tự đẩy mình lên trang chủ.

---

## 6. Hợp đồng dễ sai — endpoint đề xuất

Một controller mới, `apps/api/src/modules/products/vendor-products.controller.ts`, trong module lane này sở hữu. Gác ở cấp class: `@UseGuards(PoliciesGuard)` + `@CheckPolicies((ability) => ability.can('manage', 'Product'))`. Câu hỏi dạng type-level này đúng với mọi membership ACTIVE và sai với `CUSTOMER` — customer chỉ có `can('read', 'Product', { isPublished: true })` (`ability.ts:65`), và `PLATFORM_ADMIN` cũng qua được vì `manage all`, điều đó chấp nhận được vì tầng RLS vẫn lọc theo `app.vendor_id`.

Ba tầng, như `policies.guard.ts:13-18` mô tả: tầng 1 guard trên route; tầng 2 trong service, so `ability.can('manage', subject('Product', { id, vendorId, isPublished }))` trên bản ghi đã đọc; tầng 3 RLS. Không bỏ tầng 2 chỉ vì tầng 3 đã lọc — tầng 3 không phân biệt được OWNER với STAFF nếu sau này quyền tách ra.

Mọi endpoint dùng `txManager.runInRequestContext(...)`, tức chế độ `vendor` mà `accessContextFor` đã đặt. **Không** dùng `runAsAdmin` — và lưu ý tham số đầu của `runAsAdmin(reason, fn)` là một **chuỗi lý do cho log kiểm toán**, không phải userId, dù `ProductsService` đang truyền `user.id` vào đó (`transaction.manager.ts:96-98` so với `products.service.ts:284`).

| #   | Method + path                                     | Guard / policy             | DTO                                                                                      | tx mode  | Trạng thái pha B              |
| :-- | :------------------------------------------------ | :------------------------- | :--------------------------------------------------------------------------------------- | :------- | :---------------------------- |
| 1   | `GET /api/v1/vendor/products`                     | `can('manage', 'Product')` | `QueryVendorProductsDto` (mới)                                                           | `vendor` | làm                           |
| 2   | `GET /api/v1/vendor/products/:id`                 | như trên                   | —                                                                                        | `vendor` | làm                           |
| 3   | `POST /api/v1/vendor/products`                    | như trên                   | `CreateProductDto` (dùng lại; `vendorId` từ context)                                     | `vendor` | làm                           |
| 4   | `PATCH /api/v1/vendor/products/:id`               | như trên                   | `UpdateVendorProductDto` = `UpdateProductSchema.omit({ isFeatured, featuredSortOrder })` | `vendor` | làm, trừ khi `PUBLISHED` → Q9 |
| 5   | `POST /api/v1/vendor/products/:id/variants`       | như trên                   | `CreateProductVariantDto` (dùng lại)                                                     | `vendor` | làm                           |
| 6   | `PATCH /api/v1/vendor/product-variants/:id`       | như trên                   | `UpdateProductVariantDto` (dùng lại)                                                     | `vendor` | làm                           |
| 7   | `PATCH /api/v1/vendor/product-variants/:id/stock` | như trên                   | `UpdateVariantStockDto` (mới: `stockQuantity`, `isActive?`)                              | `vendor` | làm — đường nóng của §5.3     |
| 8   | `DELETE /api/v1/vendor/product-variants/:id`      | như trên                   | —                                                                                        | `vendor` | làm                           |
| 9   | `PUT /api/v1/vendor/products/:id/images`          | như trên                   | `UpdateProductImagesDto` (dùng lại)                                                      | `vendor` | **không bật** — §2.4          |
| 10  | `POST /api/v1/vendor/products/:id/submission`     | như trên                   | —                                                                                        | `vendor` | chờ Q7 + §2.2                 |
| 11  | `DELETE /api/v1/vendor/products/:id/publication`  | như trên                   | —                                                                                        | `vendor` | chờ Q9                        |
| 12  | `GET /api/v1/vendor/product-certifications`       | như trên                   | `QueryVendorCertificationsDto` (mới)                                                     | `vendor` | làm — nuôi dải cảnh báo §5.1  |
| 13  | `POST /api/v1/vendor/products/:id/certifications` | như trên                   | `CreateProductCertificationDto` (dùng lại)                                               | `vendor` | chờ Q11 + §2.4                |

`QueryVendorProductsDto`, allow-list tường minh:

```
page, limit (max 100), search (max 100), status?, categoryId?,
certificationState?: 'VALID' | 'EXPIRING' | 'EXPIRED',
stockState?: 'IN_STOCK' | 'LOW' | 'OUT',
sortBy: enum(['createdAt','updatedAt','name','stockQuantity','priceMinor']).default('createdAt'),
sortOrder: enum(['asc','desc']).default('desc')
```

`.strict()` như mọi DTO khác trong module. Không có `vendorId` và không có `vendorSlug` trong DTO này: gian hàng lấy từ phiên, nhận từ query là mở một đường đọc chéo gian hàng ở tầng ứng dụng kể cả khi RLS chặn.

Hai thứ **không** lặp lại: `ProductsService` giữ nguyên, lane thêm `VendorProductsService` dùng chung `ProductsRepository` (`findById`, `findAllForAdmin` không dùng được vì nó không nhận `vendorId` — thêm `findAllForVendor(vendorId, dto, tx)` cạnh nó), `ProductCertificationService` và `MediaService`. `ProductPublicationService.publishProduct` **không** gọi từ bề mặt vendor.

`just contract` sau mỗi lần đổi DTO, commit cả `packages/api-contract/openapi.json` và `src/generated.ts`, không sửa tay (orchestration §6). Type response ở FE lấy từ `@repo/api-contract`; luật validate lấy từ `@repo/shared-types` khi lane `contract` đã nâng lên, trước đó dùng DTO của module.

---

## 7. State

| Loại                                          | Dùng gì                                              |
| :-------------------------------------------- | :--------------------------------------------------- |
| Danh sách, chi tiết, chứng nhận               | TanStack Query, `keepPreviousData`                   |
| `tab`, `page`, `q`, `sort`, `product`, `cert` | URL search params                                    |
| Bộ nháp tồn kho đang sửa (§5.3)               | `useState` cục bộ của trang, `Map<variantId, draft>` |
| Form tạo/sửa sản phẩm                         | `react-hook-form` cục bộ trong panel                 |
| Phiên và `activeVendorId`                     | `entities/session`, selector hẹp                     |

Query key factory ở `features/vendor-catalog/api/keys.ts`, theo khuôn `compliance-review/api/keys.ts`:

```
vendorCatalogKeys.all = ['vendor-products']
vendorCatalogKeys.list(query) = [...all, query]
vendorCatalogKeys.detail(id) = [...all, 'detail', id]
vendorCatalogKeys.certifications() = ['vendor-product-certifications']
```

Invalidate hẹp: lưu một lô tồn kho thì `invalidate(vendorCatalogKeys.all)`; sửa chi tiết một sản phẩm thì invalidate `detail(id)` **và** `all` (dòng trong bảng cũng đổi); không bao giờ đụng key của `features/products` — storefront có cache riêng và nó đúng.

Danh sách đọc bằng `apiClient.getEnvelope`, không phải `get`: `meta` là anh em của `data`, và `get` bóc envelope sẽ làm mất số trang (`use-applications.ts:36-38`).

**Không có draft `localStorage`.** Bộ nháp tồn kho sống trong RAM của trang. Lý do: nó không phải form dài 4 bước như wizard onboarding; và một con số tồn kho cũ nằm trong `localStorage` của máy tính dùng chung ở trụ sở HTX, được restore 3 ngày sau, là một lần bán quá hàng.

Mọi gọi API qua `lib/http/client.ts`. `fetch` thô và `axios` trong feature là ESLint error.

---

## 8. Bảo mật và PII

**Dữ liệu sản phẩm không phải PII**, nhưng cách ly giữa hai gian hàng thì nghiêm ngặt như PII. Ba điều kiện phải đồng thời đúng trước khi pha B tuyên bố xong:

1. Mọi endpoint của §6 chạy trong chế độ `vendor`, không `admin`. Một lần `runAsAdmin` lọt vào đây là mở toàn bộ catalog của sàn cho một gian hàng.
2. Migration RLS của §2.1 đã merge, và có integration test chứng minh: gian hàng A không `SELECT` được sản phẩm của B, không `UPDATE` được biến thể của B, và `INSERT` với `vendor_id` của B bị policy từ chối.
3. Không endpoint nào nhận `vendorId` từ client. Đọc từ `AuthContext.activeVendorId` — mà bản thân nó đã được `JwtAuthGuard` lấy từ DB sau khi kiểm membership, không lấy từ claim trong token (`jwt-auth.guard.ts:120-122` nói rõ token `vendorId` chỉ là gợi ý).

Hai thứ liên quan PII có mặt gián tiếp: chứng nhận OCOP mang số quyết định và cơ quan cấp — không bí mật, in được. Ảnh quyết định OCOP đi qua `media_assets` với `visibility`; không đưa signed URL vào query key, không log.

Audit: mọi mutation ghi `auditLogs` qua `ProductsRepository.auditMutation(actorId, resourceId, action, tx)` (`products.repository.ts:35-37`). Hành động mới cần tên mới: `VENDOR_PRODUCT_CREATED`, `VENDOR_PRODUCT_UPDATED`, `VENDOR_VARIANT_STOCK_UPDATED`, `VENDOR_PRODUCT_SUBMITTED`. Lưu ý `auditMutation` hiện **không** ghi `vendorId` (khác `auditCertification`, dòng 63-77 có ghi) — thêm nó vào đường vendor, nếu không nhật ký không trả lời được "gian hàng nào đã đổi".

---

## 9. Accessibility

- Ô sửa tồn kho trong bảng là `NumberField` thật, có `<label>` ẩn mang tên sản phẩm: "Tồn kho của Trà xanh Shan Tuyết cổ thụ". Một `<input>` không nhãn trong bảng là 48 ô giống hệt nhau với trình đọc màn hình.
- Công tắc `Tạm hết hàng` dùng `CheckboxField`. Không dựng `role="switch"` mới chỉ để giống Figma; nếu thật cần switch thì đó là một primitive của `ui-foundation` kèm DR, không phải một `div` bấm được.
- Hàng đổi giá trị mà chưa lưu: dấu hiệu phải đọc được không chỉ bằng màu — thêm chữ hoặc icon, vì `rowClassName` chỉ đổi nền.
- Nút `Lưu <n> thay đổi` thông báo số thay đổi qua `aria-live="polite"`; lưu xong thì toast có `aria-live`.
- `SidePanel` có focus trap và trả focus về dòng đã mở nó. Đóng panel thì xoá `?product=` khỏi URL bằng `replace`, không `push` — nếu không nút back thành nút mở lại panel.
- Cột `sortable` phát `aria-sort` — `DataTableHeader` đã làm, miễn là đừng đặt `sortable` cho cột không có trong allow-list.
- 390px: bảng tự stack dưới `md` (`data-stacked`, `data-label` trong `data-table.tsx:119,155`), nên mọi cột quay lại dạng nhãn-giá trị. Mọi control 44px; chân form dùng `StickyFormBar`. Figma `659:45398` là bản mobile và nó là bản phải chạy được trước — chủ nhiệm HTX sửa tồn kho bằng điện thoại.
- `just lint` chạy `--max-warnings=0` với `eslint-plugin-jsx-a11y`, nên vi phạm a11y là build đỏ.

---

## 10. i18n

Namespace mới: `vendorCatalog`, có mặt ở **cả** `apps/web/src/lib/i18n/locales/vi/vendorCatalog.json` và `.../en/vendorCatalog.json`. Hai file này thuộc lane (orchestration §2).

**Chặn:** namespace phải được khai trong `apps/web/src/lib/i18n/index.ts` (`import`, rồi hai dòng trong `resources.vi` và `resources.en`, theo khuôn `vendorOnboarding` ở dòng 11, 19, 32, 42). File đó **không** thuộc cột `Sở hữu` của lane nào. Xem §14 Q15.

Nhóm key: `title`, `tabs.*`, `columns.*`, `status.*`, `stock.*`, `actions.*`, `empty.*`, `errors.*`, `certification.*`, `toast.*`.

Ba luật nội dung:

1. Một trạng thái một tên ở mọi chỗ. Figma dùng cả `Đang bán` (mobile) và `PUBLISHED` nghĩa tương đương, cả `Tạm ẩn` và `Tạm hết hàng` — hai cái sau **khác nhau**: `Tạm hết hàng` là biến thể `isActive = false` hoặc tồn 0; `Tạm ẩn` là sản phẩm rút khỏi storefront. Chốt một bộ nhãn trong locale và dùng đúng nó ở bảng, panel, toast.
2. Nhãn trạng thái sản phẩm sinh từ hằng số, không hard-code chuỗi trong JSX. Khi `contract` xuất `PRODUCT_STATUSES` thì map từ đó (§2.2).
3. Tên sản phẩm, SKU, số quyết định là **dữ liệu**, không vào file locale.

Định dạng: giá bằng `Intl.NumberFormat` (lưu ý Figma dùng lẫn `350.000đ` và `168.000₫` — chọn một, và để `Intl` quyết); số trong bảng có `tabular-nums` (`columnNumericClass` tự thêm cho `number`/`datetime`/`code`); ngày dùng `<time dateTime>`; số ngày còn lại của chứng nhận in dạng `còn 89 ngày` / `đã hết hạn`, không in timestamp thô.

---

## 11. Không lấy từ Figma

Figma **có** màn hình cho lane này, trong section `Vendor` (`61:4211`) — section mà bảng node của `docs/ai/03-figma-ui-workflow.md` không liệt kê. Năm frame desktop và mười lăm frame mobile; bốn frame liên quan trực tiếp:

| Node        | Tên frame                           |
| :---------- | :---------------------------------- |
| `497:41783` | `OCOPify · Quản lý tồn kho nhanh`   |
| `497:41555` | `OCOPify · Tạo sản phẩm`            |
| `497:42506` | `OCOPify · Quản lý chứng nhận OCOP` |
| `659:45398` | `Mobile · Sản phẩm & Quản lý kho`   |

Giữ từ đó: thứ tự cột, bốn tab, nhãn tiếng Việt, nội dung dải cảnh báo, nhãn ba thẻ số, chữ trên nút. Bỏ:

| Figma                                                                                     | Lý do bỏ                                                                                                                            | Thay bằng                                           |
| :---------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------- |
| Khối `Vận chuyển lạnh`, checkbox `chuỗi lạnh 2–8°C`, upload nhật ký nhiệt độ              | MVP chặn hoàn toàn hàng tươi sống và hàng cần chuỗi lạnh — Functional Spec mục 3 nguyên tắc 1. Dựng là dựng một luồng ngoài phạm vi | bỏ hẳn                                              |
| `Ngành hàng: Thực phẩm tươi sống`, sản phẩm mẫu `Sữa chua nếp cẩm`, `Hạn sử dụng 07 ngày` | cùng lý do: ví dụ trong Figma là một mặt hàng MVP không cho đăng                                                                    | ví dụ lấy từ nhóm nông sản khô                      |
| Thanh trạng thái iOS `9:41` trong frame mobile                                            | khung chụp của Figma                                                                                                                | bỏ hẳn                                              |
| Footer lặp trong từng frame (`© 2026 OCOPify`, `Quy chế hoạt động`…)                      | layout dùng chung                                                                                                                   | `StorefrontFooter` của `shared/ui`                  |
| Ký tự `☆` và `★` viết thẳng vào text                                                      | là glyph chữ dùng làm icon; `lint-ui` C4 chặn emoji trên giao diện                                                                  | icon `Star` của `lucide-react` + `text-ocop-star`   |
| Số đệm 0 (`48`, `05`, `03`, `08`, `02`, `01`)                                             | đệm 0 là một quyết định định dạng của người vẽ, không phải dữ liệu                                                                  | `Intl.NumberFormat`                                 |
| Sidebar bảy mục `Thiết lập ưu đãi`, `Chăm sóc khách hàng`, `Hồ sơ sao & ATTP`…            | sidebar là của `ui-foundation` và `nav.ts` đã chốt registry (DR-0007)                                                               | không chạm `nav.ts`                                 |
| `Đã đồng bộ lúc 10:24`                                                                    | hàm ý một cơ chế đồng bộ nền chưa tồn tại                                                                                           | `Cập nhật lần cuối <thời gian>` từ `updatedAt` thật |
| Nút `Nhập file` trong toolbar tồn kho                                                     | nhập Excel tồn kho không có trong backlog MVP                                                                                       | bỏ, không để nút chết                               |
| Bảng màu slate, radius, cỡ chữ, shadow, khoảng cách tuyệt đối                             | `@theme` của repo là nguồn duy nhất; `lint-ui` chặn                                                                                 | bảng quy đổi `docs/ai/03-figma-ui-workflow.md` §2   |

Mỗi dòng cố ý lệch Figma phải có một dòng trong Decision Record của pha B (rule 12 §B2 bước 5).

---

## 12. Definition of Done

Bổ sung cho `docs/rules/12-ai-agent-protocol.md` §I, không thay thế.

1. `just typecheck`, `just lint` (`--max-warnings=0`), `just lint-ui` sạch. `lint-ui` nay nằm trong `just verify` và con số cơ sở là **0** (`LANES.md` §1) — thêm một vi phạm là CI đỏ.
2. `just verify` exit `0`.
3. Không `any`, không `@ts-ignore`, không `as never`, kể cả trong test.
4. Type response từ `@repo/api-contract`; `just contract` đã chạy, `openapi.json` và `generated.ts` đã commit.
5. Mọi chuỗi UI có ở cả `vi` và `en`; i18n parity không giảm (hiện 8 namespace, 612 key → 9 namespace).
6. Chỉ sửa file trong cột `Sở hữu`. `router.tsx` chỉ đổi `element` của route `/vendor/products`, không thêm route. `nav.ts`, `globals.css`, `shared/ui/**`, `drizzle/**`, `shared-types/**` không chạm.
7. Integration test chứng minh cách ly: gian hàng A không đọc, không ghi được sản phẩm, biến thể, ảnh và chứng nhận của gian hàng B; và một transaction không đặt `access_mode` trả 0 dòng.
8. Không cột nào `sortable` khi `QueryVendorProductsDto` chưa allow-list field đó.
9. Sáu trạng thái của `DataTable` đều dựng; `empty` và `no-results` khác nhau về nội dung và về nút.
10. Chạy được ở 390px: gutter 16px, không scroll ngang, control 44px, bảng stack.
11. Đi hết màn hình bằng bàn phím: mở panel, sửa một ô tồn kho, lưu, đóng panel, focus trở về dòng cũ.
12. Mọi giá trị nghiệp vụ chưa chốt có `TODO(<mã>)` tại chỗ **và** một dòng trong `LANES.md` §3.
13. Mọi quyết định hình thức có file trong `docs/ai/decisions/`, viết **trước** khi code.
14. `docs/ai/LANES.md` dòng lane đã cập nhật; `docs/rules/11-ui-design-system.md` cập nhật nếu có primitive hoặc variant mới.

---

## 13. Thứ tự làm

| Bước | Nội dung                                                                                                                                                                                                                                                                                                                                                     | Vì sao đứng ở đây                                                                  |
| :--- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| 0    | **Gate pha A**: người chốt Q7–Q15 ở §14                                                                                                                                                                                                                                                                                                                      | Q7 quyết định có `PENDING_REVIEW` hay không, tức quyết định bốn tab và endpoint 10 |
| 1    | Lane `contract`: migration nhánh RLS `vendor` cho bốn bảng (§2.1)                                                                                                                                                                                                                                                                                            | Không có nó thì mọi endpoint của §6 trả 0 dòng. Chặn tất cả phần sau               |
| 2    | Lane `contract`: `PENDING_REVIEW` + `PRODUCT_STATUSES` (§2.2), nếu Q7 chốt theo khuyến nghị                                                                                                                                                                                                                                                                  | Form và tab sinh từ hằng số này                                                    |
| 3    | Lane này: `QueryVendorProductsDto`, `UpdateVariantStockDto`, `UpdateVendorProductDto`, `VendorProductsService`, `findAllForVendor`, endpoint 1–2–12, `just contract`                                                                                                                                                                                         | Đọc trước ghi: một bảng đọc được là bằng chứng RLS ở bước 1 đúng                   |
| 4    | Lane này: test integration cách ly hai gian hàng                                                                                                                                                                                                                                                                                                             | Phải xanh **trước** khi có endpoint ghi, không phải sau                            |
| 5    | Lane này: endpoint 7 (tồn kho), rồi 6, 5, 8                                                                                                                                                                                                                                                                                                                  | Tồn kho là đường nóng của nghiệp vụ, và là endpoint ghi đơn giản nhất              |
| 6    | FE: `features/vendor-catalog/` — `api/keys.ts`, `api/use-vendor-products.ts`, `api/use-vendor-certifications.ts`, `api/use-stock-mutations.ts`, `pages/vendor-products-page.tsx`, `components/product-table-columns.tsx`, `components/stock-cell.tsx`, `components/catalog-stats-bar.tsx`, `components/certification-alert.tsx`, locale hai file, `index.ts` | Dựng trên dữ liệu thật, không mock                                                 |
| 7    | FE: `components/product-detail-panel.tsx` + `?product=` trên URL                                                                                                                                                                                                                                                                                             | Panel đọc được trước khi panel ghi được                                            |
| 8    | Lane này: endpoint 3–4 và `components/product-form-panel.tsx` (bước 1 và 2 của §5.5)                                                                                                                                                                                                                                                                         | Tạo và sửa đứng sau đọc, vì nó cần biết hình dạng chi tiết đã đúng                 |
| 9    | Endpoint 10–11 và nút `Gửi duyệt` / `Tạm ẩn`                                                                                                                                                                                                                                                                                                                 | Chỉ làm sau khi Q7, Q9, Q10 đã chốt                                                |
| 10   | Đổi `element` của `/vendor/products` trong `router.tsx` từ `UnderConstruction` sang page thật                                                                                                                                                                                                                                                                | Một dòng, làm cuối, để `nav-registry.test.tsx` không đỏ giữa đường                 |
| 11   | Test FE: bảng sáu trạng thái, sửa lô tồn kho, URL params sống qua F5, `CanAction` ẩn/disable đúng                                                                                                                                                                                                                                                            | Xem §14 Q16 về nơi đặt file test                                                   |

Bước 1 không gộp vào bước 3 và không chạy song song: nếu nhánh policy đổi hình sau khi service đã viết thì phải sửa cả hai phía cùng lúc, và một trong hai phía thuộc lane khác.

Test pha B phải viết:

- `apps/api/src/modules/products/__tests__/vendor-products.service.spec.ts` — quyền: STAFF của gian hàng A không chạm được sản phẩm của B; `sortBy` ngoài allow-list bị 422; `isFeatured` gửi lên bị `.strict()` từ chối.
- `apps/api/src/modules/products/__tests__/vendor-products-rls.integration.spec.ts` — ba khẳng định của §12 mục 7, cộng một khẳng định transaction không có `access_mode` trả 0 dòng.
- Test FE (vị trí chờ Q16): bảng dựng đủ sáu trạng thái; sửa hai ô rồi `Lưu 2 thay đổi` gọi đúng hai lần endpoint 7; một lần lỗi không rollback ô còn lại; `?tab=pending` sống qua remount; nút `Gửi duyệt` bị disable kèm `title` khi thiếu quyền.

---

## 14. Câu hỏi còn mở

Không agent nào tự chốt (rule 12 §D2, §A3). Mỗi câu có khuyến nghị và chứng cứ để người chốt nhanh; khuyến nghị **không phải** quyết định. Số tiếp tục dãy của `docs/ai/LANES.md` §3 (đã dùng 1–6).

**Q7 — Ai được xuất bản một sản phẩm: gian hàng hay quản trị sàn?**
_Khuyến nghị:_ gian hàng **gửi duyệt** (`DRAFT` → `PENDING_REVIEW`), quản trị sàn **xuất bản** (`PENDING_REVIEW` → `PUBLISHED` qua `POST admin/products/:id/publication` đã có). Gian hàng không bao giờ gọi `publishProduct`.
_Chứng cứ:_ Functional Spec Chức năng 2.1, gạch đầu dòng 4 — "Sản phẩm đăng mới phải qua kiểm duyệt nội dung của quản trị sàn trước khi hiển thị công khai"; RACI dòng `Đăng bán Nông sản Khô` — HTX "Tạo & Quản lý", Platform Admin "Kiểm duyệt nội dung"; IA Cụm 3 màn hình 3 `Kiểm duyệt Sản phẩm` với CTA `[Duyệt hiển thị]`, `[Khóa/Từ chối]`; Figma `497:41555` có nút `Gửi duyệt` và dòng `Hiển thị sau khi được phê duyệt`, Figma `659:45398` có tab `Chờ duyệt (2)`.
_Phụ thuộc vào câu trả lời:_ §2.2 (migration `PENDING_REVIEW`), bốn tab §5.2, endpoint 10, và một endpoint admin mới để từ chối kèm lý do (thuộc lane nào thì cần quyết — `products` là lane này).

**Q8 — Gian hàng bị tạm khoá thì sản phẩm đang bán xử lý thế nào?**
_Khuyến nghị:_ **không đổi `products.status`**. Khoá ở cấp gian hàng (`vendors.operational_status` → `OFFLINE` hoặc `is_active = false`), và storefront tự rụng vì `catalog_product_is_public` đòi `v.is_active AND v.operational_status = 'READY_FOR_SALE'`. Gian hàng vẫn đọc và vẫn sửa được tồn kho của mình trong thời gian khoá; `Gửi duyệt` và mọi hành động xuất bản bị chặn. Hết 7 ngày, cán bộ thẩm định gỡ khoá là hàng trở lại, không phải xuất bản lại từng sản phẩm.
_Chứng cứ:_ `apps/api/drizzle/0006_storefront_access.sql:45-46`; Functional Spec Chức năng 8.3 — "Tạm khóa gian hàng vi phạm (Ẩn toàn bộ sản phẩm trên sàn) trong vòng 07 ngày… gian hàng chỉ được mở bán lại khi cán bộ thẩm định xác nhận gỡ khóa"; `VENDOR_OPERATIONAL_STATUSES = ['ONBOARDING','READY_FOR_SALE','OFFLINE']` (`enums.ts:20`) — **không có** `SUSPENDED`, nên nếu nghiệp vụ muốn phân biệt "offline do tự tắt" với "offline do bị phạt" thì cần một giá trị mới, và đó là một migration của lane `contract`.
_Phụ thuộc:_ dải cảnh báo §3 và §5.1, và việc có hay không thêm `SUSPENDED`.

**Q9 — Gian hàng có được sửa một sản phẩm đang `PUBLISHED`, hay phải gỡ bán trước?**
_Khuyến nghị:_ chia trường làm hai nhóm. Sửa trực tiếp khi đang `PUBLISHED`: `summary`, `description`, ảnh, `stockQuantity`, `isActive` của biến thể, `priceMinor`. Phải gỡ bán và duyệt lại: `name`, `slug`, `categoryId`, `originProvinceId`, quy cách đóng gói, khối lượng, kích thước, và liên kết chứng nhận OCOP.
_Chứng cứ:_ Figma `497:41555` nói hai lần rằng quy cách bị đóng — "Quy cách này được cố định sau khi sản phẩm có đơn hàng đầu tiên" và "Không thể thay đổi sau khi sản phẩm được duyệt"; RACI để Platform Admin ở vai "Kiểm duyệt nội dung", nên đổi tên và danh mục của một sản phẩm đã duyệt mà không duyệt lại là vòng qua chính vai đó; `ck_products_published_at` (`schema/products.ts:71-74`) không cản việc sửa, tức DB không trả lời câu này — nghiệp vụ phải trả lời.
_Phụ thuộc:_ `UpdateVendorProductDto` tách làm hai, endpoint 4 và 11, và nhãn nút trong panel §5.4.

**Q10 — Gian hàng có được lưu kho (archive) sản phẩm của mình?**
_Khuyến nghị:_ được, với `DRAFT` và `PENDING_REVIEW`. **Không** được với `PUBLISHED` — phải `Tạm ẩn` trước. Và chặn hẳn khi sản phẩm còn xuất hiện trên một đơn con chưa kết thúc.
_Chứng cứ:_ `archiveProduct` đặt `status = 'ARCHIVED'` **và** `deleted_at = now()` (`products.repository.ts:248-257`), tức đây là xoá mềm không có đường về trong code hiện tại; `ck_products_deleted_status` buộc `deleted_at IS NULL OR status = 'ARCHIVED'`; khoá ngoại `products.vendor_id` dùng `onDelete: 'restrict'`; Functional Spec mục 4A liệt kê những thứ ngoài MVP và **không** nhắc tới archive của gian hàng, nên không có câu trả lời sẵn trong docs. Nhánh "còn đơn chưa kết thúc" là suy ra từ `01_Order_State_Machine.md` chứ không phải từ một dòng nói về sản phẩm.
_Phụ thuộc:_ hành động `Lưu kho` trong panel §5.4, và có cần một endpoint vendor `DELETE /vendor/products/:id` hay không (chưa khai trong §6, cố ý).

**Q11 — Ai tạo bản ghi chứng nhận OCOP cho một sản phẩm?**
_Khuyến nghị:_ gian hàng **khai và nộp** (bản ghi sinh ra ở `status = 'PENDING'`, `isCurrent = false`), sàn **xác thực** (`POST admin/product-certifications/:id/verification`). Chỉ sàn được đặt `isCurrent = true`.
_Chứng cứ:_ `CreateProductCertificationSchema` buộc `isCurrent: z.literal(false).default(false)` và repository ghi cứng `status: 'PENDING'` (`create-product-certification.dto.ts:14`, `products.repository.ts:410-411`) — hợp đồng đã được viết cho một người khai không có quyền tự duyệt; `apps/api/drizzle/0006_storefront_access.sql:52-54` chỉ công nhận chứng nhận `VERIFIED`; RACI dòng `Cảnh báo Hạn Chứng nhận (1.4)` — HTX "Nộp hồ sơ gia hạn", Compliance "Thẩm định gia hạn"; Figma `497:42506` dựng đúng luồng ba bước `Tải hồ sơ → Kiểm tra → Gửi xét duyệt` với nút `Nộp hồ sơ gia hạn`.
_Phụ thuộc:_ endpoint 13, và việc nộp file quyết định phụ thuộc §2.4 (upload media chưa có bề mặt vendor).

**Q12 — Nhánh `vendor` của `WITH CHECK` cho `products` chặn gian hàng tự đổi `status` bằng cách nào?**
_Khuyến nghị:_ nhánh `WITH CHECK` chỉ kiểm `vendor_id`, và việc chặn `status`/`published_at` làm bằng một trigger `BEFORE UPDATE` từ chối thay đổi hai cột đó khi `app.access_mode = 'vendor'` (trừ đúng một chuyển `DRAFT → PENDING_REVIEW`). Lý do không làm bằng policy: một `WITH CHECK` chỉ thấy dòng **sau** khi sửa, nên nó không phân biệt được "status vẫn như cũ" với "status vừa bị đổi".
_Chứng cứ:_ khuôn `0017_vendor_scoped_rls.sql` và nhận xét trong chính file đó rằng hai policy PERMISSIVE bị OR với nhau; `products_access_policy` hiện `FOR ALL` nên không tách được quyền theo cột.
_Phụ thuộc:_ nội dung migration bước 1 của §13, và nó thuộc lane `contract`.

**Q13 — Sáu cột quy cách và kích thước có vào MVP không, và trên bảng nào?**
_Khuyến nghị:_ có, trên `product_variants` (vì quy cách gắn với từng quy cách đóng gói, không gắn với sản phẩm), tên cột như §2.3. Không vào MVP thì US-2.1 không nghiệm thu được và cước bưu chính không tính được.
_Chứng cứ:_ US-2.1 tiêu chí nghiệm thu; Functional Spec 2.1 gạch đầu dòng 2; IA Cụm 2 màn hình 3; Figma `497:41555` có đủ sáu ô.
_Phụ thuộc:_ bước 3 của form §5.5, và `CreateProductVariantDto`.

**Q14 — Lưu một lô tồn kho: n request hay một endpoint batch?**
_Khuyến nghị:_ n request song song cho MVP, mỗi biến thể một `PATCH` (endpoint 7). Lý do: lỗi một dòng không kéo cả lô, và không phải thiết kế một hình dạng lỗi theo từng phần tử. Nếu người chốt thấy 48 dòng sửa một lượt là tình huống thật thì cần một endpoint batch, và khi đó phải chốt luôn hành vi khi một phần tử lỗi.
_Chứng cứ:_ Figma `497:41783` có nút `Lưu 2 thay đổi`, tức người vẽ nghĩ theo lô, nhưng con số điển hình là 2 chứ không phải 48. Không có dòng nào trong `docs/` nói về batch.
_Phụ thuộc:_ §5.3 và endpoint 7.

**Q15 — Ai sửa `apps/web/src/lib/i18n/index.ts` để khai namespace `vendorCatalog`?**
_Khuyến nghị:_ giao cho lane này quyền ghi **đúng bốn dòng** (hai `import`, hai dòng trong `resources`), ghi lại trong `LANES.md` theo tiền lệ §4e. Phương án khác — để `ui-foundation` khai sẵn ba namespace của đợt ba — cũng được, nhưng nó nghĩa là `ui-foundation` phải mở lại một lane đã đóng.
_Chứng cứ:_ orchestration §2 không gán `apps/web/src/lib/i18n/index.ts` cho lane nào; §6 chỉ nói về `locales/**` theo namespace; `LANES.md` §4e là tiền lệ cho việc một lane chạm file lane khác vì lý do compile.
_Phụ thuộc:_ §10 và DoD mục 5.

**Q16 — Test frontend của lane này đặt ở đâu?**
_Khuyến nghị:_ giao cho lane này quyền ghi các file khớp `apps/web/test/vendor-catalog*.test.tsx` và `apps/api/src/modules/products/__tests__/**`. Lý do: `plan/01-plan.md` §12 mục 11 và rule 12 §I đòi mỗi lane tự viết test, nhưng orchestration §2 giao **toàn bộ** `apps/web/test/**` cho lane `qa`. Hai câu này xung đột, và nếu không chốt thì pha B hoặc không có test, hoặc chạm file của `qa`.
_Chứng cứ:_ orchestration §2 dòng `qa`; `plan/01-plan.md` §12 mục 11; `LANES.md` §4i ghi rằng `apps/api/test/**` vốn còn bảy lỗi type và đang bị `eslint.config.mjs` `ignores` — một lý do nữa để test của lane này nằm trong `src/modules/products/__tests__/`, nơi lint và typecheck thật sự chạy.
_Phụ thuộc:_ §13 bước 4 và bước 11, DoD mục 7.

---

## 15. Lệch so với điểm khởi đầu của `docs/ai/00-orchestration.md`

Ghi lại để phiên sau không kết luận lại. Orchestration §10 nói rõ bảng điểm khởi đầu "không phải kết luận" và pha A phải xác minh từng dòng; đây là kết quả xác minh.

| Điểm khởi đầu                                                      | Thực tế đo được                                                                                                                                |
| :----------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin-products.controller.ts` có **13** endpoint                  | **15** — `:61,71,82,97,110,121,136,149,160,173,188,201,212,223,235`                                                                            |
| `ability.ts:81` cấp `can('manage', 'Product', { vendorId })`       | dòng **79**                                                                                                                                    |
| `apps/api/src/core/database/transaction-manager.ts`                | tên file là `transaction.manager.ts`; helper cho chế độ vendor là `runInVendorContext`, và nó **không có call site nào** trong `apps/api/src`  |
| `app.access_mode` nhận `admin` \| `vendor` \| `public`             | năm giá trị: `admin`, `vendor`, `customer`, `visitor`, `public` (`core/database/request-context.ts:30-35`)                                     |
| `runAsAdmin(userId, ...)`                                          | chữ ký là `runAsAdmin(reason, fn)`; `reason` đi vào log cảnh báo cross-vendor, `ProductsService` đang truyền `user.id` vào chỗ của `reason`    |
| RLS của `products`/`product_variants` cách ly theo `app.vendor_id` | **không**. Bốn policy chỉ có nhánh `admin` (`0004`) và nhánh `public` (`0006`, chỉ `USING`). Chế độ `vendor` trả 0 dòng và không ghi được      |
| Figma không có màn hình cho lane này                               | **có** — section `Vendor` (`61:4211`), bốn frame trực tiếp liệt kê ở §11. Bảng node của `docs/ai/03-figma-ui-workflow.md` thiếu cả section này |
| `QueryAdminProductsDto` có allow-list cột sắp xếp                  | không có `sortBy`/`sortOrder`; repository hard-code `orderBy(desc(products.createdAt))`                                                        |

Ba việc docs cần sửa, **không** thuộc quyền ghi của pha A của lane này (`docs/ai/` là của agent điều phối): bảng node Figma trong `docs/ai/03-figma-ui-workflow.md` bổ sung section `Vendor`; con số 13 và dòng `ability.ts:81` trong `docs/ai/00-orchestration.md` §10; và `docs/ai/LANES.md` §3 nhận Q7–Q16.
