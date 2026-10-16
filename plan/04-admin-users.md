# OCOPify — `/admin/users`: module backend mới và màn quản trị người dùng

> **Phạm vi:** route `/admin/users` trên bề mặt quản trị sàn, cộng một module backend **chưa tồn tại** là `apps/api/src/modules/users/`. Lane `admin-users` theo `docs/ai/00-orchestration.md` §2.
>
> **Sở hữu file:** `apps/api/src/modules/users/**`, `apps/web/src/features/admin-users/**`, `apps/web/src/lib/i18n/locales/{vi,en}/adminUsers.json`.
>
> **Nguồn hợp đồng:** `apps/api/src/core/database/schema/users.ts`, `schema/audit-logs.ts`, `schema/vendor-memberships.ts`, `packages/shared-types/src/auth/ability.ts`, policy `users_access_policy` tại `apps/api/drizzle/0000_spicy_phalanx.sql:112`.
>
> **Nguồn nghiệp vụ:** `docs/business-docs/OCOPify_Functional_Specification.md` §1.2, `handover_docs/03_Product_Backlog.md`, `handover_docs/06_Information_Architecture_Screens.md` CỤM 3. Cả ba nguồn này **không** mô tả màn quản lý người dùng — xem §1 nguyên tắc thứ nhất và §14 câu hỏi Q-U7.
>
> **Quy ước:** `docs/rules/02-backend-nestjs.md`, `03-database-drizzle.md`, `06-api-design.md`, `07-security.md`, `11-ui-design-system.md`, `12-ai-agent-protocol.md`. Nơi nào tài liệu này mâu thuẫn với chúng thì chúng thắng.
>
> **Pha:** đây là đầu ra pha A (`docs/ai/00-orchestration.md` §10). Pha B không bắt đầu trước khi người đọc chốt §14.

---

## 1. Năm nguyên tắc

**Màn hình này chưa có mandate nghiệp vụ, nên nửa đọc đi trước nửa ghi.** `06_Information_Architecture_Screens.md` CỤM 3 liệt kê bảy màn quản trị sàn — Tổng quan, Thẩm định hồ sơ, Kiểm duyệt sản phẩm, Tranh chấp, Đối soát, Báo cáo thuế, Chế tài người bán — và **không có** màn quản lý người dùng. `03_Product_Backlog.md` không có user story nào thuộc loại đó trong cả tám epic. Nguồn duy nhất đòi `/admin/users` là `apps/web/src/app/navigation/nav.ts:125`, tức là code; và rule 12 §A2 nói code không phải nghiệp vụ đúng. Hệ quả cho pha B: dựng danh sách và chi tiết (đọc) được ngay, vì cán bộ thẩm định cần trả lời "tài khoản này là ai" khi xem một hồ sơ HTX; mọi hành động ghi chờ §14.

**`users.role` không phải nguồn quyền thật.** Quyền của một thành viên gian hàng được tính từ `vendor_memberships`, không từ cột `role`: `AuthorizationContextService.resolveUserContext` (`apps/api/src/core/auth/authorization-context.service.ts:35-41`) chỉ đọc `vendorMemberships` với `status = 'ACTIVE'`, và `defineAbilityFor` (`packages/shared-types/src/auth/ability.ts:70-91`) mở quyền gian hàng chỉ khi có `activeVendorId` và `activeVendorRole` lấy từ đó. Đặt `users.role = 'VENDOR_ADMIN'` mà không có dòng membership ACTIVE sinh ra một tài khoản nói mình là quản trị gian hàng nhưng CASL không mở cho nó cái gì. Màn này không được phép tạo ra trạng thái đó.

**Đổi role là đổi hai cột cùng lúc, không phải một.** `ck_users_vendor_role` tại `apps/api/src/core/database/schema/users.ts:36-39` cưỡng chế `(role IN ('VENDOR_ADMIN','VENDOR_STAFF')) = (vendor_id IS NOT NULL)`. Một `PATCH` chỉ gửi `role` sẽ vi phạm CHECK ở nửa các trường hợp và trả về lỗi Postgres thô. Mọi câu `UPDATE` đổi role phải set `role` và `vendor_id` trong **cùng một** statement, và service phải chặn trước khi tới DB để người dùng nhận lỗi đọc được chứ không nhận 500.

**Email và số điện thoại là dữ liệu cá nhân, mặc định là che.** Không có cột nào trên bảng `users` được phép đi ra ngoài theo kiểu "chọn tất cả rồi xoá bớt field". Mapper dựng theo whitelist, đúng cách `toPublicUser` (`apps/api/src/modules/auth/user-directory.service.ts:186-200`) đang làm và với đúng lý do ghi trong comment ở đó: một cột thêm vào sang năm sẽ rò theo mặc định. `passwordHash` không bao giờ rời tầng repository. Chi tiết §8.

**Không có migration nào cần cho lane này.** Đã đọc `users_access_policy` (`apps/api/drizzle/0000_spicy_phalanx.sql:112-134`): policy là `FOR ALL`, và nhánh `current_setting('app.access_mode', true) = 'admin'` có mặt ở **cả** `USING` và `WITH CHECK`. Nghĩa là một transaction mở bằng `TransactionManager.runAsAdmin` đọc và ghi được mọi dòng `users`. `audit_logs_access_policy` (`:143-161`) cũng vậy. Lane này không xin migration của lane `contract` — xem §2 món 4 để biết hai thứ _có_ phải xin.

---

## 2. Nợ kỹ thuật và phụ thuộc — làm trước, không làm song song

Năm món. Bốn món đầu là phụ thuộc sang lane khác; món 5 là một lỗi phát hiện trên đường khảo sát.

### 2.1. Module `users` không tồn tại (đây là phần việc, không phải nợ)

`apps/api/src/modules/` hiện có `auth`, `vendors`, `vendor-applications`, `products`, `catalog`, `contents`, `promotions`, `media`, `browsing-sessions` — **không có** `users`. Đường duy nhất chạm tới bảng `users` hôm nay là `AuthRepository` (`apps/api/src/modules/auth/auth.repository.ts`) qua `UserDirectory` (`apps/api/src/modules/auth/user-directory.service.ts`). Cả hai thuộc luồng xác thực, không thuộc quản trị.

Lane này **không** sửa `auth`. Nó viết một module thứ hai đọc cùng bảng, với repository riêng, và **gọi lại** `auth` ở đúng hai chỗ mà việc tự viết là nhân bản bảo mật:

| Việc                      | Dùng lại gì                                                                                           |
| :------------------------ | :---------------------------------------------------------------------------------------------------- |
| Băm mật khẩu              | `CredentialsService.hash` (`credentials.service.ts:33`). Không bao giờ gọi `argon2` trực tiếp         |
| Thu hồi mọi phiên         | `AuthRepository.revokeAllForUser` (`auth.repository.ts:136`) qua `SessionService`, không viết câu mới |
| Gửi mail đặt lại mật khẩu | `AuthService.forgotPassword` (`auth.service.ts:140`)                                                  |

Import `AuthModule` là hợp lệ và không vi phạm rule 12 §E1 — §E1 cấm **sửa** file lane khác, không cấm gọi. Nếu hoá ra ba thứ trên chưa export qua `auth/index.ts`, đó là một yêu cầu gửi lane `contract`, không phải một lần tự mở file auth ra sửa.

### 2.2. Phụ thuộc D1 — đăng ký namespace i18n nằm ngoài cột `Sở hữu` (BLOCKER của phần frontend)

`apps/web/src/lib/i18n/index.ts` khai cứng từng namespace: hai dòng `import` và hai dòng trong registry `vi`/`en` cho mỗi file (xem `compliance` ở `:6`, `:14`, `:27`, `:37`). File `adminUsers.json` tự nó không được i18next nhìn thấy nếu không sửa file đó.

`docs/ai/00-orchestration.md` §2 cho lane này sở hữu `locale adminUsers.json`, và rule 12 §E2 chỉ nói tới `apps/web/src/lib/i18n/locales/**`. `lib/i18n/index.ts` nằm **ngoài** `locales/` và không thuộc cột `Sở hữu` của lane nào. Ba lane đợt ba đều cần nó, mỗi lane bốn dòng.

