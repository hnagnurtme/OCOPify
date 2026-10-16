# OCOPify — Lane `admin-vendors`: quản gian hàng trên bề mặt quản trị sàn

> **Phạm vi:** route `/admin/vendors`. Frontend thuần. Lane `admin-vendors` theo `docs/ai/00-orchestration.md` §2.
>
> **Sở hữu file:** `apps/web/src/features/admin-vendors/**`, `apps/web/src/lib/i18n/locales/{vi,en}/adminVendors.json`.
>
> **Lane này không sửa backend.** Năm endpoint đã tồn tại và đã có mặt trong `openapi.json`. Mọi thứ lane cần ở tầng API đều đã chạy — xem §6.1. Không có migration, không có DTO mới, không có `just contract`.
>
> **Nguồn hợp đồng:** `apps/api/src/modules/vendors/admin-vendors.controller.ts`, `dto/query-vendors.dto.ts`, `dto/update-vendor-operation.dto.ts`, `dto/update-vendor-profile.dto.ts`, `dto/update-vendor-featured.dto.ts`, `vendors.response.ts`, `vendor.mapper.ts`, `packages/api-contract/openapi.json`.
>
> **Nguồn nghiệp vụ:** `docs/business-docs/OCOPify_Functional_Specification.md` Chức năng 1.2, 1.3, 8.3 và bảng RACI; `handover_docs/03_Product_Backlog.md` US-8.1; `handover_docs/06_Information_Architecture_Screens.md` CỤM 3 màn 7. Ràng buộc liên lane đã chốt: [DR-0012](../docs/ai/decisions/0012-quyen-tren-san-pham-cua-gian-hang.md) Q8.
>
> **Quy ước:** `docs/rules/04-frontend-react.md`, `07-security.md`, `11-ui-design-system.md`, `12-ai-agent-protocol.md`. Nơi nào tài liệu này mâu thuẫn với chúng thì chúng thắng.
>
> **Pha:** đây là đầu ra pha A (`docs/ai/00-orchestration.md` §10). Pha B không bắt đầu trước khi người đọc chốt §14.

---

## 1. Năm nguyên tắc

1. **Màn này là chỗ ngồi của chế tài, nhưng v1 chưa chế tài được.** IA CỤM 3 có bảy màn quản trị sàn và **không màn nào** là "quản lý gian hàng". Màn gần nhất là màn 7, `Chế tài Người bán`, và nó đòi tỷ lệ hủy đơn của từng HTX — một con số chỉ tính được khi có module `orders`, mà `apps/api/src/modules/` không có. Nên `/admin/vendors` ở v1 là **bề mặt vận hành** cho ba công tắc đã có thật trong backend, không phải màn 7. Chi tiết: §2.1 và câu hỏi Q-V1.

2. **Ba công tắc, không phải một.** `operationalStatus`, `isActive` và `isFeatured` là ba cột độc lập trên `vendors`, và backend gác chúng bằng ba endpoint khác nhau. Giao diện không được gộp chúng thành một nút "Khoá gian hàng", vì gộp nghĩa là tự chốt một câu hỏi nghiệp vụ còn mở (Q-V3) ngay trong tầng hình thức.

3. **Hợp đồng đã đủ, nên lane không được xin gì ở backend.** Năm endpoint, năm schema, đủ trong `openapi.json`. Mọi lần lane này muốn "thêm một field cho dễ" là một dấu hiệu màn hình đang vẽ sai, không phải dấu hiệu hợp đồng thiếu. Ngoại lệ duy nhất đã đo được là thiếu một **phương thức HTTP** ở tầng client web, không phải thiếu endpoint — §2.2.

4. **`features/vendors/**` là storefront, không phải nền của màn này.** Nó đọc `GET /vendors`, `GET /vendors/:slug` ở `accessMode: 'public'`, và mọi truy vấn của nó đều lọc `is_active = true AND operational_status = 'READY_FOR_SALE'` (`vendors.repository.ts:85-90`). Tức là chính những gian hàng mà màn quản trị cần nhìn thấy nhất — gian hàng đang `OFFLINE`, gian hàng chưa `isActive` — đều **không tồn tại** trong dữ liệu mà `features/vendors` đọc. Dùng lại component của nó là dựng một màn quản trị chỉ thấy được gian hàng không cần quản.

5. **Không sinh hệ thứ hai.** 61 primitive trong `shared/ui`, `lint-ui` đang ở 0 và đã nằm trong `just verify`. Màn này không cần primitive mới — §4.

---

## 2. Nợ kỹ thuật và phụ thuộc — làm trước, không làm song song

Bốn món. Món 2.2 là blocker thật, đo được, và không nằm trong cột `Sở hữu` của lane.

### 2.1. Màn này không nằm trong bảy màn của IA (không phải nợ, là một lỗ mandate)

`docs/business-docs/handover_docs/06_Information_Architecture_Screens.md` CỤM 3 liệt kê bảy màn:

| #   | Màn trong IA                                     | Lane / route hiện nay                                                 |
| :-- | :----------------------------------------------- | :-------------------------------------------------------------------- |
| 1   | Tổng quan Sàn (`OCOPify Admin Central`)          | chưa có lane                                                          |
| 2   | Thẩm định Hồ sơ HTX (`Duyệt Hồ sơ Người bán`)    | **đã có** — `/admin/vendor-applications`, lane `admin`                |
| 3   | Kiểm duyệt Sản phẩm (`Kiểm duyệt Sản phẩm`)      | backend đã có (`admin-products.controller.ts`); frontend chưa có lane |
| 4   | Quản lý Tranh chấp (`Phân xử Khiếu nại`)         | chưa có module                                                        |
| 5   | Quản lý Đối soát (`Kế toán & Đối soát`)          | chưa có module                                                        |
| 6   | Báo cáo Thuế TMĐT (`Báo cáo Thuế Nhà Nước`)      | chưa có module                                                        |
| 7   | Quản lý Vận hành & Kỷ luật (`Chế tài Người bán`) | **không có lane**; `/admin/vendors` là họ hàng gần nhất               |

`/admin/vendors` **không phải** một trong bảy. Nó không có user story trong `03_Product_Backlog.md`: US-8.1 là story duy nhất nói về gian hàng trên bề mặt sàn, và nó đòi đo tỷ lệ hủy đơn con rồi tạm khoá 7 ngày — không đòi một danh sách gian hàng. `04_API_Integration_Matrix.md` không nhắc tới gian hàng ở bất kỳ dòng nào (ma trận đó chỉ nói về bưu chính, thanh toán, Zalo/SMS).

Nguồn duy nhất đòi route này là `apps/web/src/app/navigation/nav.ts:112-119` cộng năm endpoint đã viết trong `admin-vendors.controller.ts`. Theo rule 12 §A2, code lệch docs là bug hoặc là một quyết định chưa ai ghi — ở đây là cái thứ hai: ai đó đã viết năm endpoint quản trị gian hàng mà không có dòng docs nào yêu cầu. Lane này **không** tự lấp lỗ đó; nó ghi Q-V1 và đề xuất phạm vi v1.

Lưu ý một trùng lặp dễ bỏ qua: màn 2 của IA (đã dựng, lane `admin`) khi `accept` một hồ sơ thì **tạo** gian hàng và kích hoạt nó (Spec 1.2: "Khi phê duyệt: Gian hàng được tự động kích hoạt"). Nên đường sinh ra một gian hàng đã có chủ. `/admin/vendors` là đường **sau** đó: sửa, bật/tắt, nêu bật. Không bao giờ là đường tạo.

### 2.2. `apiClient` không có `patch` (BLOCKER của cả ba hành động)

Đo được, không suy luận. `apps/web/src/lib/http/client.ts:218-262` export đúng năm phương thức: `get`, `getEnvelope`, `post`, `put`, `delete`. Không có `patch`. Và `grep -rn "apiClient.patch\|method: 'PATCH'" apps/web/src` trả về **đúng một dòng**, là `client.ts:20` — `UNSAFE_METHODS` có `'PATCH'` trong tập để tính CSRF. Tức là hạ tầng CSRF đã sẵn cho PATCH, chỉ thiếu cái vỏ.

Cả **ba** hành động của lane này đều là `PATCH`:
`PATCH /admin/vendors/:id/profile`, `PATCH /admin/vendors/:id/operation`, `PATCH /admin/vendors/:id/featured`.

Tầng type đã sẵn: `apps/web/src/lib/http/types.ts:20-28` đã kể `'patch'` trong `PrimaryMethod`, và `ApiRequestBody<P, 'patch'>` với `ApiResponseData<P, 'patch'>` dùng được ngay. Nên việc còn lại là 11 dòng, chép nguyên hình của `put` (`client.ts:246-256`).

`apps/web/src/lib/http/**` **không** thuộc cột `Sở hữu` của lane nào trong `docs/ai/00-orchestration.md` §2, và cũng không có trong bảng file hội tụ của rule 12 §E2.

**Khuyến nghị:** lane `ui-foundation` (đang rảnh — `docs/ai/LANES.md` §2) thêm `patch` vào `apiClient`, đúng hình của `put`, không đổi gì khác trong file:

```ts
  patch: <P extends keyof paths>(
    endpoint: P,
    body?: ApiRequestBody<P, 'patch'>,
    options?: RequestOptions,
  ): Promise<ApiResponseData<P, 'patch'>> =>
    rawRequest<ApiResponseData<P, 'patch'>>(endpoint, {
      ...options,
      method: 'PATCH',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),
```

**Phương án lùi, nếu không lane nào nhận trong kịp đợt:** lane gọi `rawRequest` trực tiếp từ `features/admin-vendors/api/use-vendor-admin-actions.ts`. `rawRequest` đã export (`client.ts:171`), và viết kiểu bằng tay `rawRequest<ApiResponseData<typeof ENDPOINTS.OPERATION, 'patch'>>(...)` vẫn giữ được DoD mục 4 (type lấy từ `@repo/api-contract`). Cái mất là: body không còn được `ApiRequestBody` kiểm, nên gửi sai field chỉ lộ ra ở 400 lúc chạy — đúng loại lỗi mà `.strict()` của ba schema PATCH sẽ bắt (§6.3). Dùng phương án lùi thì **bắt buộc** viết một Decision Record nói rõ nó là nợ, và ghi một dòng vào `docs/ai/LANES.md` §4.

Phương án **không** được dùng: tự thêm `patch` vào `client.ts` từ lane này. Ba lane đợt ba đều có thể cần nó; ba agent sửa một file 268 dòng là conflict ba chiều trên đúng vùng 11 dòng.

### 2.3. Đăng ký namespace i18n nằm ngoài cột `Sở hữu`

`apps/web/src/lib/i18n/index.ts` khai cứng từng namespace: hai dòng `import` và hai dòng trong registry `vi`/`en` (xem `compliance` ở `:6`, `:14`, `:27`, `:37`). File `adminVendors.json` tự nó không được i18next nhìn thấy nếu không sửa file đó. Hiện có 8 namespace; `adminVendors` là namespace thứ 9.

Tiền lệ đã chốt: [DR-0012](../docs/ai/decisions/0012-quyen-tren-san-pham-cua-gian-hang.md) Q15 cho lane `vendor-catalog` ghi **đúng bốn dòng** vào file này và ghi lại ở `LANES.md` §4e.

**Khuyến nghị:** áp cùng cách cho lane này — đúng bốn dòng, không chạm dòng nào khác, và vì `docs/ai/00-orchestration.md` §5 đặt `admin-vendors` merge **sau** `vendor-catalog` và `admin-users`, lane này rebase rồi thêm dòng của mình vào một file đã có hai namespace mới. Chèn theo thứ tự chữ cái đang dùng trong file (`adminUsers`, `adminVendors`, `auth`, `common`, …) để diff là một dòng chèn, không phải một khối sắp lại.

### 2.4. Không có endpoint thống kê, nên ba thẻ số phải trả giá bằng ba request

`GET /admin/vendors` trả `meta: { page, limit, total, totalPages }` (`vendors.service.ts:112-119`). Không có endpoint nào kiểu `GET /admin/vendors/stats`; `compliance-review` có `use-queue-stats.ts` vì bên hồ sơ **có** endpoint thống kê, bên gian hàng thì không.

Nên nếu màn muốn ba con số "đang bán / đang onboarding / đang tắt", cách duy nhất không sửa backend là ba truy vấn `limit=1` với ba giá trị `operationalStatus` khác nhau và chỉ đọc `meta.total`. Giá: ba round-trip, mỗi cái một `count(*)` trên `vendors` cộng một dòng select. Chấp nhận được ở quy mô hiện tại; **không** chấp nhận được nếu sau này thêm thẻ thứ tư, thứ năm.

**Khuyến nghị:** làm ba thẻ bằng ba truy vấn `limit=1`, đặt trong một hook duy nhất `use-vendor-counts.ts` để chỗ cần đổi về sau là một file; comment ngay tại đó rằng đây là ba truy vấn thay cho một endpoint, kèm đường dẫn tới mục này. Không gọi nó là `stats` — tên đó hứa một endpoint không tồn tại.

---

## 3. Route

Không thêm route mới. `apps/web/src/app/router.tsx:132` **đã** đăng ký `/admin/vendors` trỏ vào `UnderConstruction`, bên trong `RouteGuard` bọc `AppLayout`. Pha B đổi đúng một thứ: `element={<UnderConstruction />}` thành `element={<AdminVendorsPage />}`, cộng một dòng `lazy()` ở đầu file. Đó là toàn bộ phần chạm vào file hội tụ, và [DR-0007](../docs/ai/decisions/0007-bon-entry-sidebar-chua-co-route.md) đã cho phép trước.

| Route            | Màn hình                             | Điều kiện                                                |
| :--------------- | :----------------------------------- | :------------------------------------------------------- |
| `/admin/vendors` | Danh sách gian hàng + panel chi tiết | `guardFor('/admin/vendors')` → `can('manage', 'Vendor')` |

**Không tạo `/admin/vendors/:id`.** Chi tiết mở trong `SidePanel` qua query param `?vendor=<uuid>`. Lý do thật không phải thẩm mỹ: cán bộ dùng màn này để đối chiếu nhiều gian hàng liên tiếp, và mỗi lần mở một trang mới là mất bộ lọc, mất trang, mất vị trí cuộn. `?vendor=` giữ được cả ba và vẫn chia sẻ được bằng một đường link.

**Guard `manage Vendor` là đúng, đã kiểm, không được đổi sang `read`.** `nav.ts:116` khai `can: { action: 'manage', subject: 'Vendor' }`. Trong `defineAbilityFor` (`packages/shared-types/src/auth/ability.ts`), các rule về `Vendor` là:

- `:65` `can('read', 'Vendor', { isActive: true })` — **mọi** người đã đăng nhập;
- `:81` `can('read', 'Vendor', { id: vendorId })` — mọi thành viên gian hàng ACTIVE;
- `:85` `can('update', 'Vendor', { id: vendorId })` — chỉ `OWNER`/`ADMIN` của gian hàng;
- `:57` `can('manage', 'all')` — chỉ `PLATFORM_ADMIN`.

CASL bỏ qua điều kiện khi câu hỏi chỉ có tên kiểu mà không có instance — cạm bẫy mà `docs/rules/07-security.md` §B2 gọi là nghiêm trọng nhất. Nghĩa là `ability.can('read','Vendor')` trả `true` cho **mọi tài khoản đã đăng nhập**, kể cả khách. Đổi nav entry sang `read` là mở sidebar quản trị cho toàn bộ người dùng. Còn `update` thì mở cho mọi chủ nhiệm HTX. Chỉ `manage` là đi qua đúng nhánh `manage all`, và nó khớp chính xác với guard của backend: `@CheckPolicies((ability) => ability.can('manage', 'all'))` ở `admin-vendors.controller.ts:36`.

Đây là một chỗ hiếm trong repo mà guard frontend và guard backend trả lời **cùng** một câu hỏi. Không ai được "đơn giản hoá" nó.

Và `RouteGuard` chỉ là UX (rule 07 §B4). Chốt chặn thật là `PoliciesGuard` ở §6.1 và RLS ở §8.2.

---

## 4. Primitive cần

**Không cần primitive mới.** Toàn bộ màn dựng được bằng thứ đã có trong `apps/web/src/shared/ui/index.ts`:

| Việc trên màn hình                  | Primitive                                                                                                       |
| :---------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| Bảng, đủ sáu trạng thái             | `DataTable`, `SkeletonTable`, `EmptyState`, `ErrorState` (`shared/ui/table/index.ts`)                           |
| Ô trong bảng                        | `IdentityCell`, `TextCell`, `CodeCell`, `NumberCell`, `BooleanCell`, `DateTimeCell`, `ActionsCell`, `EmptyCell` |
| Thanh công cụ, chip lọc, phân trang | `TableToolbar`, `FilterChips`, `Pagination`, `ColumnVisibilityMenu`, `useColumnVisibility`                      |
| Tiêu đề trang                       | `PageHeader`                                                                                                    |
| Ba thẻ số ở đầu trang               | `Card` + `Stack` (không có primitive `StatCard`, và ba thẻ không đủ lý do để tạo một cái)                       |
| Lọc theo trạng thái / cờ            | `Select`                                                                                                        |
| Nhãn trạng thái vận hành            | `StatusChip`; `Badge` cho cờ `isFeatured`                                                                       |
| Panel chi tiết                      | `SidePanel`, và `DataList` cho các khối `<dl>` thuộc tính                                                       |
| Form trong panel                    | `Input`, `Textarea`, `Select`, `NumberField`, `CheckboxField`, `Label`, `FieldError`, `StickyFormBar`           |
| Hành động có xác nhận               | `ConfirmDialog`; `Dialog` khi cần một form trong hộp thoại                                                      |
| Cảnh báo hệ quả của hành động       | `Alert` (`tone="danger"` cho `OFFLINE`, `tone="warning"` cho điều kiện chưa đủ)                                 |
| Danh sách điều kiện chưa đủ         | `MissingList` + `MissingEntry`                                                                                  |
| Ẩn / vô hiệu nút theo quyền         | `CanAction`                                                                                                     |
| Thông báo sau hành động             | `useToast`                                                                                                      |
| Ảnh logo / bìa chỉ-đọc              | `ImageField`? **Không** — xem ghi chú dưới                                                                      |

Ba thứ **không** dựng:

1. **Không dựng primitive `StatCard`.** Ba thẻ số là `Card` + hai dòng chữ. `docs/rules/11-ui-design-system.md` §D3 nói chuỗi class dài là tín hiệu thiếu primitive, nhưng ba thẻ giống nhau trong **một** màn chưa phải tín hiệu đó; nó thành tín hiệu khi màn thứ hai cần. Lane `vendor-catalog` cũng có ba thẻ (plan §5.1) — nếu cả hai lane cùng merge thì đó là lúc nâng, bằng một DR của `ui-foundation`, không phải bây giờ.
2. **Không dùng `ImageField` cho logo/bìa.** `ImageField` là ô nhập có upload; màn này ở v1 **chỉ đọc** logo và bìa (§5.5 và Q-V6). Một ô nhập vô hiệu trông như một ô nhập bị lỗi. Dùng `<img>` trong một `Card` nhỏ, `altText` lấy từ `logo.altText` mà mapper đã dựng (`vendor.mapper.ts:193`).
3. **Không đặt nhãn trạng thái vào `entities/`.** `entities/vendor/**` không thuộc cột `Sở hữu` của lane, nên `VendorOperationalStatusChip` nằm ở `features/admin-vendors/components/`. Nếu sau này `vendor-catalog` cũng cần, lúc đó mới nâng bằng một DR.

Một thứ **phải** thêm vào `features/`, không được thêm vào `shared/ui`: bảng tra "điều kiện để `READY_FOR_SALE`" (§5.3). Nó mã hoá tám điều kiện nghiệp vụ của `vendors.service.ts:188-200`; rule 04 §A4 và rule 12 §D1 điều kiện 3 cấm nghiệp vụ rò vào primitive.

---

## 5. Màn hình

Một trang, một panel, ba hộp thoại. Tất cả nằm dưới `/admin/vendors`.

### 5.1. Đầu trang — tiêu đề và ba thẻ số

`PageHeader` với `title` từ `adminVendors.title` ("Gian hàng"), `description` một dòng nói đây là nơi bật/tắt gian hàng và chọn gian hàng tiêu biểu. **Không** có nút hành động chính ở header: màn này không tạo gian hàng (gian hàng sinh ra từ `accept` một hồ sơ — §2.1), nên một nút "Thêm gian hàng" là một lời hứa sai.

Ba thẻ, dữ liệu từ `use-vendor-counts.ts` (§2.4), mỗi thẻ bấm được và bấm vào thì đặt `status` trên URL:

| Thẻ             | Truy vấn                                   | Đọc          |
| :-------------- | :----------------------------------------- | :----------- |
| Đang bán        | `operationalStatus=READY_FOR_SALE&limit=1` | `meta.total` |
| Đang hoàn thiện | `operationalStatus=ONBOARDING&limit=1`     | `meta.total` |
| Đang tắt        | `operationalStatus=OFFLINE&limit=1`        | `meta.total` |

Thẻ "Đang tắt" khi `> 0` thì mang `tone` cảnh báo: một gian hàng `OFFLINE` là một gian hàng đã rụng khỏi storefront cùng toàn bộ sản phẩm của nó (DR-0012 Q8), và không ai được để con số đó trôi mà không biết.

Trong lúc ba truy vấn còn `isPending`: `Skeleton` đúng kích thước thẻ, không phải `0`. In `0` khi chưa biết là nói sai.

### 5.2. Bảng gian hàng — màn hình chính

`DataTable` với `caption` từ locale. Cột, kèm **field nguồn chính xác** trong `AdminVendorDetail` (`vendors.response.ts:36-59`):

| #   | `id` cột            | Nhãn (vi)      | `kind`     | Field nguồn                                                      | `width` | `priority` | `sortable` |
| :-- | :------------------ | :------------- | :--------- | :--------------------------------------------------------------- | :------ | :--------- | :--------- |
| 1   | `vendor`            | Gian hàng      | `identity` | `displayName ?? name` (chính), `slug` (phụ), `logo.url` (avatar) | `lg`    | 1          | **không**  |
| 2   | `operationalStatus` | Trạng thái     | `status`   | `operationalStatus`                                              | `sm`    | 1          | **không**  |
| 3   | `isActive`          | Đang hoạt động | `boolean`  | `isActive`                                                       | `xs`    | 1          | **không**  |
| 4   | `isFeatured`        | Tiêu biểu      | `boolean`  | `isFeatured`                                                     | `xs`    | 2          | **không**  |
| 5   | `featuredSortOrder` | Thứ tự nổi bật | `number`   | `featuredSortOrder`                                              | `xs`    | 3          | **không**  |
| 6   | `location`          | Địa phương     | `text`     | `location.provinceName`, lùi về `addressProvince`                | `md`    | 2          | **không**  |
| 7   | `taxId`             | Mã số thuế     | `code`     | `taxId`                                                          | `sm`    | 3          | **không**  |
| 8   | `hotline`           | Hotline        | `text`     | `hotline`                                                        | `sm`    | 3          | **không**  |
| 9   | `createdAt`         | Ngày tạo       | `datetime` | `createdAt`                                                      | `sm`    | 2          | **không**  |
| 10  | `actions`           | —              | `actions`  | —                                                                | `sm`    | 1          | **không**  |

**Không cột nào `sortable`. Không một cột nào.** `QueryAdminVendorsSchema` (`dto/query-vendors.dto.ts:19-34`) có đúng sáu khoá: `page`, `limit`, `operationalStatus`, `isFeatured`, `isActive`, `search`. Không có `sortBy`, không có `sortOrder`, và schema đóng bằng `.strict()`. Gửi `sortBy` lên là **400**, không phải một danh sách chưa sắp. Thứ tự do server cố định: `ORDER BY created_at DESC, id ASC` (`vendors.repository.ts:208`). Rule 11 §D8 nói cột `sortable` phải mang `id` là field API allow-list; ở đây allow-list rỗng, nên `sortable` ở đâu cũng là 400 lúc chạy. Pha B **không** truyền `sort` và **không** truyền `onSortChange` cho `DataTable` — truyền `onSortChange` là vẽ ra một affordance không có đường chạy.

Hai cột cần nói rõ hơn:

- **Cột 1 `identity`.** `IdentityCell` dựng một `<Link>` thật (rule 11 §D8: không `onRowClick`). `to` là đường hiện tại cộng `vendor=<id>`, giữ nguyên mọi param khác — tức build từ `useSearchParams` chứ không viết `?vendor=…` cứng, nếu không bấm vào dòng sẽ xoá bộ lọc. Dòng phụ in `slug`, vì `slug` là thứ nối màn này với storefront và là khoá mà mọi endpoint công khai dùng.
- **Cột 6 `location`.** Hai nguồn, và chúng **có thể lệch nhau**. `location` do `buildLocation` dựng từ join `provinces` → `regions` theo `vendors.province_id` (`vendor.mapper.ts:62-73`), và nó trả `null` nếu thiếu một trong hai. `addressProvince` là **text tự do** chép từ hồ sơ đăng ký (`vendors.ts` cột `address_province`). Hiển thị: `location.provinceName` nếu có, lùi về `addressProvince`, lùi về `EMPTY_CELL`. Và khi cả hai đều có mà khác nhau, panel chi tiết phải nói ra điều đó — xem §5.4.

`isRowDimmed`: `row.isActive === false || row.operationalStatus === 'OFFLINE'`. Một gian hàng không bán được thì phải đọc ra là không bán được từ xa một mét.

**Toolbar** (`TableToolbar`), bốn control, tất cả đổ vào URL:

| Control                      | Param URL  | Gửi lên API                          | Ghi chú                                                                |
| :--------------------------- | :--------- | :----------------------------------- | :--------------------------------------------------------------------- |
| Ô tìm kiếm                   | `q`        | `search`                             | `maxLength={100}` — schema chặn ở 100, để UI chặn trước thay vì ăn 400 |
| `Select` trạng thái vận hành | `status`   | `operationalStatus`                  | 4 lựa chọn: Tất cả + 3 giá trị của `VENDOR_OPERATIONAL_STATUSES`       |
| `Select` đang hoạt động      | `active`   | `isActive` dạng `'true'`/`'false'`   | 3 lựa chọn: Tất cả / Có / Không                                        |
| `Select` tiêu biểu           | `featured` | `isFeatured` dạng `'true'`/`'false'` | 3 lựa chọn                                                             |

`FilterChips` một chip cho mỗi filter đang bật, nhãn dạng `"Trạng thái: Đang bán"`, `onRemove` xoá đúng param đó. Đổi bất kỳ filter nào thì xoá `page` — chép đúng `setParam` của `applications-list-page.tsx:70-78`, vì trang 4 của danh sách không lọc hiếm khi là trang 4 của danh sách đã lọc, và một bảng rỗng đọc ra là "không có gì" chứ không phải "bạn đang ở trang quá xa".

`ColumnVisibilityMenu` + `useColumnVisibility({ tableId: 'admin-vendors' })`. Cột 1 và cột 10 `hideable: false`.

`Pagination` trong `footer` của `DataTable`, đọc `meta.page` / `meta.totalPages` / `meta.total`. `PAGE_SIZE = 20` — trùng `default` của `limit` trong DTO, nên một người sửa URL bỏ `limit` vẫn thấy cùng số dòng.

**Sáu trạng thái** (rule 11 §D8, không được gộp `empty` với `no-results`):