**Khuyến nghị:** lane `ui-foundation` (đang rảnh — `docs/ai/LANES.md` §2) đăng ký sẵn cả ba namespace `vendorCatalog`, `adminVendors`, `adminUsers` trỏ vào ba file JSON rỗng `{}`, giống cách nó đã khai sẵn ba route trong `router.tsx` theo DR-0007. Sau đó mỗi lane chỉ điền ruột file của mình và không ai chạm file hội tụ. Phương án thay thế — mỗi lane tự sửa bốn dòng — là một conflict ba chiều chắc chắn trên một file 40 dòng.

### 2.3. Phụ thuộc D2 — schema validate dùng chung thuộc lane `contract`

`packages/shared-types/**` do lane `contract` sở hữu (rule 12 §E2). Hai luật dưới đây tồn tại ở cả backend và form web, nên theo `plan/01-plan.md` §6 chúng phải nằm một chỗ:

- enum role cho Select và cho DTO — **đã có**, là `USER_ROLES` tại `packages/shared-types/src/auth/ability.ts:30`. Không cần xin gì.
- `reason` của mọi hành động ghi: tối thiểu 5 ký tự, cùng luật với `RejectModal`/`RevisionModal`.
- tập chuyển role hợp lệ (phụ thuộc câu trả lời Q-U2).

**Khuyến nghị:** xin lane `contract` thêm `packages/shared-types/src/domain/admin-user.schema.ts` với ba export `queryAdminUsersSchema`, `updateUserStatusSchema`, `updateUserRoleSchema`, rồi API bọc bằng `createZodDto` và web dùng làm resolver. Nội dung cụ thể ghi ở §6 để lane `contract` không phải suy luận lại.

**Phương án lùi, nếu `contract` chưa rảnh:** giữ schema cục bộ trong `apps/api/src/modules/users/dto/*.ts` theo đúng tiền lệ `apps/api/src/modules/vendors/dto/update-vendor-operation.dto.ts` (11 dòng, `createZodDto(z.object(...).strict())`) và `dto/query-vendors.dto.ts:19-35` cho DTO phân trang. Chấp nhận luật `min(5)` của `reason` tồn tại hai nơi, và ghi điều đó vào một Decision Record thay vì để nó im lặng. Không được dùng phương án lùi cho tập chuyển role: đó là luật nghiệp vụ, nó phải có một chỗ duy nhất.

### 2.4. Phụ thuộc D3 — hai thứ _có thể_ phải xin lane `contract`, cả hai đều không chặn

Không món nào là migration bắt buộc. Ghi lại để pha B không tự sinh migration (orchestration §4: chỉ lane `contract` chạy `just db-generate`).

| Thứ                                          | Trạng thái                                                                                                                                                                                                                                                                  |
| :------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| RLS policy cho `users`                       | **Không cần migration.** `admin` có ở cả `USING` và `WITH CHECK` của `users_access_policy` (`0000_spicy_phalanx.sql:112-134`). Lane này chỉ cần `runAsAdmin` với một `reason` thật                                                                                          |
| RLS policy cho `audit_logs`                  | **Không cần migration.** Cùng hình dạng, `:143-161`                                                                                                                                                                                                                         |
| Index cho lọc `role` và sắp xếp `created_at` | **Chưa cần.** `users` có `uq_users_email` và `idx_users_vendor_id` (`users.ts:40`). Rule 03 §E2 đòi `EXPLAIN ANALYZE` kèm PR, và bảng chưa có đủ dòng để đo. Nếu danh sách sắp xếp server-side theo `created_at DESC` và bảng vượt ~50k dòng thì xin `idx_users_created_at` |
| Nhánh `customer` trong `users_access_policy` | **Không xin.** Một người dùng tự đọc dòng của mình là việc của `/auth/me`, và đường đó đã chạy ở `admin` mode (`user-directory.service.ts:50-53`). Thêm nhánh `customer` là mở rộng bề mặt không ai cần                                                                     |

### 2.5. `runAsAdmin` đang bị gọi với `userId` ở chỗ cần `reason` — lỗi của module khác, đừng copy

`TransactionManager.runAsAdmin(reason, fn)` (`apps/api/src/core/database/transaction.manager.ts:102`) nhận một chuỗi **lý do**, và `run` ghi nó ra log cảnh báo `Executing cross-vendor operation` (`:46-48`). Nhưng `apps/api/src/modules/vendors/vendors.service.ts:105`, `:125`, `:141`, `:183`, `:222` đều gọi `this.txManager.runAsAdmin(userId, ...)`. Hậu quả: mọi dòng log vận hành cross-vendor của module `vendors` có `reason` là một UUID, tức là tầng log duy nhất nói cho người vận hành biết **vì sao** một truy vấn bỏ qua cách ly gian hàng đã mất nghĩa.

Lane này **không** sửa `modules/vendors` (không thuộc cột `Sở hữu`). Hai việc: module mới truyền `reason` dạng chuỗi nghĩa (`'admin-users:list'`, `'admin-users:update-role'`), và pha B ghi một dòng vào `docs/ai/LANES.md` §4 để lane `contract` nhận món nợ này.

---

## 3. Route

Không thêm route mới. `apps/web/src/app/router.tsx:133` **đã** đăng ký `/admin/users` trỏ vào `UnderConstruction`, bên trong một `RouteGuard` bọc `AppLayout` (`:112-118`). Pha B đổi đúng một thứ: `element={<UnderConstruction />}` thành `element={<AdminUsersPage />}` cộng một dòng `lazy()` ở đầu file. Đó là toàn bộ phần chạm vào file hội tụ, và DR-0007 đã cho phép trước.

| Route          | Màn hình                              | Điều kiện                                            |
| :------------- | :------------------------------------ | :--------------------------------------------------- |
| `/admin/users` | Danh sách người dùng + panel chi tiết | `guardFor('/admin/users')` → `can('manage', 'User')` |

**Không tạo route `/admin/users/:id`.** Chi tiết mở trong `SidePanel` (đã có trong `shared/ui/index.ts`), không phải một trang riêng. Hai lý do, và lý do thứ hai mới là lý do thật: cán bộ đang quét danh sách để đối chiếu một hồ sơ HTX, mở một trang mới là mất ngữ cảnh danh sách; và một route `/:id` mời người ta đặt định danh người dùng vào đường dẫn, mà §8 cấm đúng điều đó ở dạng mạnh hơn (uuid thì được, email thì không, và một route theo `:id` sớm muộn có người muốn đổi sang `:email`).

**Guard phải là `manage`, không được đổi sang `read`.** `nav.ts:128` khai `can: { action: 'manage', subject: 'User' }`. Đây không phải lựa chọn tuỳ ý: `defineAbilityFor` cho thành viên gian hàng đúng một rule về `User` là `can('read', 'User', { vendorId })` (`ability.ts:82`), và CASL **bỏ qua điều kiện** khi câu hỏi chỉ có tên kiểu mà không có instance — đây là cạm bẫy mà `docs/rules/07-security.md` §B2 gọi là nghiêm trọng nhất của CASL. Nghĩa là `ability.can('read','User')` trả `true` cho **mọi** nhân viên gian hàng có membership ACTIVE. Đổi nav entry sang `read` là mở sidebar và mở route cho mọi `VENDOR_STAFF` của mọi HTX. Với `manage` thì chỉ `PLATFORM_ADMIN` qua được, vì nhánh `can('manage','all')` ở `ability.ts:57` là nhánh duy nhất phủ động từ đó.

Và `RouteGuard` chỉ là UX (rule 07 §B4). Chốt chặn thật là `PoliciesGuard` ở §5 và RLS ở §8.

---

## 4. Primitive cần

**Không cần primitive mới.** `apps/web/src/shared/ui/index.ts` có 61 primitive, 0 vi phạm `lint-ui`, và màn này dùng được hết bằng thứ đã có:

| Việc trên màn hình             | Primitive                                                                                               |
| :----------------------------- | :------------------------------------------------------------------------------------------------------ |
| Bảng, đủ sáu trạng thái        | `DataTable`, `SkeletonTable`, `EmptyState`, `ErrorState` (`shared/ui/table/index.ts`)                   |
| Ô trong bảng                   | `IdentityCell`, `TextCell`, `BooleanCell`, `DateTimeCell`, `BadgeGroupCell`, `ActionsCell`, `EmptyCell` |
| Thanh công cụ, chip lọc, trang | `TableToolbar`, `FilterChips`, `Pagination`, `ColumnVisibilityMenu`, `useColumnVisibility`              |
| Tiêu đề trang                  | `PageHeader`                                                                                            |
| Lọc theo role / trạng thái     | `Select`                                                                                                |
| Nhãn role, nhãn trạng thái     | `Badge`, `StatusChip`                                                                                   |
| Panel chi tiết                 | `SidePanel`, và `DataList` cho khối `<dl>` thuộc tính                                                   |
| Hành động có xác nhận          | `ConfirmDialog`; `Dialog` + `Textarea` khi cần nhập `reason`                                            |
| Ẩn / vô hiệu nút theo quyền    | `CanAction` (có `mode: 'hide' \| 'disable'`)                                                            |

Một thứ **không** dựng thành primitive: ô "bấm để xem số điện thoại đầy đủ". Nó trông như một primitive, nhưng quyết định _được phép tiết lộ gì cho ai và có ghi audit hay không_ là nghiệp vụ, và rule 04 §A4 với rule 12 §D1 điều kiện 3 cấm prop nghiệp vụ trên primitive. Dựng nó là `features/admin-users/components/revealable-phone.tsx`, gọi mutation riêng, và để `shared/ui` không biết "số điện thoại" là gì.

Một thứ **không** đặt vào `entities/`: nhãn role. `entities/user/**` không thuộc cột `Sở hữu` của lane này, nên `UserRoleBadge` nằm trong `features/admin-users/components/`. Nếu sau này `admin-vendors` cũng cần nó, lúc đó mới nâng lên `entities/user/` bằng một DR, không phải nâng trước.

---

## 5. Màn hình và hợp đồng backend

### 5.1. Module backend — file pha B tạo

```
apps/api/src/modules/users/
  users.module.ts
  admin-users.controller.ts
  users.service.ts
  users.repository.ts
  user.mapper.ts
  users.openapi.ts
  dto/
    index.ts
    query-admin-users.dto.ts
    update-user-status.dto.ts
    update-user-role.dto.ts
  __tests__/
    users.service.spec.ts
    user.mapper.spec.ts
  index.ts
```

Controller dựng theo đúng khuôn `apps/api/src/modules/vendors/admin-vendors.controller.ts:34-39`:

```
@ApiAdminUsers()
@UseGuards(PoliciesGuard)
@CheckPolicies((ability) => ability.can('manage', 'all'))
@Controller({ path: 'admin/users', version: '1' })
```

`can('manage','all')` chứ không phải `can('manage','User')`, vì đó là tiền lệ của cả hai controller admin đang chạy và vì nó là nhánh duy nhất không dính cạm bẫy §B2 của CASL. Repository **không** export qua `index.ts` (rule 02 §F2).

### 5.2. Bảng endpoint

Cột `Chốt chặn` nói rõ ba lớp của rule 07 §B1 đều có mặt. Cột `Audit` theo rule 07 §E4.

| #   | Method + path                                 | Guard                          | DTO                   | `txManager`                                                   | Audit log                                                                  | Trạng thái                                 |
| --- | :-------------------------------------------- | :----------------------------- | :-------------------- | :------------------------------------------------------------ | :------------------------------------------------------------------------- | :----------------------------------------- |
| 1   | `GET /api/v1/admin/users`                     | `PoliciesGuard` + `manage all` | `QueryAdminUsersDto`  | `runAsAdmin('admin-users:list')`                              | không (đọc danh sách, đã che PII)                                          | **Pha B làm**                              |
| 2   | `GET /api/v1/admin/users/:id`                 | `PoliciesGuard` + `manage all` | `ParseUUIDPipe`       | `runAsAdmin('admin-users:detail')`                            | không                                                                      | **Pha B làm**                              |
| 3   | `PATCH /api/v1/admin/users/:id/status`        | `PoliciesGuard` + `manage all` | `UpdateUserStatusDto` | `runAsAdmin('admin-users:update-status')`                     | `USER_STATUS_UPDATED`, before/after `{ isActive }`, `resourceType: 'User'` | **Pha B làm**, chờ Q-U4 xác nhận ngữ nghĩa |
| 4   | `POST /api/v1/admin/users/:id/reveal-phone`   | `PoliciesGuard` + `manage all` | không có body         | `runAsAdmin('admin-users:reveal-phone')`                      | `USER_PHONE_REVEALED`, before/after `null`, `resourceId: <uuid>`           | Chờ Q-U5                                   |
| 5   | `PATCH /api/v1/admin/users/:id/role`          | `PoliciesGuard` + `manage all` | `UpdateUserRoleDto`   | `runAsAdmin('admin-users:update-role')`                       | `USER_ROLE_UPDATED`, before/after `{ role, vendorId }`                     | Chờ Q-U2 và Q-U6                           |
| 6   | `POST /api/v1/admin/users/:id/password-reset` | `PoliciesGuard` + `manage all` | không có body         | không mở transaction riêng — gọi `AuthService.forgotPassword` | `USER_PASSWORD_RESET_TRIGGERED`, before/after `null`                       | Chờ Q-U3                                   |
| 7   | `POST /api/v1/admin/users`                    | `PoliciesGuard` + `manage all` | `CreateUserDto`       | `runAsAdmin('admin-users:create')`                            | `USER_CREATED`, after `{ role, vendorId, isActive }`, không có email       | Chờ Q-U1 — **khuyến nghị không làm**       |
| 8   | `DELETE /api/v1/admin/users/:id`              | `PoliciesGuard` + `manage all` | `ParseUUIDPipe`       | `runAsAdmin('admin-users:soft-delete')`                       | `USER_SOFT_DELETED`, before/after `{ deletedAt }`                          | Chờ Q-U4 — **khuyến nghị không làm ở v1**  |

Hình dạng response: `PaginatedResult<AdminUserSummary>` cho #1 và `AdminUserDetail` cho #2, theo đúng `PaginatedResult<T>` đã có tại `apps/api/src/modules/vendors/vendors.service.ts:39-42`. Web **không** tự khai hai type đó: `just contract` sinh chúng vào `@repo/api-contract`.

Hàm `audit` dựng theo `apps/api/src/modules/vendors/vendors.repository.ts:71-75` — một method trên repository nhận `tx` của service, nên bản ghi audit và thay đổi dữ liệu nằm trong **cùng** một transaction. Khác một chỗ: `vendors.repository.audit` không ghi `beforeState`/`afterState`; lane này ghi, vì §E4 đòi "giá trị trước/sau" và đổi role là loại thay đổi mà sáu tháng sau có người phải trả lời "ai nâng tài khoản này lên admin".

### 5.3. `/admin/users` — danh sách

`DataTable` trong `AppLayout`. Cột, theo thứ tự đọc:

| Cột               | Ô              | Ghi chú                                                                            |
| :---------------- | :------------- | :--------------------------------------------------------------------------------- |
| Người dùng        | `IdentityCell` | `fullName` dòng trên, email dòng dưới. Xem §8 về việc email có che hay không       |
| Vai trò           | `Badge`        | nhãn lấy từ locale, map từ `USER_ROLES`, không hardcode `'Quản trị sàn'` trong JSX |
| Gian hàng         | `TextCell`     | tên gian hàng khi `vendorId` khác null, `EmptyCell` khi null                       |
| Số điện thoại     | `TextCell`     | **luôn che** ở danh sách, không có nút tiết lộ ở đây                               |
| Đã xác thực email | `BooleanCell`  | `isEmailVerified`                                                                  |
| Trạng thái        | `StatusChip`   | `isActive`, cộng một chip riêng khi `deletedAt` khác null                          |
| Ngày tạo          | `DateTimeCell` | `<time dateTime>`, format theo locale                                              |
| Hành động         | `ActionsCell`  | một nút mở `SidePanel`; các hành động ghi nằm trong panel, không nằm trên dòng     |

Lọc và phân trang sống trên URL search params, không trong state component, đúng cách `ApplicationsListPage` đang làm (`apps/web/src/features/compliance-review/pages/applications-list-page.tsx:47-78`): `?page=`, `?role=`, `?active=`, `?verified=`, `?vendorId=`, `?q=`. Đổi bất kỳ filter nào thì xoá `page` — lý do đã viết trong comment tại `:73-76` của file đó và áp nguyên vào đây.

**Không cột nào `sortable`** cho tới khi `QueryAdminUsersDto` có allow-list cột sắp xếp. Rule 07 §C3: `ORDER BY ${query.sortBy}` là SQL injection kể cả qua ORM. Thứ tự mặc định là `created_at DESC`, cố định ở repository.

Sáu trạng thái của `DataTable` đều phải dựng: đang tải (`SkeletonTable`), có dữ liệu, rỗng vì chưa có ai (`EmptyState`), rỗng vì filter không khớp (`EmptyState` với nút xoá filter), lỗi (`ErrorState` + `refetch`), và đang tải lại trên dữ liệu cũ (`isFetching` — mờ bảng, không thay bằng skeleton, nếu không mỗi lần gõ filter là bảng nhảy).

### 5.4. `SidePanel` chi tiết và các hành động

Panel mở từ dòng, nhận `userId`, gọi endpoint #2. Nội dung: khối `DataList` các thuộc tính; danh sách membership gian hàng đọc từ `vendor_memberships` (`vendorId`, `role`, `status`); và — nếu Q-U5 được chốt thuận — `RevealablePhone`.

Các hành động ghi nằm ở chân panel, mỗi hành động một `CanAction mode="disable"` cộng một `Dialog`:

| Hành động                 | Endpoint | UI                                                                                                                                                                           |
| :------------------------ | :------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vô hiệu / mở lại          | #3       | `Dialog` + `Textarea` nhập `reason` ≥ 5 ký tự. Vô hiệu là trạng thái chặn đăng nhập nên có bước xác nhận thứ hai                                                             |
| Đổi vai trò               | #5       | `Dialog` + `Select` chỉ chứa các role mà Q-U2 cho phép + `Textarea` `reason`. Nếu role đích là role gian hàng, panel nói rõ là màn này không làm việc đó, không im lặng hỏng |
| Gửi mail đặt lại mật khẩu | #6       | `ConfirmDialog`, toast thành công không nói email có tồn tại hay không (rule 07 §D5)                                                                                         |

Nhãn trạng thái và nhãn role phải **một tên ở mọi nơi** — bảng, panel, và mail nếu có. Rule này đã viết ở `plan/01-plan.md` §10 cho `NEED_INFO` và áp nguyên.

---

## 6. Hợp đồng dễ sai nhất

### 6.1. `ck_users_vendor_role` — chỗ chắc chắn vỡ nếu không nghĩ trước

Bốn giá trị role, hai nhóm theo CHECK tại `users.ts:36-39`:

| Role             | `vendor_id` phải là |
| :--------------- | :------------------ |
| `PLATFORM_ADMIN` | `NULL`              |
| `CUSTOMER`       | `NULL`              |
| `VENDOR_ADMIN`   | khác `NULL`         |
| `VENDOR_STAFF`   | khác `NULL`         |

Hệ quả cụ thể cho pha B:

1. `UPDATE users SET role = $1 WHERE id = $2` là câu sai trong mọi trường hợp chuyển giữa hai nhóm. Câu đúng luôn set cả hai cột: `SET role = $1, vendor_id = $2`.
2. Service phải từ chối **trước** khi tới DB, trả lỗi validate đọc được. Một lỗi CHECK của Postgres đi qua `GlobalExceptionFilter` sẽ thành 500 kèm thông điệp có tên constraint và tên bảng, mà rule 07 §E2 cấm đưa tên bảng ra cho client.
3. Chuyển sang `VENDOR_ADMIN`/`VENDOR_STAFF` còn một nửa thứ hai mà CHECK không bắt được: dòng `vendor_memberships` ACTIVE. Không có nó thì `resolveUserContext` trả `activeVendorId: undefined` và `defineAbilityFor` không mở quyền gian hàng nào (`ability.ts:73`). Đây là lý do Q-U2 khuyến nghị **không** cho màn này đụng vào hai role đó.

### 6.2. Schema xin lane `contract` (phụ thuộc D2, §2.3)

`packages/shared-types/src/domain/admin-user.schema.ts`:

- `queryAdminUsersSchema` — `page` (coerce, int, min 1, default 1), `limit` (coerce, int, min 1, max 100, default 20), `role` (`z.enum(USER_ROLES)`, optional), `isActive` / `isEmailVerified` (`z.enum(['true','false']).transform(v => v === 'true')`, optional — đúng khuôn `query-vendors.dto.ts:24-31`, vì query string không có boolean), `vendorId` (uuid, optional), `q` (trim, max 100, optional), `.strict()`.
- `updateUserStatusSchema` — `isActive: z.boolean()`, `reason: z.string().trim().min(5)`, `.strict()`.
- `updateUserRoleSchema` — `role: z.enum(USER_ROLES)`, `vendorId: z.string().uuid().nullable()`, `reason: z.string().trim().min(5)`, cộng một `superRefine` cưỡng chế đúng bảng ở §6.1 (role gian hàng ⇔ `vendorId` khác null) để luật CHECK của DB có một bản sao ở tầng ứng dụng với thông điệp tiếng Việt, `.strict()`.

API bọc bằng `createZodDto`; form web dùng chính schema đó làm resolver. `just contract` chạy lại sau khi DTO xong, và cả `openapi.json` lẫn `generated.ts` vào cùng commit (rule 12 §D4).

### 6.3. Mapper theo whitelist

`user.mapper.ts` dựng `AdminUserSummary` và `AdminUserDetail` bằng cách **liệt kê** field, không bằng cách destructure rồi xoá. Tiền lệ và lý do: `toPublicUser` tại `user-directory.service.ts:182-200`. `passwordHash` không có mặt trong bất kỳ type nào mà mapper trả ra, và repository không `select()` nó khi câu truy vấn chỉ phục vụ màn này — `select({...})` tường minh, không `select()` trần.

---

## 7. State

| Loại                                       | Dùng gì                                 |
| :----------------------------------------- | :-------------------------------------- |
| Danh sách người dùng, chi tiết, membership | TanStack Query. Không copy sang Zustand |
| Filter, phân trang, `userId` đang mở panel | URL search params                       |
| Form trong Dialog                          | `react-hook-form` cục bộ                |
| Phiên của chính cán bộ                     | `entities/session`, selector hẹp        |

Key factory trong `features/admin-users/api/keys.ts`, theo đúng `complianceKeys` (`apps/web/src/features/compliance-review/api/keys.ts`):

```
adminUsersKeys.all             = ['admin-users']
adminUsersKeys.list(query)     = [...all, query]
adminUsersKeys.detail(id)      = [...all, 'detail', id]
```

Invalidate hẹp: đổi trạng thái một người thì invalidate `detail(id)` **và** `all` (dòng trong bảng mang `isActive`, nên danh sách cũ là sai ngay lập tức). Gửi mail đặt lại mật khẩu thì không invalidate gì — nó không đổi dòng nào.

Mọi gọi API qua `lib/http/client.ts`. `fetch` thô trong feature là ESLint error.