| Trạng thái   | Điều kiện                                      | Nội dung                                                                                                                                                               |
| :----------- | :--------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loading`    | `isPending`                                    | `SkeletonTable` qua `state="loading"` + `pageSize={PAGE_SIZE}`                                                                                                         |
| `reloading`  | `isFetching && !isPending`                     | giữ dòng cũ; `keepPreviousData` bắt buộc, nếu không `placeholderData` không có gì để giữ                                                                               |
| `ready`      | có dòng                                        | —                                                                                                                                                                      |
| `empty`      | `total === 0` **và** không filter nào bật      | `EmptyState isInline`, câu "Chưa có gian hàng nào. Gian hàng được tạo khi một hồ sơ HTX được phê duyệt." + link tới `/admin/vendor-applications`. **Không** có nút tạo |
| `no-results` | `total === 0` **và** có ít nhất một filter bật | `EmptyState isInline` + nút "Xoá bộ lọc" xoá cả bốn param                                                                                                              |
| `error`      | `isError`                                      | `ErrorState isInline` + `refetch`                                                                                                                                      |

Khác biệt giữa `empty` và `no-results` ở màn này không phải chuyện câu chữ: `empty` nghĩa là chưa hồ sơ nào được duyệt, và đường đi tiếp là sang màn thẩm định; `no-results` nghĩa là bộ lọc hẹp quá, và đường đi tiếp là xoá bộ lọc. Gộp hai cái là gửi cán bộ đi sai hướng.

**Cột `actions`** — `ActionsCell` với ba mục, mỗi mục bọc `CanAction`:

| Mục                 | Mở gì                    | Endpoint sẽ gọi                       |
| :------------------ | :----------------------- | :------------------------------------ |
| Xem chi tiết        | `SidePanel` (`?vendor=`) | `GET /admin/vendors/{id}`             |
| Đổi trạng thái      | `OperationModal`         | `PATCH /admin/vendors/{id}/operation` |
| Gian hàng tiêu biểu | `FeaturedModal`          | `PATCH /admin/vendors/{id}/featured`  |

Sửa hồ sơ **không** nằm trong `ActionsCell`: nó là một form nhiều trường, chỗ của nó là panel chi tiết. Một mục menu mở ra một form năm trường trong một hộp thoại nổi là cách nhanh nhất để người ta bấm nhầm rồi mất những gì đã gõ.

### 5.3. `OperationModal` — hành động nguy hiểm nhất của màn

`Dialog`, `closeOnOverlayClick={false}`. Gọi `PATCH /admin/vendors/{id}/operation`.

Body đúng hình `UpdateVendorOperationSchema` (`dto/update-vendor-operation.dto.ts:4-9`), `.strict()`:

```
{ operationalStatus: 'ONBOARDING' | 'READY_FOR_SALE' | 'OFFLINE', isActive?: boolean }
```

Control: một `Select` cho `operationalStatus` (giá trị từ `VENDOR_OPERATIONAL_STATUSES` của `@repo/shared-types`, nhãn từ locale), một `CheckboxField` cho `isActive`. Mặc định cả hai lấy từ giá trị hiện tại của gian hàng, **không** lấy giá trị rỗng: một form sửa mở ra ở trạng thái trống là một form mời người ta xoá dữ liệu.

Ba nhánh, ba cách cư xử khác nhau:

**Nhánh A — chuyển sang `READY_FOR_SALE`.** Backend kiểm **tám** điều kiện trong một `if` duy nhất (`vendors.service.ts:188-200`), và trả `409 ResourceConflictError` nếu thiếu bất kỳ cái nào:

| #   | Điều kiện                                                 | Frontend đọc được trước không?                                      |
| :-- | :-------------------------------------------------------- | :------------------------------------------------------------------ |
| 1   | `isActive` (sau khi áp `dto.isActive ?? vendor.isActive`) | **Được** — `AdminVendorDetail.isActive` cộng ô checkbox đang chọn   |
| 2   | có hồ sơ đăng ký `status = 'ACCEPTED'` trỏ về gian hàng   | **Không** — `hasAcceptedApplication` không có trong response        |
| 3   | `displayName` không rỗng sau `trim`                       | **Được** — `displayName`                                            |
| 4   | `description` không rỗng sau `trim`                       | **Được** — `description`                                            |
| 5   | `provinceId` không null                                   | **Suy ra được** — `location !== null` là bằng chứng đã có province  |
| 6   | `logoAssetId` không null                                  | **Suy ra được** — `logo !== null`                                   |
| 7   | `coverAssetId` không null                                 | **Suy ra được** — `cover !== null`                                  |
| 8   | province và region của nó đều `is_active`                 | **Không** — nhưng `location !== null` đã đòi cả hai bản ghi tồn tại |

Nên modal dựng một `MissingList` từ sáu điều kiện đọc được (1, 3, 4, 5, 6, 7) và **không** disable nút gửi dựa trên nó: điều kiện 2 và 8 chỉ server biết. Nút gửi luôn bấm được; nếu 409 về thì hiện `Alert tone="danger"` với một thông điệp **của locale**, không phải chuỗi tiếng Việt mà backend trả (§6.4).

Cái bẫy ở điều kiện 5, 6, 7: `logo === null` có **hai** nghĩa — chưa gán `logoAssetId`, hoặc đã gán nhưng `resolveUrls` không dựng được URL công khai. `buildPublicImage` trả `null` cho cả hai (`vendor.mapper.ts:53`). Nên câu trong `MissingList` phải viết là "Chưa có logo hiển thị được", không phải "Chưa có logo" — câu thứ hai sai một nửa thời gian.

**Nhánh B — chuyển sang `OFFLINE`.** Đây là chỗ cần hai nhịp, như `RejectModal` của lane `admin` (`reject-modal.tsx:46-74`): gõ/chọn xong rồi mới hiện nút xác nhận thật. Lý do nằm trong DR-0012 Q8: `catalog_product_is_public` (`apps/api/drizzle/0006_storefront_access.sql:46`) đòi `v.is_active AND v.operational_status = 'READY_FOR_SALE'`, nên đặt `OFFLINE` làm **toàn bộ** sản phẩm của gian hàng rụng khỏi storefront ngay trong cùng transaction, mà không một dòng `products` nào đổi. Một cái bấm, cả gian hàng tắt.

Nhịp xác nhận phải nói đúng hệ quả đó, bằng chữ, trong locale:

- toàn bộ sản phẩm biến mất khỏi sàn mua sắm ngay;
- `products.status` **không** đổi, nên bật lại là hàng trở lại, không phải xuất bản lại từng sản phẩm (DR-0012 Q8);
- đơn hàng đang chạy: **chưa biết** — Q-V2. Cho tới khi Q-V2 được chốt, câu trong modal **không** được hứa gì về đơn hàng. Viết "Chưa áp dụng cho đơn đang xử lý" là tự chốt; viết "Mọi đơn đang xử lý vẫn tiếp tục" cũng là tự chốt. Để lại `TODO(vendor-offline-orders)` ngay tại chỗ, theo rule 12 §A3.

**Nhánh C — chuyển sang `ONBOARDING`.** Không điều kiện nào ở backend, không xác nhận hai nhịp. Nhưng nó cũng làm sản phẩm rụng khỏi storefront (cùng predicate), nên vẫn phải có một `Alert tone="warning"` nói điều đó. Khác `OFFLINE` ở nghĩa chứ không ở hệ quả kỹ thuật: `ONBOARDING` là "chưa xong", `OFFLINE` là "đã tắt". Q-V3 hỏi chính chỗ này.

Sau khi thành công: `useToast` type `success`, invalidate `adminVendorKeys.all`, đóng modal. Panel đang mở (nếu có) tự nạp lại vì detail query cùng tiền tố khoá.

### 5.4. `SidePanel` chi tiết — `?vendor=<uuid>`

Mở khi URL có `vendor`. Fetch `GET /admin/vendors/{id}` bằng một query riêng, **không** dùng lại dòng trong bảng: ba hành động đều trả về `AdminVendorDetail` mới, và một panel đọc từ dòng bảng sẽ hiện dữ liệu cũ cho tới lần refetch danh sách. `enabled: id !== undefined`.

Trạng thái panel: `PageLoader` khi `isPending`, `ErrorState` khi `isError` (kèm `refetch`), nội dung khi xong. Id không tồn tại → backend trả 404 `VendorNotFoundError`; panel hiện `ErrorState` với câu "Không tìm thấy gian hàng" và một nút xoá param `vendor`.

Năm khối `DataList`, field nguồn chính xác:

| Khối      | Entry                                                                                                                    |
| :-------- | :----------------------------------------------------------------------------------------------------------------------- |
| Nhận diện | `name`, `displayName`, `slug`, `entityType`                                                                              |
| Pháp nhân | `taxId`, `legalRepresentativeName`, `hotline`                                                                            |
| Địa chỉ   | `addressProvince`, `addressWard`, `addressDetail`, `addressDistrict`, và `location.provinceName` / `location.regionName` |
| Vận hành  | `operationalStatus`, `isActive`, `isFeatured`, `featuredSortOrder`                                                       |
| Thời gian | `createdAt`, `updatedAt`                                                                                                 |

Bốn điều phải làm đúng trong khối địa chỉ:

1. `addressDistrict` **vẫn còn** trong response (`vendors.response.ts:46`) và vẫn còn là cột trên `vendors`, dù mô hình địa chỉ đã về hai cấp theo [DR-0002](../docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md). Hiển thị nó **chỉ khi** nó không null, và đặt nhãn rõ là dữ liệu cũ. Không xoá khỏi UI (dữ liệu thật có thể còn), không đưa lên ngang hàng với hai cấp còn lại.
2. Khi `location !== null` và `addressProvince !== null` mà `location.provinceName !== addressProvince`, in một `Alert tone="warning"`: tỉnh theo danh mục hành chính và tỉnh ghi trong hồ sơ không khớp. Đây là thứ duy nhất trên màn này phát hiện được một gian hàng bị gán sai `provinceId` — và `provinceId` là thứ `catalog_product_is_public` dùng để quyết định sản phẩm có công khai được không (qua `origin_province_id` của sản phẩm thì khác, nhưng `isProvinceActive` ở `vendors.service.ts:199` thì đúng cột này).
3. `location === null` khi `provinceId` null **hoặc** khi province/region của nó không tồn tại. Không in "Chưa có địa phương" — in "Không xác định được địa phương theo danh mục" cùng lý do như `logo === null` ở §5.3.
4. Mọi giá trị thiếu in `EMPTY_CELL` (`—`) từ `@/lib/i18n/format`, không bao giờ in `null`, `N/A` hay để trống (rule 11 §D8).

Trên cùng panel: logo và ảnh bìa chỉ-đọc, `altText` từ `logo.altText` / `cover.altText`. Dưới cùng: ba nút mở ba hành động, cộng khối form sửa hồ sơ (§5.5), cộng một đường link ra storefront `"/vendors/" + slug` mở tab mới — hữu ích và cũng là cách nhanh nhất để thấy một gian hàng `OFFLINE` thật sự đã rụng (link đó sẽ 404, và đó là hành vi đúng).

### 5.5. Form sửa hồ sơ, trong panel

Gọi `PATCH /admin/vendors/{id}/profile`. Body đúng hình `UpdateVendorProfileSchema` (`dto/update-vendor-profile.dto.ts:4-13`), `.strict()`, **sáu** khoá và không hơn:

| Khoá           | Kiểu                              | v1 có cho sửa?                                   |
| :------------- | :-------------------------------- | :----------------------------------------------- |
| `displayName`  | `string` 1–255, optional          | **Có** — `Input`                                 |
| `description`  | `string` ≤2000, nullable optional | **Có** — `Textarea`, `maxLength={2000}`          |
| `hotline`      | `string` ≤20, nullable optional   | **Có** — `Input`                                 |
| `provinceId`   | `uuid`, nullable optional         | **Có** — `Select` nạp từ `GET /api/v1/provinces` |
| `logoAssetId`  | `uuid`, nullable optional         | **Không ở v1** — Q-V6                            |
| `coverAssetId` | `uuid`, nullable optional         | **Không ở v1** — Q-V6                            |

Vì sao hai field ảnh ở ngoài v1: đổi được chúng nghĩa là phải có một đường upload ba nhịp trên bề mặt admin. Endpoint tồn tại (`POST /api/v1/admin/media/uploads`, `POST /api/v1/admin/media/{id}/confirmation`), nhưng `media.requirePublicImages` (`vendors.service.ts:165`) còn đòi asset ở `visibility = 'PUBLIC'` và `status = 'PUBLISHED'`, và module `media` **không thuộc lane nào** (`docs/ai/00-orchestration.md` §2) — đúng lý do mà DR-0012 đã dùng để để upload ảnh sản phẩm ra ngoài phạm vi lane `vendor-catalog`. Lane này giữ cùng đường biên: hiển thị ảnh, không đổi ảnh, ghi nợ.

**Các field KHÔNG có endpoint nào sửa được, và phải nói ra điều đó.** `name`, `slug`, `entityType`, `taxId`, `legalRepresentativeName`, `addressProvince`, `addressWard`, `addressDistrict`, `addressDetail` — chín field. Chúng nằm trong response nhưng không nằm trong bất kỳ DTO `PATCH` nào, nên không đường nào trên bề mặt quản trị đổi được chúng. Panel hiển thị chúng trong `DataList` chỉ-đọc, và một câu ở đầu khối nói chúng đến từ hồ sơ đăng ký đã được phê duyệt. Không bao giờ dựng chúng thành `Input` rồi `disabled`.

**Bẫy 409 mà form phải chặn trước.** `vendors.service.ts:147-160`: khi gian hàng đang ở `READY_FOR_SALE`, service lấy giá trị sau khi áp DTO cho bốn thứ — `provinceId`, `logoAssetId`, `coverAssetId`, `description` — và nếu bất kỳ cái nào rỗng thì `409` với câu "Chuyển vendor OFFLINE trước khi bỏ thông tin hồ sơ bắt buộc". Hệ quả cho UI: với gian hàng `READY_FOR_SALE`, ô `description` **không được** cho phép lưu rỗng và `Select` tỉnh **không được** có lựa chọn "Bỏ trống". Với gian hàng `ONBOARDING` hoặc `OFFLINE` thì được. Tức form đổi luật validate theo `operationalStatus` của chính gian hàng đang mở — ghi luật đó ở một chỗ, `features/admin-vendors/profile-rules.ts`, không rải vào JSX.

**Chỉ gửi field đã đổi.** Cả ba schema `PATCH` là `.strict()` và mọi khoá optional, nên gửi nguyên form là gửi cả những field không đổi — vô hại về mặt dữ liệu nhưng làm `updateProfile` ghi đè bằng chính giá trị cũ và khiến `updatedAt` nhảy mà không có gì thay đổi. Dựng body bằng cách so với giá trị gốc, giống `...(dto.x !== undefined && …)` mà repository đang làm (`vendors.repository.ts:246-251`). Và nếu không field nào đổi thì **không gửi** — không phải gửi `{}`.

`StickyFormBar` ở chân panel với nút Lưu / Hoàn tác; `isLoading` lúc mutation `isPending`.

### 5.6. `FeaturedModal`

Gọi `PATCH /admin/vendors/{id}/featured`. Body đúng hình `UpdateVendorFeaturedSchema` (`dto/update-vendor-featured.dto.ts:4-9`), `.strict()`:

```
{ isFeatured: boolean (bắt buộc), featuredSortOrder: number int ≥ 0 (default 0) }
```

Control: `CheckboxField` cho `isFeatured`, `NumberField` cho `featuredSortOrder` (`min={0}`, số nguyên — CHECK `ck_vendors_featured_sort_order` ở DB cũng đòi `>= 0`).

**Bẫy duy nhất, và nó im lặng:** `featuredSortOrder` có `.default(0)`. Gửi `{ isFeatured: false }` mà không gửi `featuredSortOrder` thì Zod điền `0`, và `repo.updateFeatured` ghi `featuredSortOrder: 0` vô điều kiện (`vendors.repository.ts:280-290` — khác `updateProfile`, nó **không** có cái `...(x !== undefined && …)`). Tức là tắt một gian hàng khỏi danh sách tiêu biểu sẽ **xoá thứ tự** của nó, và bật lại thì nó về đầu/cuối bảng chứ không về chỗ cũ. Nên modal **luôn** gửi cả hai khoá, `featuredSortOrder` điền sẵn từ giá trị hiện tại.

Không cần xác nhận hai nhịp: hành động đảo được, không ảnh hưởng tới việc bán hàng. Nhưng cần một câu nói hệ quả: `findPublicVendors` (`vendors.repository.ts:89`) chỉ cho một gian hàng `isFeatured` xuất hiện công khai khi nó **có ít nhất một sản phẩm công khai** — nên bật tiêu biểu cho một gian hàng chưa có hàng thì trang chủ vẫn không thấy gì, và đó không phải lỗi. Câu đó thuộc locale.

### 5.7. Thứ màn này **không** làm ở v1

Ghi ra để pha B không tự thêm, và để người đọc thấy ranh giới:

| Không làm                         | Vì sao                                                                                             |
| :-------------------------------- | :------------------------------------------------------------------------------------------------- |
| Tạo gian hàng                     | Gian hàng sinh từ `accept` một hồ sơ (Spec 1.2). Không có endpoint `POST /admin/vendors`           |
| Xoá gian hàng                     | Không có endpoint. `deletedAt` tồn tại trên bảng nhưng không đường nào ghi nó — Q-V5               |
| Tạm khoá 7 ngày có hẹn giờ        | Không có cột lưu hạn, không có job. Spec 8.3 — Q-V4                                                |
| Tỷ lệ hủy đơn, cảnh báo 5–10%     | Cần module `orders`, không tồn tại. IA màn 7 — Q-V1                                                |
| Sửa tài khoản ngân hàng nhận tiền | Spec 1.3 đòi OTP cho mọi lần đổi; không endpoint nào trên bề mặt admin, và OTP là luồng của `auth` |
| Xem/sửa thành viên của gian hàng  | `vendor_memberships` là phạm vi lane `admin-users`                                                 |
| Gửi cảnh cáo Zalo                 | `04_API_Integration_Matrix.md` §3 là tích hợp chưa dựng                                            |
| Sắp xếp bảng                      | DTO không allow-list field nào — §5.2                                                              |
| Đổi `logo` / `cover`              | Module `media` không thuộc lane nào — §5.5, Q-V6                                                   |

---

## 6. Hợp đồng dễ sai nhất

### 6.1. Năm endpoint — đã kiểm, đã có trong `openapi.json`

Đã xác minh cả hai đầu: controller trong `apps/api` và path trong `packages/api-contract/openapi.json`. **Không có chỗ nào thiếu decorator `*.openapi.ts`**, nên lane này **không** bị chặn bởi backend.

| Endpoint                             | Path trong `paths`                     | Query / Body               | Trả về                             | Guard                                   |
| :----------------------------------- | :------------------------------------- | :------------------------- | :--------------------------------- | :-------------------------------------- |
| `GET /admin/vendors`                 | `/api/v1/admin/vendors`                | 6 query param (§6.2)       | `AdminVendorDetailPageResponseDto` | `PoliciesGuard` + `can('manage','all')` |
| `GET /admin/vendors/:id`             | `/api/v1/admin/vendors/{id}`           | `id` uuid                  | `AdminVendorDetailResponseDto`     | như trên                                |
| `PATCH /admin/vendors/:id/profile`   | `/api/v1/admin/vendors/{id}/profile`   | `UpdateVendorProfileDto`   | `AdminVendorDetailResponseDto`     | như trên                                |
| `PATCH /admin/vendors/:id/operation` | `/api/v1/admin/vendors/{id}/operation` | `UpdateVendorOperationDto` | `AdminVendorDetailResponseDto`     | như trên                                |
| `PATCH /admin/vendors/:id/featured`  | `/api/v1/admin/vendors/{id}/featured`  | `UpdateVendorFeaturedDto`  | `AdminVendorDetailResponseDto`     | như trên                                |

Guard khai một lần ở cấp class (`admin-vendors.controller.ts:34-37`), nên cả năm đều gác như nhau: chỉ `PLATFORM_ADMIN`. Và cả năm đi qua `txManager.runAsAdmin` (`vendors.service.ts:105`, `:125`, `:141`, `:183`, `:222`), tức `accessMode: 'admin'`.

`endpoints.ts` của lane viết đúng hình của `features/vendor-onboarding/endpoints.ts`, có `satisfies Record<string, keyof paths>` để một path viết sai là lỗi biên dịch chứ không phải 404 người dùng tìm ra:

```ts
export const ADMIN_VENDOR_ENDPOINTS = {
  LIST: '/api/v1/admin/vendors',
  DETAIL: '/api/v1/admin/vendors/{id}',
  PROFILE: '/api/v1/admin/vendors/{id}/profile',
  OPERATION: '/api/v1/admin/vendors/{id}/operation',
  FEATURED: '/api/v1/admin/vendors/{id}/featured',
} as const satisfies Record<string, keyof paths>;
```

### 6.2. `GET /admin/vendors` — sáu param, `.strict()`, và `isActive`/`isFeatured` là **chuỗi**

`QueryAdminVendorsSchema`:

| Param               | Kiểu gửi lên                                    | Ghi chú                                                                                                             |
| :------------------ | :---------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| `page`              | số, `coerce`, ≥1, default 1                     | —                                                                                                                   |
| `limit`             | số, `coerce`, 1–100, def. 20                    | Gửi 101 là 400                                                                                                      |
| `operationalStatus` | `'ONBOARDING' \| 'READY_FOR_SALE' \| 'OFFLINE'` | Gửi `''` là 400, không phải "bỏ lọc" — bỏ lọc là **không gửi khoá**                                                 |
| `isFeatured`        | **`'true' \| 'false'`**                         | `z.enum(['true','false']).transform(...)`. Gửi boolean thật là 400                                                  |
| `isActive`          | **`'true' \| 'false'`**                         | như trên                                                                                                            |
| `search`            | chuỗi ≤100, `trim`                              | `ilike` trên `name` **hoặc** `displayName` (`vendors.repository.ts:189`). Không tìm theo `slug`, `taxId`, `hotline` |

Ba điều dễ sai:

1. **`.strict()` nghĩa là param lạ là 400.** Màn này đặt `page`, `q`, `status`, `active`, `featured` lên URL, cộng `vendor` khi panel mở. Hook `use-admin-vendors.ts` phải **dịch** chứ không **chuyển tiếp**: `q → search`, `status → operationalStatus`, `active → isActive`, `featured → isFeatured`, và `vendor` thì **không** gửi đi. Chuyển tiếp nguyên `URLSearchParams` lên API là 400 ngay lần đầu panel mở.
2. **Dạng chuỗi của hai cờ.** Chép đúng cách `use-applications.ts:47` làm với `overdueOnly`: `...(flag === true ? { isActive: 'true' } : {})`. Ba trạng thái của một `Select` (Tất cả / Có / Không) ánh xạ thành ba thứ: không gửi khoá / `'true'` / `'false'`. `undefined` và `false` **không** giống nhau ở đây.
3. **`getEnvelope`, không `get`.** `meta` là anh em của `data`, và `apiClient.get` unwrap `{ data }` rồi làm mất `meta` (`lib/http/types.ts:38`). Danh sách dùng `apiClient.getEnvelope`; chi tiết dùng `apiClient.get` vì nó chỉ có `{ data }`. Cùng cái bẫy mà `use-applications.ts:35-37` đã ghi comment.

### 6.3. Ba body `PATCH` — `.strict()` cả ba

| Endpoint    | Khoá được phép                                                                       | Bắt buộc            |
| :---------- | :----------------------------------------------------------------------------------- | :------------------ |
| `profile`   | `displayName`, `description`, `hotline`, `logoAssetId`, `coverAssetId`, `provinceId` | không khoá nào      |
| `operation` | `operationalStatus`, `isActive`                                                      | `operationalStatus` |
| `featured`  | `isFeatured`, `featuredSortOrder`                                                    | `isFeatured`        |

`.strict()` ở cả ba: gửi thêm một khoá nào khác — kể cả `id`, kể cả `updatedAt` chép từ response — là 400. Đây là lý do §5.5 đòi dựng body bằng diff thay vì spread cả đối tượng detail.

### 6.4. `operationalStatus` trong response là `z.string()`, không phải union

`AdminVendorDetailSchema.operationalStatus` là `z.string()` (`vendors.response.ts:50`), và `entityType` là `z.union([z.string(), z.null()])` (`:41`). Nên type sinh ra trong `generated.ts` cho hai field này là `string` / `string | null`, **không** phải `VendorOperationalStatus` / `EntityType` — dù cột trên DB có `$type<>()` và có CHECK constraint `ck_vendors_operational_status`.

Hệ quả cho frontend: không `as VendorOperationalStatus`, không `as never` (DoD mục 3). Narrow bằng chính danh sách hằng:

```ts
const status = VENDOR_OPERATIONAL_STATUSES.find((candidate) => candidate === row.operationalStatus);
```

Đúng cách `applications-list-page.tsx:52` đang làm với `APPLICATION_STATUSES`. `status === undefined` thì in `EMPTY_CELL` và **không** vẽ chip — một giá trị ngoài enum là dữ liệu sai, và vẽ nó thành một chip màu lạ là giấu lỗi.

Không đề nghị lane `contract` đổi `z.string()` thành `z.enum(...)`: nó là một thay đổi hợp đồng cho một lane frontend, nó chạm `openapi.json` và `generated.ts`, và `.find()` ở phía đọc đã đủ. Ghi một dòng vào `LANES.md` §4 là đủ dấu vết.

### 6.5. Lỗi 409 — thông điệp phải của locale, không của backend

Hai chỗ trả `ResourceConflictError` với chuỗi tiếng Việt viết thẳng trong service:

- `vendors.service.ts:157` — "Chuyển vendor OFFLINE trước khi bỏ thông tin hồ sơ bắt buộc";
- `vendors.service.ts:198` — "Vendor cần hồ sơ onboarding ACCEPTED, active, tên hiển thị, mô tả, logo, cover và địa phương hoạt động trước khi READY_FOR_SALE";
- và `:167` — "Địa phương không hoạt động".

Ba câu đó là thông điệp vận hành, không phải micro-copy: câu thứ hai in tám điều kiện trong một dòng, kèm chữ `READY_FOR_SALE` chưa dịch. Hiển thị nguyên là vi phạm rule 11 §F1 (mọi chuỗi UI đi qua i18n, cả `vi` và `en`).

**Cách làm:** map theo **mã lỗi** chứ không theo chuỗi. `ApiError` mang `code` từ RFC 9457 problem details (`lib/http/types.ts`, `Rfc9457ProblemDetails.code`), và global filter đã sinh `code` cho `ResourceConflictError`. Pha B kiểm `error.status === 409` cộng `error.code`, rồi tra một bảng trong `adminVendors.json`. Nếu `code` không phân biệt được hai trường hợp 409, thì phân biệt bằng **endpoint đã gọi** — modal nào bắt lỗi thì modal đó biết nó vừa gọi gì. **Không** `includes('OFFLINE')` trên chuỗi: so khớp chuỗi tiếng Việt của backend là một hợp đồng ngầm mà không ai biết là hợp đồng, và nó vỡ im lặng lần đầu ai đó sửa chính tả.

### 6.6. Không có `publishedProductCount` trong `AdminVendorDetail`

`findAllForAdmin` **có** tính `publishedProductCount` và `fiveStarProductCount` bằng hai subquery tương quan (`vendors.repository.ts:198-199`), nhưng `toAdminVendorDetail` (`vendor.mapper.ts:169-199`) **không** map hai field đó — chỉ `toVendorCard` map. Nên hai con số được tính ở DB rồi bị bỏ.

Nghĩa là màn này **không** hiện được "gian hàng có bao nhiêu sản phẩm đang bán", dù đó là con số hữu ích nhất khi quyết định bật tiêu biểu (§5.6). Đừng đi tìm nó trong response; nó không ở đó.

Hai phương án, cả hai đều **không** làm ở pha B: xin lane `contract` thêm hai field vào `AdminVendorDetailSchema` và mapper (bốn dòng, nhưng là đổi hợp đồng → rule 12 §D2 → cần người chốt), hoặc gọi `GET /admin/products?vendorId=` cho từng dòng (N+1 request, loại ngay). Ghi thành Q-V7 và một dòng ở `LANES.md` §4, vì cái tốn công đã làm rồi mà vẫn không dùng được là đúng loại nợ cần người thấy.

---

## 7. State

Ba tầng, không trộn (rule 04 §D).

**Tầng 1 — URL là nguồn của view.** `useSearchParams`, năm param:

| Param      | Nghĩa                   | Mặc định khi vắng         |
| :--------- | :---------------------- | :------------------------ |
| `page`     | trang hiện tại          | `1`                       |
| `q`        | từ khoá tìm             | `''` → không gửi `search` |
| `status`   | lọc `operationalStatus` | không lọc                 |
| `active`   | lọc `isActive`          | không lọc                 |
| `featured` | lọc `isFeatured`        | không lọc                 |
| `vendor`   | uuid của panel đang mở  | panel đóng                |

Lý do URL chứ không phải `useState`: cán bộ gửi cho đồng nghiệp một đường link "mấy gian hàng đang tắt", và nút back phải hoạt động khi đang đi qua một danh sách. `useColumnVisibility` thì **ngược lại** — nó là sở thích đọc của một người, lưu localStorage theo `tableId`, không thuộc URL (rule 11 §D8).

Giá trị `status` đọc từ URL phải narrow qua `VENDOR_OPERATIONAL_STATUSES.find(...)`, không `as`: một người sửa URL thành `status=BANANA` phải được coi như không lọc, không được biến thành 400.

**Tầng 2 — TanStack Query cho dữ liệu server.** Khoá dạng factory (rule 04 §D3):

```ts
export const adminVendorKeys = {
  all: ['admin-vendors'] as const,
  list: (query: AdminVendorQuery) => [...adminVendorKeys.all, query] as const,
  detail: (id: string) => [...adminVendorKeys.all, 'detail', id] as const,
  counts: () => [...adminVendorKeys.all, 'counts'] as const,
} as const;
```

Ba query: danh sách (`keepPreviousData` để có `reloading`), chi tiết (`enabled` theo `vendor`), ba con số. Ba mutation, mỗi cái `onSuccess` invalidate `adminVendorKeys.all` — một tiền tố, nên nó quét cả danh sách mọi bộ lọc đang nằm trong cache, cả chi tiết, cả ba con số. Chép đúng `useInvalidateQueue` của `use-review-actions.ts:26-31`.

**Không optimistic update.** Cả ba mutation trả về `AdminVendorDetail` sau khi ghi, và cả ba có thể bị từ chối bằng 409 từ một luật mà client không đọc hết được (§5.3 điều kiện 2 và 8). Vẽ trước kết quả rồi rút lại là cho người ta thấy một gian hàng đã bật xong, rồi tắt lại — tệ hơn là chờ 300ms.

**Tầng 3 — `useState` cục bộ**, đúng cho: modal nào đang mở, nhịp xác nhận thứ mấy trong `OperationModal`, giá trị đang gõ trong form hồ sơ. Không có gì khác.

Một quy tắc về đồng bộ: khi một mutation làm gian hàng đang mở trong panel đổi trạng thái, panel **không** tự đóng. Cán bộ vừa bật một gian hàng thì việc tiếp theo thường là xem lại nó. Chỉ `OperationModal`/`FeaturedModal` đóng.

---

## 8. Bảo mật và PII

### 8.1. Ba lớp của rule 07 §B1, cả ba đều có sẵn

| Lớp         | Ở đâu                                                                         | Lane này làm gì                                |
| :---------- | :---------------------------------------------------------------------------- | :--------------------------------------------- |
| Route guard | `RouteGuard` + `guardFor('/admin/vendors')` → `can('manage','Vendor')`        | Không sửa; §3 giải thích vì sao không được nới |
| Guard API   | `PoliciesGuard` + `can('manage','all')` ở `admin-vendors.controller.ts:35-36` | Không sửa                                      |
| RLS         | `vendors_access_policy`, nhánh `admin` (`0000_spicy_phalanx.sql:88-100`)      | Không sửa                                      |

Lane này **không thêm lớp nào và không được bỏ lớp nào**. Việc duy nhất của nó ở tầng bảo mật là không làm hỏng lớp thứ nhất: `CanAction` quanh mỗi nút hành động, `mode="hide"` cho ba hành động ghi. Và nhớ rằng `CanAction` là UX — nó không phải chốt chặn, chốt chặn là hai lớp dưới.

### 8.2. RLS — chính xác cái gì đang được bảo vệ, và cái gì không

`vendors_access_policy` là `FOR ALL`, ba nhánh trong `USING`: `admin` (toàn bộ), `vendor` (`id = app.vendor_id`), `public` (`is_active AND deleted_at IS NULL`). `WITH CHECK` cố ý **không** có nhánh `public` — đọc công khai là chỉ-đọc, tuyệt đối (comment tại `:102`).

Năm endpoint của màn này chạy ở `accessMode: 'admin'`, nên RLS **không lọc gì cả** cho chúng. Tức là chốt chặn thật của màn này là `PoliciesGuard`, không phải RLS. Đây là điều quan trọng nhất ở mục này: nếu ai đó sau này nới guard của controller, RLS sẽ **không** đỡ, vì `admin` mode được mở trước cả khi câu truy vấn chạy. Lane này không chạm controller, nhưng ghi lại để không ai tưởng có hai lớp ở tầng DB.

Một chỗ đáng chú ý: `findAllForAdmin` lọc `isNull(vendors.deletedAt)` ở tầng ứng dụng (`vendors.repository.ts:175`), **không** ở tầng policy — nhánh `admin` của policy không nói gì về `deleted_at`. Nên gian hàng đã xoá mềm không hiện trên màn này vì repository bỏ nó, không vì RLS chặn. Nếu sau này có endpoint nào quên dòng đó thì gian hàng đã xoá sẽ hiện ra. Không phải việc của lane, nhưng là lý do Q-V5 không nên bị trả lời bằng "thêm một filter là xong".

### 8.3. PII trên màn này: ba field, và cả ba đều đã ở mức tối thiểu

`AdminVendorDetail` mang ba thứ thuộc loại định danh:

| Field                     | Loại                  | Cách xử lý ở v1                                         |
| :------------------------ | :-------------------- | :------------------------------------------------------ |
| `taxId`                   | Mã số thuế pháp nhân  | Hiện đầy đủ. Đây là thông tin công bố của một pháp nhân |
| `legalRepresentativeName` | Tên người đại diện    | Hiện đầy đủ. Cũng là thông tin công bố                  |
| `hotline`                 | Số điện thoại liên hệ | Hiện đầy đủ — xem lý do dưới                            |

`hotline` khác với số điện thoại cá nhân trong `/admin/users` (DR-0011 Q-U5 che nó ở danh sách): Spec 1.3 ghi hotline là "số hotline liên hệ (bắt buộc số có đăng ký Zalo để nhận thông báo đơn)", tức nó là số liên hệ **công bố của gian hàng**, và storefront hiện nó cho mọi khách. Che một số mà trang công khai đang in là che vô nghĩa. Nên: hiện đầy đủ, và **không** dựng cơ chế reveal-có-audit như `/admin/users`.

Không có field nào trong `AdminVendorDetail` cần che ở v1. Nếu sau này response thêm số tài khoản ngân hàng (Spec 1.3) thì câu trả lời đổi hoàn toàn, và đó là lúc cần một DR riêng — không phải một lần thêm cột vào `DataList`.

### 8.4. Ba thứ không bao giờ được làm

1. **Không log dữ liệu gian hàng ra console**, kể cả trong `catch`. `taxId` cộng `legalRepresentativeName` cộng địa chỉ là một bộ nhận dạng pháp nhân đầy đủ, và console của trình duyệt trên máy dùng chung là nơi nó không nên ở.
2. **Không đưa `taxId` hay `hotline` vào query param.** Panel định danh bằng uuid, và chỉ uuid. Đây cũng là lý do §3 không tạo route `/admin/vendors/:id` — một route theo `:id` sớm muộn có người muốn đổi sang `:slug` rồi `:taxId`.
3. **Không tin `AdminVendorDetail` là dữ liệu đã lọc theo quyền.** Nó là dữ liệu của `accessMode: 'admin'`, tức dữ liệu thô. Mọi quyết định "ai được thấy gì" đã xảy ra ở `PoliciesGuard`, trước đó.

### 8.5. Audit — đã có, và frontend không đọc được

Cả ba mutation ghi một dòng `audit_logs` trong cùng transaction: `VENDOR_PROFILE_UPDATED`, `VENDOR_OPERATION_UPDATED`, `VENDOR_FEATURED_UPDATED` (`vendors.service.ts:169`, `:202`, `:229`, qua `vendors.repository.ts:71-75`). Dòng ghi `actorId`, `vendorId`, `resourceId`, `resourceType: 'Vendor'`, `action`.

Nhưng **không có endpoint nào đọc `audit_logs`**, nên màn này không dựng được dòng thời gian hành động — khác `compliance-review`, nơi `event-timeline.tsx` đọc được vì hồ sơ có bảng sự kiện riêng và có endpoint. Đừng đi tìm; nó không có. Ghi nợ, và nói ra trong plan để pha B không mất một buổi tìm.

Một lưu ý về chất lượng audit, không phải việc của lane: `runAsAdmin(reason, fn)` nhận một **chuỗi lý do** (`core/database/transaction.manager.ts`), nhưng năm chỗ trong `vendors.service.ts` truyền `userId` vào đó. Lỗi này đã được `plan/04-admin-users.md` §2.5 ghi; lane `admin-vendors` chỉ xác nhận lại rằng nó áp cho đúng năm endpoint mà màn này gọi, nên **mọi** dòng log cross-vendor của màn này có `reason` là một UUID. Thuộc lane `contract`.

---

## 9. Accessibility

Màn này là một bảng cộng một panel cộng ba hộp thoại — ba hình dạng khó nhất về a11y trong repo.

1. **`DataTable` lo phần bảng.** `<caption class="sr-only">` thay cho tiêu đề thị giác, `aria-busy` khi loading/reloading, mỗi `<td>` mang `data-label` để dưới `md` xếp thành danh sách nhãn/giá trị (rule 11 §D7). Trang **không** tự viết `<table>`.
2. **Không `onRowClick`.** Điều hướng ở `IdentityCell` bằng `<Link>` thật, nên tới được bằng `Tab` và mở được bằng `Enter` mà không phải giả vờ `<tr>` là button (rule 11 §D8).
3. **`SidePanel` và `Dialog` bẫy focus.** `useModalBehaviour` của `shared/ui/modal` đã lo: focus vào phần tử đầu khi mở, `Escape` đóng, trả focus về nơi đã bấm khi đóng, `lockBodyScroll`. Panel mở bằng một `<Link>` nên khi đóng phải trả focus về chính ô identity đó — nếu không, người dùng bàn phím bị đẩy về đầu trang sau mỗi lần xem một gian hàng.
4. **`OperationModal` hai nhịp phải thông báo nhịp.** Nút đổi từ "Chuyển sang Đang tắt" thành "Xác nhận tắt gian hàng", và `Alert` cảnh báo xuất hiện trong một vùng `role="alert"` để trình đọc màn hình đọc ngay — không phải một đoạn chữ im lặng mà chỉ người nhìn thấy mới biết đã sang nhịp hai.
5. **Mọi icon `aria-hidden`, nghĩa nằm ở chữ** (rule 11 §C3). `BooleanCell` cho `isActive` không được chỉ là một dấu tích — nó phải có chữ cho trình đọc màn hình. Kiểm lại primitive có làm điều đó chưa; nếu chưa, đó là việc của `ui-foundation`, không phải của lane này tự thêm `aria-label` ở call site.
6. **Nhãn `Select` lọc phải là nhãn thật**, không placeholder. Ba `Select` trên toolbar đều cần `Label` — một toolbar bốn control không nhãn là một hàng ô bí ẩn với người dùng bàn phím.
7. **Đo ở 390px:** gutter 16px, không scroll ngang (bảng xếp dọc dưới `md`), mọi control 44px. Ba thẻ số ở 390px xếp dọc, không co thành ba cột 110px.
8. **Đi hết màn hình bằng bàn phím** là một bước của DoD, không phải một lời khuyên: toolbar → từng dòng → panel → form trong panel → `StickyFormBar` → đóng panel → về đúng dòng cũ.

---

## 10. i18n và định dạng

Một namespace mới: `adminVendors`, hai file, `vi` và `en`, khoá khớp tuyệt đối (DoD mục 5, và `LANES.md` §1 đang theo dõi i18n parity).

Nhóm khoá, để hai lần viết không ra hai cây khác nhau:

| Nhóm                                | Chứa                                                                                                              |
| :---------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| `title`, `description`              | Tiêu đề và câu mô tả của `PageHeader`                                                                             |
| `counts.*`                          | Ba nhãn thẻ số                                                                                                    |
| `columns.*`                         | Mười nhãn cột, khoá trùng `id` cột để một typo là lỗi tra khoá chứ không phải một cột không nhãn                  |
| `status.*`                          | Ba nhãn `VENDOR_OPERATIONAL_STATUSES`                                                                             |
| `entityType.*`                      | Nhãn `ENTITY_TYPES` (`packages/shared-types/src/domain/enums.ts:1-7`)                                             |
| `filters.*`                         | Nhãn bốn control toolbar, nhãn ba lựa chọn bool, `filters.remove`                                                 |
| `empty.*`, `noResults.*`, `error.*` | Ba trạng thái rỗng/lỗi, tách rời (§5.2)                                                                           |
| `panel.*`                           | Tiêu đề năm khối `DataList`, nhãn từng entry, câu "các field này đến từ hồ sơ đã duyệt"                           |
| `operation.*`                       | Tiêu đề modal, nhãn hai control, câu cảnh báo cho từng trạng thái đích, nhãn nhịp xác nhận, sáu câu `MissingList` |
| `featured.*`                        | Tiêu đề, nhãn hai control, câu nói về điều kiện "có hàng công khai"                                               |
| `profile.*`                         | Nhãn bốn ô nhập, câu giải thích hai ô ảnh chỉ-đọc, lỗi validate                                                   |
| `errors.*`                          | Thông điệp cho 409, 404, 400 — tra theo mã, §6.5                                                                  |
| `toasts.*`                          | Ba câu thành công                                                                                                 |

Bốn luật về chữ:

1. **Nhãn trạng thái phải khớp từ đã dùng ở nơi khác.** `compliance.json` đã có nhãn trạng thái hồ sơ; đây là nhãn trạng thái **gian hàng**, khác hẳn, nên không chép. Nhưng hai bộ phải đọc ra là cùng một hệ: nếu `compliance` dùng "Đã phê duyệt" thì đây không dùng "Approved" hay "Đang OK". Một tên một khái niệm (plan §10 của `plan/01-plan.md`).
2. **`READY_FOR_SALE` dịch là gì cần một lần chốt, không ba lần đoán.** Đề xuất: `vi` "Đang bán", `en` "Live". `ONBOARDING` → "Đang hoàn thiện" / "Onboarding". `OFFLINE` → "Đang tắt" / "Offline". Ghi vào locale một lần; nếu lane khác cũng cần ba nhãn này thì nâng lên `common.json` bằng một DR, không chép.
3. **Không emoji**, kể cả trong locale (rule 11 §C4 — và `lint-ui` đã dọn 9 vi phạm loại này về 0).
4. **Số và ngày qua `Intl`, không tự định dạng.** `EMPTY_VALUE` và `formatNumber` đã có ở `apps/web/src/lib/i18n/format.ts`. Ngày: `DateTimeCell` lo. `featuredSortOrder` là số thứ tự, in thô, **không** qua `formatNumber` — một dấu phân cách hàng nghìn trên một số thứ tự là sai nghĩa.

Lưu ý: `nav.json` **đã có** `adminVendors` ở cả hai locale (`vi`: "Gian hàng", `en`: "Storefronts"). Lane này **không** sửa `nav.json`. Và nhãn `PageHeader` nên trùng nhãn sidebar — nếu không, cùng một màn có hai tên.

---

## 11. Thứ không lấy từ Figma

**Figma không có màn này.** Đã xác nhận bằng hai nguồn, không phải bằng một lần đoán:

1. `docs/ai/03-figma-ui-workflow.md` bước 2 ghi thẳng: "Hai màn của đợt ba **không có** trong file design: quản gian hàng trên bề mặt admin, và quản lý người dùng. Dựng từ primitive đã có, không bịa ra là Figma có." Câu đó do pha A của hai lane kia viết sau khi đã tìm trong file `sLdzayGzNkNAJdylyXy7o6`.
2. Bảng node trong cùng tài liệu liệt kê đủ section đã biết — `Vendor` `61:4211`, `Xét duyệt HTX` `222:11156`, `Design System` `61:4207`, `auth` `264:9634`, cộng năm frame của section `Vendor` — và không node nào là một danh sách gian hàng trên bề mặt quản trị.

**Phiên pha A này không gọi được Figma MCP:** bộ tool `mcp__plugin_figma_figma__*` không xuất hiện trong phiên, nên không đo lại được bằng `get_design_context` hay `get_metadata`. Kết luận ở trên vì vậy dựa trên tài liệu, không dựa trên một lần đo mới. Nếu pha B có MCP và muốn kiểm lại: truyền `nodeId` của section cụ thể, **không bao giờ** của page `0:1` — `get_metadata` ở `0:1` trả 1,9 triệu ký tự và bị chặn (cùng tài liệu, bước 2).

Hệ quả thực tế cho pha B — và đây là phần quan trọng, không phải phần ghi chú:

| Thứ thường lấy từ Figma       | Ở màn này lấy từ đâu                                                                                                                      |
| :---------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| Bố cục bảng, cột nào trước    | §5.2 của tài liệu này, suy từ field của `AdminVendorDetail` và từ cái cán bộ cần quyết định                                               |
| Nhãn tiếng Việt               | §10, và nhãn trạng thái chốt một lần ở locale                                                                                             |
| Trạng thái rỗng               | §5.2, hai câu khác nhau cho `empty` và `no-results`                                                                                       |
| Nội dung toast                | §10 `toasts.*`                                                                                                                            |
| Thứ tự trường trong form      | §5.5, theo thứ tự của `UpdateVendorProfileSchema`                                                                                         |
| Hình dạng hộp thoại nguy hiểm | Tiền lệ trong code: `reject-modal.tsx` — hai nhịp, scrim không đóng được                                                                  |
| Màu, radius, cỡ chữ, shadow   | Token trong `globals.css`. Không hex, không palette Tailwind mặc định, không arbitrary px — `lint-ui` đang ở 0 và nằm trong `just verify` |

Và vì không có bản thiết kế để đối chiếu, **mọi** quyết định hình thức của màn này thuộc rule 12 §D1, nên pha B viết **một** Decision Record gộp cho toàn màn trước khi code: chia màn, thứ tự cột, chọn `SidePanel` thay vì route con, hai nhịp cho `OFFLINE`, ba thẻ số bằng ba truy vấn. Một file, một bảng, mỗi dòng một quyết định kèm lý do. Đó là thay thế cho cái mà hai lane đợt hai có sẵn trong Figma.

---

## 12. Definition of Done

Bổ sung cho rule 12 §I, không thay thế.

**Hợp đồng và kiểu**

1. `just typecheck` và `just lint` sạch (`--max-warnings=0`).
2. `node scripts/check-ui-conventions.mjs` vẫn **0 vi phạm** — con số cơ sở đã về 0 và `lint-ui` nằm trong `just verify`, nên một vi phạm mới là CI đỏ.
3. Không `any`, không `@ts-ignore`, không `as never`, không `as VendorOperationalStatus` — kể cả trong `test/`.
4. Mọi type response lấy từ `@repo/api-contract` qua `paths`; mọi path endpoint đi qua `satisfies Record<string, keyof paths>`.
5. `grep` trên `features/admin-vendors/**` không tìm thấy chuỗi `sortBy`, `sortOrder`, `sortable`.

**Hành vi**

6. Bốn filter cộng phân trang nằm trên URL; mở một URL dán vào tab mới dựng lại đúng cùng một màn, gồm cả panel nếu có `vendor`.
7. Sáu trạng thái của `DataTable` đều xem được; `empty` và `no-results` có hai câu khác nhau và hai hành động khác nhau.
8. Ba hành động gọi đúng ba endpoint `PATCH`, mỗi cái invalidate `adminVendorKeys.all`, và bảng cộng panel cộng ba thẻ số đều cập nhật sau một lần bấm.
9. Chuyển sang `OFFLINE` đi qua hai nhịp, và nhịp hai in đúng hệ quả: sản phẩm rụng khỏi storefront, `products.status` không đổi.
10. `FeaturedModal` **luôn** gửi cả `isFeatured` và `featuredSortOrder`; tắt rồi bật lại một gian hàng giữ nguyên thứ tự cũ.
11. 409 từ cả hai nhánh (`profile` và `operation`) hiện một thông điệp của locale, không hiện chuỗi của backend.
12. Form hồ sơ chỉ gửi field đã đổi; không field nào đổi thì không gửi request.
13. Chín field chỉ-đọc hiển thị trong `DataList`, không hiển thị dưới dạng `Input disabled`.
14. Đo trên dữ liệu thật ở `:5173` với một tài khoản `PLATFORM_ADMIN`: bật một gian hàng `OFFLINE`, mở `/vendors/<slug>` ở tab khác, xác nhận nó không còn truy cập được; tắt rồi bật lại, xác nhận sản phẩm trở lại mà không phải xuất bản lại.

**Giao diện**

15. Chạy ở 390px: gutter 16px, không scroll ngang, control 44px, bảng xếp dọc dưới `md`.
16. Đi hết màn bằng bàn phím, gồm đóng panel và nhận lại focus ở đúng dòng vừa mở.
17. Mọi chuỗi UI có ở cả `vi` và `en`, cùng bộ khoá, không emoji.

**Dấu vết**

18. Một Decision Record gộp trong `docs/ai/decisions/` cho toàn bộ quyết định hình thức của màn (§11), viết **trước** khi code.
19. `docs/ai/LANES.md` dòng `admin-vendors` cập nhật: trạng thái, commit cuối, việc tiếp theo, và các dòng nợ mới của §4 (thiếu `apiClient.patch` nếu dùng phương án lùi; `publishedProductCount` bị bỏ ở mapper; không có endpoint đọc `audit_logs`; `operationalStatus` là `z.string()`).
20. Chỉ sửa file trong cột `Sở hữu`, cộng đúng hai ngoại lệ đã được cho phép trước: một dòng `element` trong `router.tsx` (DR-0007) và bốn dòng trong `lib/i18n/index.ts` (tiền lệ DR-0012 Q15).
21. `just verify` exit `0`.

---

## 13. Thứ tự làm

Mười bước. Bước 0 là một cổng, không phải một việc.

**Bước 0 — cổng.** Người đọc §14 và chốt bảy câu hỏi. Pha B không mở editor trước đó. Ba câu chặn thi công thật: Q-V2 (nghĩa của `OFFLINE` với đơn đang chạy — chặn câu chữ của nhịp xác nhận ở §5.3), Q-V3 (`isActive` và `OFFLINE` là một hay hai công tắc — chặn hình dạng `OperationModal`), Q-V6 (có cho đổi ảnh không — chặn phạm vi form §5.5). Bốn câu còn lại không chặn, nhưng mỗi câu đều bỏ bớt hoặc thêm vào một phần màn hình.

**Bước 1 — xin `apiClient.patch`** (§2.2). Ghi vào `LANES.md` cột `Chặn bởi` của dòng lane và chuyển yêu cầu cho `ui-foundation`. Nếu không có người nhận trong một ngày thì chuyển phương án lùi và viết DR. Làm bước này **trước** mọi bước khác vì nó là blocker duy nhất, và nó cần người khác.

**Bước 2 — Decision Record hình thức** (§11). Một file, trước khi code. Rule 12 §D3.

**Bước 3 — khung đọc, chưa có hành động.** `endpoints.ts`, `types.ts`, `api/keys.ts`, `api/use-admin-vendors.ts`, `api/use-admin-vendor-detail.ts`, `api/use-vendor-counts.ts`, cộng `adminVendors.json` hai locale với nhóm khoá của §10. Đổi `element` của route. Tới hết bước này màn hình đọc được và chưa ghi được gì — đó là chỗ dừng an toàn nhất để kiểm hợp đồng: nếu `.strict()` bắt lỗi param thì nó bắt ở đây, trước khi có ba modal chồng lên.

**Bước 4 — bảng.** `pages/admin-vendors-page.tsx` với mười cột của §5.2, bốn filter, `FilterChips`, `Pagination`, `ColumnVisibilityMenu`, và **sáu** trạng thái. Không `sort`, không `onSortChange`.

**Bước 5 — ba thẻ số.** `use-vendor-counts.ts` cộng ba `Card`. Tách khỏi bước 4 để nếu Q-V1 trả lời theo hướng "chưa cần", bỏ bước này là bỏ một commit, không phải mổ một trang.

**Bước 6 — panel chi tiết.** `components/vendor-detail-panel.tsx`, năm khối `DataList`, hai cảnh báo lệch dữ liệu của §5.4, logo/bìa chỉ-đọc, link ra storefront. Vẫn chưa có hành động ghi.

**Bước 7 — `FeaturedModal`.** Hành động ghi dễ nhất: đảo được, một bẫy duy nhất đã biết (§5.6). Làm nó trước để đường mutation + invalidate + toast được kiểm trên một hành động không nguy hiểm.

**Bước 8 — `OperationModal`.** Hành động nguy hiểm nhất: ba nhánh, hai nhịp cho `OFFLINE`, `MissingList` sáu điều kiện, map 409. Làm sau khi bước 7 đã chứng minh đường mutation chạy.

**Bước 9 — form hồ sơ.** Bốn ô, luật validate đổi theo `operationalStatus` (`profile-rules.ts`), body dựng bằng diff, `StickyFormBar`.

**Bước 10 — test.** Ba file, viết bằng Vitest + Testing Library theo tiền lệ `apps/web/test/compliance-queue-envelope.test.tsx` và `compliance-review-actions.test.tsx`:

| File                                                | Khẳng định gì                                                                                                                                                                                                                                                                                                                                           |
| :-------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/test/admin-vendors-list.test.tsx`         | (a) hook dịch `q`/`status`/`active`/`featured` thành `search`/`operationalStatus`/`isActive`/`isFeatured` và **không** gửi `vendor`; (b) hai cờ gửi dạng chuỗi `'true'`/`'false'`, và "Tất cả" thì **vắng khoá**; (c) `empty` và `no-results` render hai nội dung khác nhau; (d) không cột nào có affordance sắp xếp; (e) `getEnvelope` giữ được `meta` |
| `apps/web/test/admin-vendors-actions.test.tsx`      | (a) `FeaturedModal` gửi đủ hai khoá kể cả khi tắt; (b) `OperationModal` đòi nhịp xác nhận thứ hai trước khi gọi API với `OFFLINE`, và **không** đòi với `ONBOARDING`; (c) 409 hiện chuỗi locale chứ không chuỗi backend; (d) form hồ sơ chỉ gửi field đã đổi và không gửi gì khi không đổi; (e) mọi mutation thành công thì invalidate và hiện toast    |
| `apps/web/test/admin-vendors-profile-rules.test.ts` | Luật của `profile-rules.ts`: `READY_FOR_SALE` thì `description` rỗng và `provinceId` null bị chặn ở client; `ONBOARDING`/`OFFLINE` thì không. Đây là test đơn thuần hàm, không render gì                                                                                                                                                                |

Lưu ý quyền ghi: `apps/web/test/**` thuộc lane `qa` theo `docs/ai/00-orchestration.md` §2, nhưng rule 12 §I.1 và `plan/01-plan.md` §12 mục 11 đòi mỗi lane tự viết test của mình, và hai lane đợt hai đã ghi vào thư mục đó (`compliance-review-actions.test.tsx`, `status-page.test.tsx`). Lane này đi theo tiền lệ: **chỉ thêm file mới**, tên có tiền tố `admin-vendors-`, không sửa một dòng nào trong 25 file test đã có. Bảng sở hữu đang lệch thực tế ở điểm này — ghi ở §15 để điều phối sửa.

---

## 14. Câu hỏi còn mở

Bảy câu, tất cả thuộc rule 12 §D2, không agent nào được tự chốt. Mỗi câu có khuyến nghị kèm chứng cứ; khuyến nghị **không phải** quyết định.

### Q-V1. `/admin/vendors` có mandate nghiệp vụ nào, và v1 của nó là gì?

**Chứng cứ.** IA CỤM 3 có bảy màn, không màn nào là quản lý gian hàng (§2.1). `03_Product_Backlog.md` không có user story nào; US-8.1 nói về chế tài theo tỷ lệ hủy đơn, cần module `orders` chưa tồn tại. `04_API_Integration_Matrix.md` không nhắc tới gian hàng. Nguồn duy nhất đòi route là `nav.ts:112-119` cộng năm endpoint đã viết ở `admin-vendors.controller.ts`.

**Khuyến nghị.** Có mandate, nhưng là mandate **vận hành** chứ không phải IA, giống kết luận của DR-0011 cho `/admin/users`: năm endpoint đã tồn tại và không có bề mặt nào gọi chúng, nên hôm nay không ai bật/tắt được một gian hàng mà không mở Postman. Ship phạm vi §5 (một bảng, một panel, ba công tắc) và ghi rõ trong plan rằng màn 7 của IA — `Chế tài Người bán`, có tỷ lệ hủy đơn và nút "Tạm khóa gian hàng 7 ngày" — là một **màn khác**, mở khi có module `orders`, và nó sẽ **dùng lại** `PATCH /operation` của màn này chứ không thay thế.

**Chặn gì.** Không chặn thi công, nhưng quyết định phạm vi: nếu câu trả lời là "chưa cần", việc đúng là đặt `inSidebar: false` cho entry `/admin/vendors` như DR-0007 đã làm với `/vendor/orders`, và lane dừng.

### Q-V2. `operationalStatus = 'OFFLINE'` nghĩa là gì với storefront, và với đơn hàng đang chạy?

**Chứng cứ.** Với storefront thì đã rõ và đã chốt: `catalog_product_is_public` (`apps/api/drizzle/0006_storefront_access.sql:46`) đòi `v.is_active AND v.operational_status = 'READY_FOR_SALE' AND v.deleted_at IS NULL`, nên `OFFLINE` làm **toàn bộ** sản phẩm của gian hàng rụng khỏi mọi truy vấn công khai. `vendors_access_policy` nhánh `public` (`0000_spicy_phalanx.sql:96-98`) đòi `is_active = true`, nên gian hàng cũng rụng khỏi `GET /vendors` và `/vendors/:slug` nếu `isActive` bị tắt kèm. DR-0012 Q8 đã chốt: **không** đổi `products.status` khi khoá, storefront tự rụng.

Với đơn hàng đang chạy thì **không có nguồn nào trả lời**: không có module `orders`, không có bảng đơn, `01_Order_State_Machine.md` không nói gì về trạng thái gian hàng. Spec 8.3 chỉ nói "Ẩn toàn bộ sản phẩm trên sàn", tức nói về hiển thị, không nói về đơn đã nhận.

**Khuyến nghị.** Chốt rằng `OFFLINE` ở v1 là **một công tắc hiển thị, không phải một công tắc vận hành**: nó ẩn hàng, nó không huỷ đơn, không chặn gian hàng xác nhận đơn đã nhận. Lý do: Spec 8.3 nói "Ẩn", và một gian hàng bị tạm khoá vẫn phải giao nốt hàng khách đã trả tiền — tắt luôn đường giao là đẩy rủi ro sang khách, ngược hẳn mục đích của chế tài. Ghi quyết định đó ra, rồi nó thành một dòng trong nhịp xác nhận của §5.3; cho tới lúc đó, nhịp xác nhận để `TODO(vendor-offline-orders)` và **không** hứa gì về đơn.

**Chặn gì.** Chặn câu chữ của nhịp xác nhận `OperationModal`, và chặn cả quyết định có nên hiện một cảnh báo "gian hàng này còn N đơn đang chạy" (không làm được ở v1 — không có endpoint).

### Q-V3. `isActive = false` và `operationalStatus = 'OFFLINE'` là hai công tắc hay một?

**Chứng cứ.** Về mặt dữ liệu chúng là **hai cột độc lập**: `vendors.is_active` (boolean, default `false`) và `vendors.operational_status` (text, default `'ONBOARDING'`, CHECK ba giá trị). `UpdateVendorOperationDto` nhận cả hai trong một body, `operationalStatus` bắt buộc và `isActive` optional — tức backend coi `isActive` là một thứ **đi kèm** việc đổi trạng thái, không phải một công tắc riêng.

Về mặt hệ quả chúng **gần như trùng nhau**: `catalog_product_is_public` đòi cả `is_active` và `operational_status = 'READY_FOR_SALE'`, nên tắt cái nào cũng làm hàng rụng. Chúng **chỉ khác nhau một chỗ**: nhánh `public` của `vendors_access_policy` chỉ xét `is_active`, nên `is_active = false` làm **cả trang gian hàng** biến mất (`/vendors/:slug` trả 404), còn `operational_status = 'OFFLINE'` một mình thì trang gian hàng **vẫn còn**, chỉ không còn hàng.

Thêm một dữ kiện: `updateOperation` khi đích là `READY_FOR_SALE` đòi `dto.isActive ?? vendor.isActive` phải `true` (`vendors.service.ts:190`) — tức không thể `READY_FOR_SALE` mà `isActive = false`. Nên trong bốn tổ hợp, chỉ ba tổ hợp đạt được.

**Khuyến nghị.** Chốt rằng chúng là **hai công tắc với hai nghĩa khác nhau**, và nói ra nghĩa đó:

- `operationalStatus` = gian hàng có đang bán hay không. Đây là công tắc vận hành hằng ngày, đảo được, và là chỗ chế tài của Spec 8.3 sẽ ghi vào.
- `isActive` = gian hàng có tồn tại trên sàn hay không. Đây là công tắc nặng hơn, làm cả storefront biến mất, dùng cho trường hợp một gian hàng bị đình chỉ hoàn toàn hoặc khai sai.

Và giao diện phản ánh đúng hai nghĩa đó: `Select` trạng thái là control chính, `CheckboxField` `isActive` nằm dưới một nhãn nói rõ "ẩn hoàn toàn gian hàng khỏi sàn". **Không** gộp thành một nút "Khoá gian hàng".

**Phương án đã cân nhắc và không khuyến nghị:** coi chúng là một, tức UI chỉ có một `Select` và tự suy ra `isActive` (`READY_FOR_SALE → true`, hai cái còn lại `→ false`). Nó gọn hơn, và nó **sai** ở đúng một chỗ quan trọng: nó biến mọi lần tạm tắt bán thành một lần xoá gian hàng khỏi sàn, nên khách đang giữ link trang gian hàng sẽ gặp 404 thay vì một trang nói "hiện chưa có hàng". Với một HTX đang được tỉnh quảng bá, đó là khác biệt lớn.

**Chặn gì.** Chặn hình dạng `OperationModal` (§5.3) — một `Select` hay một `Select` cộng một checkbox — và chặn cả cột 3 của bảng có tồn tại hay không.

### Q-V4. Tạm khoá 07 ngày của Spec 8.3 lưu ở đâu, khi enum không có `SUSPENDED`?

**Chứng cứ.** Spec 8.3 đòi: tỷ lệ hủy vượt 10% thì "Tự động **Tạm khóa gian hàng vi phạm (Ẩn toàn bộ sản phẩm trên sàn) trong vòng 07 ngày**", hạ bậc trên bản đồ tỉnh thành, và "sau tối thiểu 07 ngày, gian hàng chỉ được mở bán lại khi cán bộ thẩm định xác nhận gỡ khóa". US-8.1 nhắc lại. IA màn 7 có nút "[Tạm khóa gian hàng 7 ngày]".

Hiện trạng: `VENDOR_OPERATIONAL_STATUSES` có ba giá trị, không có `SUSPENDED`; CHECK `ck_vendors_operational_status` cũng ba. **Không có cột nào** lưu hạn khoá, lý do khoá, hay ai khoá. Không có job nền nào. DR-0012 Q8 đã chốt: v1 **không** thêm giá trị `SUSPENDED`, và lý do ghi ở đó là "phân biệt tự tắt với bị phạt là một giá trị enum mới, tức một migration cho một nhu cầu chưa ai nêu".

Nhu cầu nay **đã có người nêu** — chính Spec 8.3, và chính việc `/admin/vendors` tồn tại. Nên câu hỏi đáng mở lại, nhưng ở phạm vi hẹp hơn.

**Khuyến nghị.** Giữ nguyên DR-0012 Q8 ở v1 — **không** thêm `SUSPENDED`, **không** thêm cột hạn khoá — vì ba lý do đo được: (a) cái tính ra con số 10% là module `orders`, chưa tồn tại, nên không có gì kích hoạt chế tài; (b) không có job nền nào để gỡ khoá sau 7 ngày, và Spec còn đòi cán bộ xác nhận mới gỡ, tức hẹn giờ chỉ là điều kiện **sớm nhất**, không phải điều kiện gỡ; (c) ba thứ đó là một lane riêng (`orders` + chế tài), không phải một phần của một màn frontend.

Việc đúng ở v1: `OFFLINE` là chỗ ghi mọi lần tắt bán, dù vì chế tài hay vì gian hàng tự nghỉ, và màn này **không** nói chữ "tạm khoá 7 ngày" ở đâu cả — nói là hứa một thứ không có. Ghi một dòng nợ vào `LANES.md` §4: "Chế tài 8.3 cần `SUSPENDED` + `suspended_until` + lý do + người khoá; chờ module `orders`".

**Chặn gì.** Không chặn thi công. Nhưng nếu người chốt muốn `SUSPENDED` vào v1 thì nó là một migration của lane `contract` cộng một giá trị enum cộng ba cột, và lane `admin-vendors` chuyển sang trạng thái `Chặn bởi contract`.

### Q-V5. Có xoá gian hàng không, và xoá là `deletedAt` hay là không bao giờ?

**Chứng cứ.** `vendors.deleted_at` tồn tại (`schema/vendors.ts`), có index phần `idx_vendors_deleted_at WHERE deleted_at IS NULL`, và `findAllForAdmin` lọc `isNull(vendors.deletedAt)` (`vendors.repository.ts:175`). Nhưng **không endpoint nào ghi nó** — năm endpoint admin không có `DELETE`, và không service nào đặt `deletedAt` trên `vendors`. `logoAssetId` và `coverAssetId` tham chiếu `media_assets` với `onDelete: 'restrict'`, nên xoá cứng một gian hàng có logo là một lỗi khoá ngoại.

Thêm: một gian hàng là gốc của mọi quyết định cách ly (comment ở `schema/vendors.ts:20-23`: "the value of `app.vendor_id` in an RLS policy is one of these ids"). Xoá nó là làm mồ côi sản phẩm, đơn, payout, membership, voucher, bộ sưu tập.

**Khuyến nghị.** **Không** có hành động xoá trên màn này, và không ở v1 nào trước khi có chính sách lưu trữ. Giống DR-0011 Q-U4 cho người dùng: vô hiệu là `isActive = false`, không có endpoint xoá, `deletedAt` chờ một chính sách. Lý do thêm ở đây: một HTX là một pháp nhân có hồ sơ đã được phê duyệt, có hợp đồng, có nghĩa vụ thuế theo Spec 6.x — "xoá" nó khỏi hệ thống là một quyết định pháp lý, không phải một nút trên bảng.

**Chặn gì.** Không chặn. Nhưng nếu câu trả lời là "có", thì nó cần một endpoint mới ở lane sở hữu `modules/vendors` (hiện không có lane nào — xem §15), nên lane `admin-vendors` không thể làm phần frontend của nó.

### Q-V6. Quản trị sàn có được đổi logo và ảnh bìa của gian hàng không?

**Chứng cứ.** `UpdateVendorProfileSchema` **có** `logoAssetId` và `coverAssetId`, nullable optional, nên backend cho. Endpoint upload admin tồn tại: `POST /api/v1/admin/media/uploads` và `POST /api/v1/admin/media/{id}/confirmation`. Nhưng `media.requirePublicImages` (`vendors.service.ts:165`) đòi asset ở `visibility = 'PUBLIC'` và `status = 'PUBLISHED'`, và module `media` **không thuộc cột `Sở hữu` của lane nào** (`docs/ai/00-orchestration.md` §2) — đúng lý do DR-0012 đã dùng để để upload ảnh sản phẩm ra ngoài phạm vi lane `vendor-catalog` (`PUT /vendor/products/:id/images` khai trong plan nhưng không bật).

Và về nghiệp vụ: Spec 1.3 đặt logo/bìa vào tay **chủ nhiệm HTX** ("Cập nhật thông tin nhận diện: Tên giao dịch của HTX, logo, ảnh bìa, số hotline"), không vào tay quản trị sàn. Quản trị sàn sửa ảnh của một HTX là một hành động cần lý do.

**Khuyến nghị.** **Không** ở v1. Panel hiển thị logo/bìa chỉ-đọc (§5.5), và lý do nói rõ trong locale: nhận diện gian hàng do HTX tự quản (Spec 1.3). Hai field vẫn ở trong hợp đồng, nên mở sau là thêm một ô, không phải đổi DTO. Ghi nợ: "đổi logo/bìa trên bề mặt admin cần một đường upload ba nhịp; module `media` chưa có chủ".

**Chặn gì.** Chặn phạm vi form §5.5 — bốn ô hay sáu ô. Nếu câu trả lời là "có", lane thành `Chặn bởi` một chủ cho module `media`, và bước 9 của §13 to lên đáng kể.

### Q-V7. Ai được feature một gian hàng, theo tiêu chí gì?

**Chứng cứ.** `PATCH /admin/vendors/:id/featured` gác bằng `can('manage','all')`, tức chỉ `PLATFORM_ADMIN`. Kỹ thuật thì rõ. Nghiệp vụ thì **không có nguồn nào**: Spec không có mục nào về gian hàng tiêu biểu; bảng RACI không có dòng nào; IA CỤM 3 không có màn nào; `03_Product_Backlog.md` không có story nào. Thứ duy nhất tồn tại là hệ quả: `findPublicVendors` (`vendors.repository.ts:89`) cho gian hàng `isFeatured` xuất hiện công khai chỉ khi nó có ít nhất một sản phẩm công khai, và `idx_vendors_featured` sắp theo `featuredSortOrder, id`.

Nghĩa là "tiêu biểu" là một vị trí quảng bá trên trang chủ, phân bổ bằng tay, không có tiêu chí viết ra. Với một sàn do tỉnh bảo trợ, ai được lên trang chủ là một câu hỏi có hệ quả thật.

**Khuyến nghị.** Hai phần. Phần kỹ thuật: giữ đúng `PLATFORM_ADMIN`, không nới, không thêm vai mới — hợp đồng đang đúng. Phần nghiệp vụ: **cần người viết ra tiêu chí**, và cho tới khi có, màn này làm hai việc để không im lặng: (a) `FeaturedModal` in điều kiện kỹ thuật đã biết ("gian hàng chưa có sản phẩm công khai thì bật tiêu biểu vẫn không hiện trên trang chủ"); (b) cột `isFeatured` và `featuredSortOrder` hiện trên bảng và lọc được, nên ai cũng xem được danh sách hiện tại gồm những ai. Minh bạch danh sách là thứ thay thế rẻ nhất cho một tiêu chí chưa có.

**Không khuyến nghị:** thêm một ô "lý do" vào `FeaturedModal`. Nó không có chỗ lưu — `UpdateVendorFeaturedSchema` là `.strict()` hai khoá, và `repo.audit` chỉ ghi `action`, không ghi `reason`. Một ô nhập không được lưu là tệ hơn không có ô.

**Chặn gì.** Không chặn thi công.

---

## 15. Lệch với `docs/ai/00-orchestration.md`, ghi lại để điều phối sửa

Sáu chỗ. Không chỗ nào do lane này sửa — `docs/ai/` thuộc agent điều phối.

1. **§10 "Điểm khởi đầu khảo sát" đúng cả hai dòng, và đủ.** Đã xác minh: `admin-vendors.controller.ts` có đúng năm endpoint, `dto/update-vendor-operation.dto.ts` đúng như mô tả (`{ operationalStatus, isActive? }`). Khác với hai lane kia, lane này **không** có phụ thuộc backend nào: cả năm path đã có trong `openapi.json`, cả năm schema đã có trong `components.schemas`, không thiếu decorator `*.openapi.ts` nào. Điều phối có thể xoá dòng "nếu một schema admin vendor chưa có trong `openapi.json` thì nói rõ" khỏi brief của lane — câu trả lời là **có đủ**.

2. **Một blocker mà §2 không thấy: `apiClient` thiếu `patch`** (§2.2). `apps/web/src/lib/http/**` không nằm trong cột `Sở hữu` của lane nào và không có trong bảng file hội tụ của rule 12 §E2, trong khi cả ba hành động của lane này và ít nhất hai hành động của lane `admin-users` (DR-0011: `PATCH /admin/users/:id/status`, `PATCH .../role`) đều cần nó. Đây là một file hội tụ chưa được khai là file hội tụ. Khuyến nghị: thêm `apps/web/src/lib/http/**` vào bảng §6 và vào rule 12 §E2 với chủ là `ui-foundation`.

3. **§2 cột `Sở hữu` của lane `admin-vendors` thiếu hai thứ lane chắc chắn cần:** `apps/web/src/lib/i18n/index.ts` (bốn dòng, §2.3) và ba file test mới trong `apps/web/test/**` (§13 bước 10). Thứ nhất đã có tiền lệ xử lý (DR-0012 Q15). Thứ hai là cùng vấn đề mà `plan/04-admin-users.md` §15 mục 2 đã nêu: bảng sở hữu đặt `apps/web/test/**` cho lane `qa`, nhưng `vendor` và `admin` đều đã ghi vào đó, và rule 12 §I.1 đòi mỗi lane tự viết test. Cần một quyết định về quyền ghi, không phải một ngoại lệ thứ ba.

4. **§5 "Thứ tự merge" mục 6 nói `admin-vendors` là "frontend thuần, merge lúc nào cũng được" — đúng, với một điều kiện chưa ghi.** Lane này phải merge **sau** `vendor-catalog` và `admin-users` **nếu** cả ba cùng ghi bốn dòng vào `lib/i18n/index.ts`, vì ba lần chèn vào cùng một khối `resources` là ba conflict. Thứ tự hiện tại đã đúng; cần ghi thêm lý do để không ai đổi.

5. **Một món nợ phát hiện trên đường khảo sát, ngoài phạm vi lane:** `findAllForAdmin` tính `publishedProductCount` và `fiveStarProductCount` bằng hai subquery tương quan cho **mỗi dòng** (`vendors.repository.ts:198-199`), nhưng `toAdminVendorDetail` không map chúng (§6.6). Tức mỗi lần tải danh sách quản trị, Postgres chạy hai subquery trên `products` cho mỗi gian hàng rồi kết quả bị bỏ. Thuộc lane sở hữu `apps/api/src/modules/vendors/**` — xem mục 6.

6. **`apps/api/src/modules/vendors/**` không thuộc cột `Sở hữu` của lane nào.** `docs/ai/00-orchestration.md` §6 phân `vendor-applications` cho `contract`, `products` cho `vendor-catalog`, `users` cho `admin-users` — và không nói gì về `vendors`, dù đó là module chứa cả năm endpoint mà lane `admin-vendors` gọi. Hệ quả: ba món ở trên (mapper bỏ hai field, `runAsAdmin(userId, …)` ở năm chỗ theo `plan/04-admin-users.md` §2.5, `operationalStatus` là `z.string()` thay vì enum theo §6.4) không có ai nhận. Khuyến nghị: giao `apps/api/src/modules/vendors/**` cho lane `contract`, vì nó đã sở hữu `apps/api/**` ở mức rộng và đã sở hữu `vendor-applications`, tức module sinh ra các gian hàng này.