**Không có draft `localStorage` ở lane này.** Lý do khác với lane `vendor`: ở đó form dài và mất F5 là mất công khai của HTX; ở đây form dài nhất là một `Textarea` lý do, và nội dung các form đều gắn với một người thật — `{ userId, role: 'PLATFORM_ADMIN' }` nằm lại trong `localStorage` của một máy dùng chung ở phòng vận hành là thứ không đổi lại được bằng cách gõ lại.

---

## 8. Bảo mật và PII

Đây là mục dài nhất của plan này, và đó là chủ ý: lane này là lane đầu tiên trong repo đọc bảng `users` ở quy mô danh sách.

### 8.1. Ba lớp của rule 07 §B1, cả ba đều phải có

| Lớp                | Ở đâu trong lane này                                                                                                   |
| :----------------- | :--------------------------------------------------------------------------------------------------------------------- |
| `PoliciesGuard`    | `@CheckPolicies((ability) => ability.can('manage', 'all'))` trên class controller. Chặn sai vai trò                    |
| Kiểm tra ở service | Service từ chối các chuyển role không hợp lệ và từ chối tự vô hiệu chính mình (§8.4). Chặn sai nghiệp vụ               |
| Postgres RLS       | `users_access_policy`. Chốt chặn cuối: quên guard thì truy vấn ngoài `admin` mode thấy đúng những dòng policy cho phép |

`JwtAuthGuard` là global (rule 07 §B5), nên không endpoint nào ở đây khai `@Public()`. Không có ngoại lệ.

### 8.2. RLS — chính xác cái gì đang được bảo vệ

`users_access_policy` (`0000_spicy_phalanx.sql:112-134`), `FOR ALL`, một policy duy nhất cho bảng (ADR-0003 và rule 03 §D2), `USING` và `WITH CHECK` cùng hai nhánh:

- `app.access_mode = 'admin'` → mọi dòng.
- `app.access_mode = 'vendor'` và `users.vendor_id = app.vendor_id` → chỉ nhân sự của chính gian hàng đó.
- Không nhánh nào khác. Nghĩa là `public`, `customer`, `visitor`, và **không đặt gì cả** đều thấy 0 dòng. Đó là fail-closed mà `TransactionManager` nói tới ở `transaction.manager.ts:20-27`, và nó là thứ §9 bắt pha B chứng minh bằng test.

Hai điều kéo theo:

1. Module này **phải** `runAsAdmin`, vì câu hỏi "liệt kê người dùng toàn sàn" là cross-vendor theo định nghĩa. Mỗi lần gọi để lại một dòng log `Executing cross-vendor operation` kèm `reason` — nên `reason` phải là chuỗi nghĩa, xem §2.5.
2. Không ai được "cho nhanh" bằng `txManager.raw`. Nó bỏ qua transaction, nên bỏ qua `set_config`, nên bỏ qua policy. Comment tại `transaction.manager.ts:116-119` nói rõ business code không chạm vào nó.

### 8.3. Email và số điện thoại — che gì, không log gì, không đưa vào đâu

| Dữ liệu        | Ở danh sách                      | Ở chi tiết                                 | Trong URL / query key                                                                  | Trong log         | Trong `audit_logs` |
| :------------- | :------------------------------- | :----------------------------------------- | :------------------------------------------------------------------------------------- | :---------------- | :----------------- |
| `id` (uuid)    | có                               | có                                         | **được** — `?user=<uuid>` để F5 giữ panel đang mở                                      | được              | `resourceId`       |
| `email`        | khuyến nghị để nguyên (xem Q-U5) | để nguyên                                  | **không bao giờ** — không trong path, không trong redirect, không trong `state` router | **không bao giờ** | **không bao giờ**  |
| `phoneNumber`  | **luôn che**                     | che, mở bằng hành động riêng có audit (#4) | **không bao giờ**                                                                      | **không bao giờ** | **không bao giờ**  |
| `passwordHash` | không bao giờ                    | không bao giờ                              | không bao giờ                                                                          | **không bao giờ** | **không bao giờ**  |
| `fullName`     | có                               | có                                         | không                                                                                  | không             | không              |

Giải thích ba dòng dễ hiểu sai:

- **`?q=` là ngoại lệ có điều kiện.** Filter sống trên URL (§7), nên một đoạn email mà cán bộ tự gõ sẽ nằm trong `?q=`. Chấp nhận được, vì chính người đó gõ và nó là một đoạn chứ không phải một bản ghi. Điều **không** chấp nhận được: code tự điền một email đầy đủ vào `?q=` khi bấm vào một dòng, hoặc đặt email vào path. Bấm vào dòng điều hướng bằng `uuid`.
- **Query key của TanStack chứa `q`** — đó là cache trong RAM của tab, không phải storage. Điều kiện kèm theo: không bật persister cho query cache của feature này, nếu không `?q=` của hôm nay nằm trong `localStorage` của tháng sau.
- **`beforeState` / `afterState` là `jsonb`, nên rất dễ bị dump cả dòng vào.** Đừng. Chỉ đúng những cột mà hành động đó đổi: `{ isActive }` cho #3, `{ role, vendorId }` cho #5. Một `audit_logs` chứa email và số điện thoại của mọi người dùng từng bị đổi trạng thái là một bản sao PII thứ hai, không có TTL, không ai nhớ là nó tồn tại.

Hàm che đặt trong `user.mapper.ts`, theo tiền lệ `maskCccd` (`apps/api/src/modules/vendor-applications/vendor-application-state.ts:48-58`) và cơ chế cờ `maskPii` do caller chọn (`vendor-application.mapper.ts:87`). Che ở **mapper backend**, không che ở frontend: che ở frontend nghĩa là giá trị thật đã đi qua dây, đã nằm trong DevTools và trong response cache.

Cộng thêm: thêm `email`, `phoneNumber`, `password`, `passwordHash` vào danh sách `redact` của Pino nếu chúng chưa có. Rule 07 §E1 cưỡng chế bằng `redact`, và lane này là lane đầu tiên có một endpoint mà body chứa đúng những field đó.

### 8.4. Bốn thứ service phải tự từ chối

1. **Tự vô hiệu chính mình, tự hạ role của chính mình.** `user.id === targetId` → từ chối. Một `PLATFORM_ADMIN` khoá chính mình là một sự cố cần truy cập DB để sửa.
2. **Vô hiệu hoặc hạ role người `PLATFORM_ADMIN` cuối cùng.** Đếm số admin đang `isActive` và `deletedAt IS NULL`; nếu còn 1 thì từ chối. Không có nó, sàn mất đường vào.
3. **Chuyển role không hợp lệ theo §6.1 và theo Q-U2.**
4. **Thao tác trên một dòng đã `deletedAt`.** Trả 404, không trả 200 im lặng.

### 8.5. Phiên cũ sau khi đổi quyền

`role` và `vendorId` nằm trong access token (`apps/api/src/core/auth/access-token.service.ts:13`), và access token sống 15 phút (rule 07 §D3). Nghĩa là từ lúc đổi role tới lúc token hết hạn, người dùng vẫn mang quyền cũ. `AuthRepository.revokeAllForUser` (`auth.repository.ts:136`) thu hồi refresh token nhưng **không** làm access token đang lưu hành hết hiệu lực. Khuyến nghị và phần phụ thuộc: Q-U6.

---

## 9. Accessibility

- Mọi nút là `<button>`; không `<a href="#">`.
- `SidePanel` có focus trap và trả focus về nút đã mở nó. `Dialog` cũng vậy — hai primitive này đã dùng `useModalBehaviour` của `shared/ui/modal`, nên đừng tự dựng lại.
- Bảng: `<caption>` hoặc `aria-label` nói bảng này là gì; ô hành động có nhãn mang tên người (`Mở chi tiết của Nguyễn Văn A`), không phải `Xem` trần — người dùng screen reader nghe 20 nút "Xem" liền nhau thì không biết nút nào của ai.
- Ô che số điện thoại: nút tiết lộ phải có `aria-pressed` và nhãn đổi theo trạng thái; không dùng `title` làm nơi duy nhất chứa thông tin.
- Lỗi field liên kết bằng `aria-describedby`, sinh bởi `FieldError`/`fieldErrorId`, không tự đặt id.
- Chạy được ở 390px: gutter 16px, không scroll ngang, control 44px. Bảng ở mobile dùng chế độ stacked rows của `DataTable`.
- Toast có `aria-live`.
- `eslint-plugin-jsx-a11y` bật, `just lint --max-warnings=0`, nên vi phạm a11y là build đỏ.

---

## 10. i18n và định dạng

- Namespace mới `adminUsers`, có mặt ở **cả** `locales/vi/adminUsers.json` và `locales/en/adminUsers.json`, cùng số key, cùng cấu trúc.
- Đăng ký namespace trong `apps/web/src/lib/i18n/index.ts` là phụ thuộc D1 (§2.2), không phải việc của lane này.
- Nhãn `USER_ROLES` nằm trong locale, map từ hằng số trong `@repo/shared-types`. Không hardcode `'Quản trị sàn'` trong JSX.
- Nhãn trạng thái (`Đang hoạt động`, `Đã vô hiệu`, `Đã xoá`) chốt một tên, dùng ở cả bảng và panel.
- `nav.json` **không cần sửa**: `adminUsers` đã có ở cả hai locale (`locales/vi/nav.json:17`, `locales/en/nav.json:17`).
- Ngày: `<time dateTime>`, format theo locale. Số trong bảng: `Intl.NumberFormat` + `tabular-nums`.
- Họ tên và email là **dữ liệu**, không vào file locale.

---

## 11. Thứ không lấy từ Figma

**Figma không có màn hình nào cho `/admin/users`.** Hai bằng chứng độc lập:

1. Bảng node của `docs/ai/03-figma-ui-workflow.md` §1 bước 2 liệt kê 11 node đã dùng trong repo — `Đăng ký HTX`, `Wizard 4 bước`, `PendingDashboard`, `Xét duyệt HTX`, `Sidebar Compliance`, `Hồ sơ quá hạn SLA`, hai modal, toast, `Design System`, `auth`. Không có node nào thuộc quản lý người dùng.
2. `06_Information_Architecture_Screens.md` CỤM 3 liệt kê bảy màn quản trị, và IA thắng Figma về **phạm vi màn hình** (rule 12 §B4). Không màn nào trong bảy là màn này.

**Chưa xác minh được bằng tool trong phiên này, và không được coi là đã xác minh:** bộ tool đọc Figma (`get_metadata`, `get_design_context`, `get_screenshot`) **không khả dụng** trong phiên pha A — gọi tới trả `No such tool available` cho cả hai tên server. Nên hai bằng chứng trên là bằng chứng tài liệu, không phải bằng chứng đo trực tiếp. Pha B làm **một** lần kiểm hẹp trước khi dựng: nạp skill `figma-design-to-code`, rồi `get_metadata` trên node section `222:11156` (`Xét duyệt HTX`) để xem có frame nào thuộc quản lý người dùng nằm cạnh không. **Không bao giờ** gọi trên page `0:1` — nó trả 1,9 triệu ký tự và bị chặn (`03-figma-ui-workflow.md` §1 bước 2). Tier tài khoản là `student`, `code_layers_enabled: false`, `specs_enabled: false`, nên Code Connect và specs không dùng được. Nếu lần kiểm đó không thấy gì: dựng theo primitive đã có, và **không bịa ra là Figma có**.

Vì không có node, màn này lấy hình thức từ một màn đã dựng trong repo, không từ Figma:

| Lấy từ đâu                                                     | Cái gì                                                                     |
| :------------------------------------------------------------- | :------------------------------------------------------------------------- |
| `features/compliance-review/pages/applications-list-page.tsx`  | bố cục danh sách admin, thanh công cụ, chip lọc, cách filter sống trên URL |
| `shared/ui/table/**`                                           | sáu trạng thái bảng, stacked rows ở mobile, menu ẩn/hiện cột               |
| `docs/rules/11-ui-design-system.md` + `app/styles/globals.css` | mọi giá trị màu, radius, cỡ chữ, shadow                                    |

Và vẫn áp nguyên bảng cấm của `plan/01-plan.md` §11: không hex, không palette Tailwind mặc định, không arbitrary px, không `h-4 w-4`, không emoji, không icon SVG rời. `--color-*: initial` đã bật trong `@theme` và `lint-ui` đã nằm trong `just verify` (`docs/ai/LANES.md` §4), nên `bg-slate-500` **không compile được** nữa — không còn là một con số để theo dõi.

---

## 12. Definition of Done

Ngoài 10 mục của rule 12 §I, lane này xong khi:

1. `just typecheck`, `just lint` (`--max-warnings=0`), `node scripts/check-ui-conventions.mjs` sạch; `just verify` exit `0`.
2. Không `any`, không `@ts-ignore`, không `as never`, kể cả trong `test/`.
3. Type response lấy từ `@repo/api-contract`; `just contract` đã chạy và `openapi.json` + `generated.ts` đã commit.
4. Luật validate lấy từ `@repo/shared-types` (§6.2), hoặc có DR giải thích vì sao dùng phương án lùi của §2.3.
5. Mọi chuỗi UI có ở **cả** `vi` và `en`, cùng số key.
6. `passwordHash` không xuất hiện trong bất kỳ type nào mà `user.mapper.ts` trả ra — có test khẳng định điều đó.
7. Không dòng log nào, không bản ghi `audit_logs` nào chứa email hoặc số điện thoại — có test khẳng định.
8. Có integration test chứng minh một phiên **không** phải `PLATFORM_ADMIN` nhận **0 dòng** `users` dưới RLS (§13 mục T5).
9. Mỗi hành động ghi để lại đúng một dòng `audit_logs` có `actorId`, `action`, `resourceType: 'User'`, `resourceId`, và `beforeState`/`afterState` chỉ chứa cột đã đổi.
10. Không cột nào `sortable` khi `QueryAdminUsersDto` chưa allow-list.
11. Đủ sáu trạng thái của `DataTable`.
12. Chạy được ở 390px; đi hết màn hình bằng bàn phím; `SidePanel` và `Dialog` trả focus đúng chỗ.
13. Chỉ sửa file thuộc cột `Sở hữu`, cộng đúng một dòng `element` trong `router.tsx` theo quyền DR-0007 cho phép.
14. `docs/ai/LANES.md` dòng của lane đã cập nhật; mọi quyết định hình thức đã có file trong `docs/ai/decisions/`.

---

## 13. Thứ tự làm

| Bước | Nội dung                                                                                                               | Vì sao đứng ở đây                                                                                     |
| :--- | :--------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| 0    | **Gate pha A** — người chốt §14. Không bước nào dưới đây bắt đầu trước                                                 | Bảy câu hỏi quyết định có bao nhiêu endpoint tồn tại                                                  |
| 1    | Gửi phụ thuộc D1 (§2.2) và D2 (§2.3) sang `ui-foundation` và `contract`; ghi vào `LANES.md` cột `Chặn bởi`             | Cả hai lane đó đang rảnh, và chờ chúng xong mới làm frontend thì mất một phiên                        |
| 2    | `users.module.ts`, `users.repository.ts`, `user.mapper.ts` + endpoint #1 và #2, cộng test mapper                       | Nửa đọc không phụ thuộc câu trả lời nào ở §14, nên nó là phần chắc chắn làm được                      |
| 3    | `just contract`; commit `openapi.json` + `generated.ts`                                                                | Frontend ở bước 5 đọc type từ đó. Làm sau nghĩa là viết type tay rồi xoá                              |
| 4    | Integration test, gồm **T5** (non-admin → 0 dòng dưới RLS) trước khi viết endpoint ghi                                 | Một endpoint admin mới mà chưa chứng minh được cách ly là thứ không nên tồn tại qua đêm               |
| 5    | `features/admin-users/**`: danh sách, sáu trạng thái, filter trên URL, `SidePanel` chi tiết, `adminUsers.json` vi + en | Đây là lúc hợp đồng ở bước 2 bị kiểm tra thật                                                         |
| 6    | Đổi `element` của `/admin/users` trong `router.tsx`                                                                    | Một dòng, làm cuối, vì trước đó `UnderConstruction` vẫn là câu trả lời đúng cho người bấm vào sidebar |
| 7    | Endpoint #3 (đổi trạng thái) + mail/thu hồi phiên theo Q-U4 và Q-U6, cộng Dialog của nó                                | Hành động ghi đầu tiên, nhỏ nhất, và là nơi khuôn audit log được dựng cho các hành động sau           |
| 8    | Endpoint #4, #5, #6 — **chỉ những cái §14 chốt thuận**                                                                 | Mỗi cái là một quyết định nghiệp vụ riêng; gộp vào một PR là buộc người review chốt cả bốn cùng lúc   |
| 9    | Test web: danh sách, filter trên URL, số điện thoại bị che, hai Dialog                                                 | Lane tự viết test của mình (rule 12 §I.1)                                                             |
| 10   | `/gate`, cập nhật `LANES.md`, DR cho mọi lệch hình thức                                                                | —                                                                                                     |

**Test pha B phải viết:**

| Mã  | File                                                         | Khẳng định                                                                                                                                                                                                                                   |
| :-- | :----------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | `apps/api/src/modules/users/__tests__/user.mapper.spec.ts`   | `passwordHash` không có trong output; số điện thoại bị che theo đúng dạng; `vendorId` null ra `undefined` chứ không ra `null` lẫn lộn                                                                                                        |
| T2  | `apps/api/src/modules/users/__tests__/users.service.spec.ts` | bốn từ chối của §8.4; chuyển role sai theo §6.1 trả lỗi validate, không trả lỗi DB; câu `UPDATE` set cả `role` và `vendorId`                                                                                                                 |
| T3  | như trên                                                     | `beforeState`/`afterState` chỉ chứa cột đã đổi — khẳng định bằng so sánh khoá, không bằng snapshot                                                                                                                                           |
| T4  | `apps/api/test/admin-users.integration.spec.ts`              | `PLATFORM_ADMIN` liệt kê được; `VENDOR_ADMIN` nhận 403 từ `PoliciesGuard`; `CUSTOMER` nhận 403                                                                                                                                               |
| T5  | như trên                                                     | **RLS:** mở transaction `accessMode: 'customer'` → `select count(*) from users` trả **0**; `accessMode: 'vendor'` với vendor B → chỉ đếm được nhân sự của B, không thấy nhân sự của A; không đặt `access_mode` → **0**. Đây là mục 8 của §12 |
| T6  | như trên                                                     | đổi trạng thái ghi đúng một dòng `audit_logs`, và dòng đó không chứa chuỗi `@` nào trong `beforeState`/`afterState`                                                                                                                          |
| T7  | như trên                                                     | vô hiệu một người dùng thì mọi `sessions` của người đó có `revoked_at`                                                                                                                                                                       |
| T8  | `apps/web/test/admin-users-list.test.tsx`                    | sáu trạng thái bảng; filter đi vào URL và đọc lại từ URL; số điện thoại render ở dạng che; không cột nào `sortable`                                                                                                                          |
| T9  | `apps/web/test/admin-users-panel.test.tsx`                   | `SidePanel` trả focus về nút đã mở nó; Dialog đổi role chặn submit khi `reason` dưới 5 ký tự                                                                                                                                                 |

**Vấn đề quyền sở hữu của T4–T9, phải giải quyết ở bước 1:** `apps/api/test/**` và `apps/web/test/**` thuộc lane `qa` theo `docs/ai/00-orchestration.md` §2, nhưng rule 12 §I.1 và `plan/01-plan.md` §12 mục 11 bắt mỗi lane tự viết test của mình. Hai lane `vendor` và `admin` đã ghi vào `apps/web/test/**` rồi (`docs/ai/LANES.md` §5), nên bảng sở hữu đã lệch thực tế. Khuyến nghị: lane này nhận quyền ghi **đúng ba file mới** `apps/api/test/admin-users.integration.spec.ts`, `apps/web/test/admin-users-list.test.tsx`, `apps/web/test/admin-users-panel.test.tsx`, ghi rõ ba tên file đó vào `LANES.md`, và không chạm file test nào đã có. Kèm một lưu ý: `apps/api/eslint.config.mjs` hiện có `{ ignores: ['test/**'] }` và `apps/api/tsconfig.json` không include `test/**` (`LANES.md` §4i), nên file T4–T7 **không được typecheck và không được lint**. Đó là nợ của lane `qa`; lane này viết test như thể hai gate đó đang bật, để khi `qa` bỏ dòng `ignores` thì không có bảy lỗi type mới.

---

## 14. Câu hỏi còn mở

Bảy câu. Mỗi câu có khuyến nghị kèm chứng cứ, và **không câu nào được agent tự chốt** (rule 12 §D2). Cả bảy đi kèm vào `docs/ai/LANES.md` §3. Pha B không bắt đầu bước 7 trở lên trước khi có câu trả lời.

### Q-U1. Quản trị sàn có được **tạo** người dùng, hay chỉ được mời?

**Khuyến nghị: không có endpoint tạo ở v1.** Đường tạo tài khoản duy nhất hôm nay là `UserDirectory.registerUser` (`user-directory.service.ts:73-109`): nó cần mật khẩu dạng rõ, tạo dòng với `isActive: false, isEmailVerified: false`, và chỉ bật hai cờ đó sau khi OTP được xác thực qua `activateEmail` (`:114-131`). Một tài khoản do admin tạo sẽ cần một trong hai thứ không tồn tại: hoặc mật khẩu tạm được giao ngoài luồng (vi phạm tinh thần rule 07 §D1 và §E1 — mật khẩu đó sẽ xuất hiện trên màn hình, trong clipboard, có thể trong log), hoặc một luồng invite token mà repo chưa có. Mời người dùng là một lane riêng, không phải một endpoint thêm vào lane này.
**Phụ thuộc vào câu trả lời:** endpoint #7, một form tạo, các key locale của nó, và một luồng mail mới.

### Q-U2. Quản trị sàn có được **đổi role**, và những chuyển đổi nào là hợp lệ trước `ck_users_vendor_role`?

**Khuyến nghị: chỉ cho `CUSTOMER ↔ PLATFORM_ADMIN`.** Hai role đó đều yêu cầu `vendor_id IS NULL` (`users.ts:36-39`), nên chuyển giữa chúng thoả CHECK bằng một câu `UPDATE` một cột và không cần chạm `vendor_memberships`. Cấm mọi chuyển đổi vào hoặc ra khỏi `VENDOR_ADMIN`/`VENDOR_STAFF` **từ màn này**, vì hai role đó bị ràng buộc kép: `vendor_id` bởi CHECK, và quyền thật bởi `vendor_memberships` — `resolveUserContext` (`authorization-context.service.ts:35-41`) chỉ đọc membership, và `defineAbilityFor` (`ability.ts:70-91`) không mở gì khi không có `activeVendorId`. Đặt `role = 'VENDOR_ADMIN'` mà quên dòng membership tạo ra một tài khoản hỏng theo cách không hiện ra ở bất kỳ gate nào. Việc thêm/xoá nhân sự của một gian hàng thuộc về một màn "thành viên gian hàng", nơi `vendor_memberships` là đối tượng chính.
**Phụ thuộc vào câu trả lời:** endpoint #5, danh sách option của `Select` role, `superRefine` của `updateUserRoleSchema` (§6.2), và liệu lane này có phải ghi `vendor_memberships` hay không.

### Q-U3. Quản trị sàn có được **đặt lại mật khẩu** của người khác, hay chỉ được kích hoạt mail đặt lại?

**Khuyến nghị: chỉ kích hoạt mail.** `UserDirectory.resetPassword` (`:136-150`) nhận mật khẩu mới dạng rõ và trong luồng hiện tại chỉ được gọi **sau** khi OTP của chính người đó đã xác thực. Một admin đặt mật khẩu hộ là một đường mà mật khẩu dạng rõ đi qua tay người thứ ba — rule 07 §D7 đòi xác thực lại cho chính loại thao tác này, và §E1 cấm mọi đường mà mật khẩu có thể vào log. Khuyến nghị endpoint #6 gọi lại `AuthService.forgotPassword` (`auth.service.ts:140`), trả `204`, và toast **không** nói email có tồn tại hay không (rule 07 §D5 — luồng forgot-password luôn trả cùng một thông điệp).
**Phụ thuộc vào câu trả lời:** endpoint #6, `UsersModule` có import `AuthModule` hay không, và nội dung toast.

### Q-U4. Vô hiệu là `isActive = false` hay `deletedAt`?

**Khuyến nghị: hai hành động riêng, và v1 chỉ làm cái thứ nhất.** `isActive = false` là cái đảo lại được, và nó đã có hiệu lực thật: `findActiveUserByEmail` (`auth.repository.ts:35-43`) và `findActiveUserById` (`:45-53`) đều lọc `isActive = true`, nên người dùng không đăng nhập được nữa trong khi dữ liệu vẫn nguyên. `deletedAt` là cái không đảo lại — mọi truy vấn lọc `isNull(users.deletedAt)` — và nó còn vướng hai thứ: `users.vendorId` khai `onDelete: 'restrict'` (`users.ts:22`) nên xoá cứng là bất khả về mặt thiết kế, và `audit_logs.actorId` khai `onDelete: 'set null'` (`audit-logs.ts:17`) với comment nói thẳng rằng xoá một người dùng không được xoá bằng chứng việc họ đã làm. Thêm một ràng buộc pháp lý: `OCOPify_Functional_Specification.md` §2.13 đòi kết xuất định danh của chủ thể HTX lên cổng thuế hàng quý theo NĐ 91, nên xoá dòng người đại diện có thể phá một nghĩa vụ báo cáo. v1 ship công tắc `isActive`; `deletedAt` chờ một chính sách lưu trữ.
**Phụ thuộc vào câu trả lời:** endpoint #8, có filter "đã xoá" trên danh sách hay không, và nhãn trạng thái thứ ba.

### Q-U5. Quản trị sàn có bao giờ được thấy **số điện thoại đầy đủ**? Còn email thì sao?

**Khuyến nghị cho số điện thoại: có, nhưng chỉ ở panel chi tiết, qua một hành động riêng ghi audit, và không bao giờ ở danh sách.** Rule 07 §E4 liệt kê "admin đăng nhập thay người dùng" là hành động phải có audit; tiết lộ PII là cùng hạng. Tiền lệ che nằm ở mapper, không ở UI: `maskCccd` (`vendor-application-state.ts:52-58`) và cờ `maskPii` do caller chọn (`vendor-application.mapper.ts:87`).
**Khuyến nghị cho email: để nguyên trên toàn bề mặt quản trị.** Email là định danh đăng nhập, là thứ cán bộ đối chiếu giữa một hồ sơ HTX và một tài khoản; một danh sách che email là một danh sách không dùng được. Nhưng đây là đánh đổi PII rõ rệt và nó phải do người chốt, không do agent.
**Phụ thuộc vào câu trả lời:** endpoint #4, component `RevealablePhone`, cột Số điện thoại và cột Người dùng của bảng, và dòng `email` trong bảng §8.3.

### Q-U6. Đổi role có bắt buộc thu hồi phiên?

**Khuyến nghị: có, và cả khi vô hiệu.** `role` và `vendorId` được nướng vào access token (`access-token.service.ts:13`), token sống 15 phút (rule 07 §D3), nên không thu hồi thì người dùng giữ quyền cũ tới 15 phút sau khi bị hạ quyền. `AuthRepository.revokeAllForUser` (`auth.repository.ts:136-141`) đã tồn tại và đúng việc — gọi nó qua `SessionService` trong **cùng** transaction với lần `UPDATE`, không viết câu `UPDATE sessions` thứ hai. Phần còn lại cần người quyết: refresh token bị thu hồi ngay, nhưng access token đang lưu hành thì không — hoặc chấp nhận cửa sổ 15 phút, hoặc thêm một danh sách `jti` bị thu hồi trong Redis. Cái thứ hai là một thay đổi ở `core/`, tức là việc của lane `contract`.
**Phụ thuộc vào câu trả lời:** `UsersModule` có import `AuthModule`, test T7, và có cần một thay đổi ở `core/auth` hay không.

### Q-U7. `/admin/users` có mandate nghiệp vụ nào không?

**Đây là câu hỏi gốc, và nó nên được trả lời trước sáu câu trên.** `06_Information_Architecture_Screens.md` CỤM 3 liệt kê bảy màn quản trị sàn và không màn nào là quản lý người dùng. `03_Product_Backlog.md` không có user story nào thuộc loại đó trong tám epic. `OCOPify_Functional_Specification.md` §1.2 có mô tả sáu nhóm người dùng, nhưng mô tả tác nhân không phải mô tả màn hình. Nguồn duy nhất đòi route này là `apps/web/src/app/navigation/nav.ts:125` — code, mà rule 12 §A2 nói code lệch docs là bug hoặc là một quyết định chưa ai ghi.
**Khuyến nghị: dựng nửa đọc (endpoint #1, #2 và màn danh sách + chi tiết) ngay, giữ mọi hành động ghi lại tới khi IA có màn thứ tám kèm tiêu chí nghiệm thu của riêng nó.** Nửa đọc trả lời một câu hỏi vận hành thật và không thay đổi dữ liệu nào. Nửa ghi là nơi "nghiệp vụ đoán sai" biến thành một tài khoản bị khoá oan hoặc một quyền bị nâng không ai biết — đúng loại hậu quả mà `docs/ai/00-orchestration.md` §10 "Vì sao tách hai pha" nói tới.
**Phụ thuộc vào câu trả lời:** endpoint #3 tới #8, toàn bộ phần hành động của `SidePanel`, các bước 7 và 8 của §13, và — nếu câu trả lời là "không có mandate, tắt đi" — thì `ui-foundation` đặt `inSidebar: false` cho `/admin/users` theo đúng cách DR-0007 đã làm với `/vendor/orders`, và lane này đóng lại.

---

## 15. Lệch với `docs/ai/00-orchestration.md`, ghi lại để điều phối sửa

Bốn chỗ. Không chỗ nào do lane này sửa — `docs/ai/` thuộc agent điều phối.

1. **§10 "Điểm khởi đầu khảo sát" đúng cả bốn dòng, và một hệ quả của nó thì không.** Đã xác minh: không có module `users`; `schema/users.ts` và `schema/audit-logs.ts` đúng như mô tả; `users_access_policy` ở `0000_spicy_phalanx.sql:112`. Nhưng phần brief ngụ ý có thể cần migration RLS — **không cần**: nhánh `admin` đã có ở cả `USING` và `WITH CHECK` của một policy `FOR ALL`. Lane này không có phụ thuộc migration nào.
2. **§2 cột `Sở hữu` của lane `admin-users` thiếu ba thứ lane provably cần:** `apps/web/src/lib/i18n/index.ts` (§2.2), `packages/shared-types/src/domain/admin-user.schema.ts` (§2.3), và ba file test (§13). Hai thứ đầu giải quyết bằng phụ thuộc sang lane khác; thứ ba cần một quyết định về quyền ghi, vì bảng sở hữu hiện đã lệch thực tế — `vendor` và `admin` đã ghi vào `apps/web/test/**` của lane `qa`.
3. **§9 và DR-0007 đúng:** `router.tsx:133` đã có route trỏ `UnderConstruction`, `nav.ts:125` đã khai entry, `nav.json` đã có `adminUsers` ở cả hai locale. Pha B đổi đúng một dòng trong file hội tụ.
4. **Một lỗi phát hiện ngoài phạm vi lane:** `apps/api/src/modules/vendors/vendors.service.ts` gọi `runAsAdmin(userId, …)` ở năm chỗ, trong khi tham số đầu là `reason` (§2.5). Thuộc lane `contract`.
