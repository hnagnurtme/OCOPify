---
title: Phân lane và vận hành nhiều agent
description: Sáu lane, đồ thị phụ thuộc, worktree, thứ tự merge và phase gate cho tính năng vendor + admin
status: stable
updated: 2026-10-22
owner: Solution Architecture
---

# Phân lane và vận hành nhiều agent

> Phạm vi: hoàn thiện **vendor site** (onboarding + dashboard) và **admin site** (compliance review), tiếp nối `plan/01-plan.md` §13 bước 6–11 và `plan/HANDOFF.md` §6.

---

## 1. Nguyên tắc chia lane

Lane không chia theo "màn hình" mà chia theo **quyền sở hữu file**. Hai agent không bao giờ được cùng quyền ghi lên một file.

Hệ quả: `shared/ui`, `globals.css`, `router.tsx`, `nav.ts`, `shared-types`, `drizzle` là file hội tụ, nên chúng thuộc hai lane nền tảng (`contract`, `ui-foundation`) chạy **trước**, không chạy song song với lane tính năng khi còn phải sửa chúng.

---

## 2. Sáu lane

| Lane             | Phạm vi                                                                                     | Sở hữu file                                                                                                                                                               | Model                   |
| :--------------- | :------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------- |
| `contract`       | Reference data (`provinces`/`districts`/`wards`/`banks`), DTO, schema dùng chung, migration | `apps/api/**`, `apps/api/drizzle/**`, `packages/shared-types/**`, `packages/api-contract/**`                                                                              | Opus plan → Sonnet      |
| `ui-foundation`  | Primitive còn thiếu, token, dọn 864 vi phạm `lint-ui`, route + nav                          | `apps/web/src/shared/ui/**`, `apps/web/src/app/styles/globals.css`, `apps/web/src/app/router.tsx`, `apps/web/src/app/navigation/**`, `apps/web/src/app/layouts/**`        | Opus plan → Sonnet      |
| `vendor`         | Wizard bước 2–4, upload R2, `ApplicationStatusPage`, luồng `NEED_INFO`, dashboard HTX       | `apps/web/src/features/vendor-onboarding/**`, `apps/web/src/features/vendor-dashboard/**`, `apps/web/src/entities/vendor-application/**`, locale `vendor-onboarding.json` | Opus plan → Sonnet      |
| `admin`          | ApprovalsTab, chi tiết hồ sơ, RejectModal, RevisionModal, màn SLA quá hạn, 3 thẻ KPI        | `apps/web/src/features/compliance-review/**`, locale `compliance.json`                                                                                                    | Opus plan → Sonnet      |
| `auth-polish`    | `SupportModal`, dọn 6 component mồ côi, `/register?intent=vendor` phân nhánh                | `apps/web/src/features/auth/**`, locale `auth.json`                                                                                                                       | Sonnet                  |
| `vendor-catalog` | `/vendor/products` — backend vendor-scope + frontend quản sản phẩm của chính gian hàng      | `apps/api/src/modules/products/**`, `apps/web/src/features/vendor-catalog/**`, locale `vendorCatalog.json`                                                                | Opus viết plan → Sonnet |
| `admin-vendors`  | `/admin/vendors` — frontend quản gian hàng trên bề mặt admin                                | `apps/web/src/features/admin-vendors/**`, locale `adminVendors.json`                                                                                                      | Opus viết plan → Sonnet |
| `admin-users`    | `/admin/users` — module backend mới + frontend quản người dùng                              | `apps/api/src/modules/users/**`, `apps/web/src/features/admin-users/**`, locale `adminUsers.json`                                                                         | Opus viết plan → Sonnet |
| `vendor-ops`     | Ưu đãi, trả lời đánh giá, hồ sơ cửa hàng tự quản, chứng nhận ATTP, hậu mãi                  | **file mới** trong `apps/api/src/modules/vendors/**` (xem ghi chú dưới), `apps/web/src/features/vendor-ops/**`, locale `vendorOps.json`                                   | Opus viết plan → Sonnet |
| `qa`             | Test wizard, test admin, 5 kịch bản E2E smoke                                               | `apps/web/test/**`, `apps/api/test/**`, `e2e/**`                                                                                                                          | Sonnet, review Opus     |

**Ghi chú về `modules/vendors/**` — đây là ngoại lệ duy nhất của nguyên tắc "một file một lane".** [DR-0013](decisions/0013-pham-vi-man-quan-gian-hang.md) đã giao module này cho lane `contract`, vì ba món nợ ghi ở `LANES.md` §4n (mapper bỏ hai con số, `runAsAdmin` sai chữ ký ở năm chỗ, `operationalStatus` khai `z.string()`). Lane `vendor-ops` **không nhận lại module**; nó chỉ được tạo file mới và chỉ ghi vào file do chính nó tạo:

- `vendor-ops` tạo và sở hữu: `vendor-vouchers.*`, `vendor-profile.*`, `vendor-certifications.*`, `admin-vendor-certifications.controller.ts`, cùng `dto/` và `__tests__/` của chúng.
- `contract` giữ: `vendors.service.ts`, `vendors.repository.ts`, `vendor.mapper.ts`, `vendors.response.ts`, `vendors.controller.ts`, `admin-vendors.controller.ts`.
- `vendors.module.ts` là file hội tụ của hai lane: `contract` merge trước, `vendor-ops` rebase rồi mới thêm provider của mình.

Hệ quả bắt buộc: lane `vendor-ops` **không** thêm truy vấn vào `vendors.repository.ts`; mỗi bề mặt mới mang repository riêng. Trùng một chút code đọc là giá rẻ hơn hai agent cùng ghi một file.

Lane nào cần một file ngoài cột `Sở hữu`: ghi vào `LANES.md` cột `Chặn bởi`, không sửa (rule 12 §E1).

**Hai vùng vẫn chưa thuộc lane nào**, và cả hai đã chặn việc thật ít nhất một lần:

- `apps/api/src/modules/media/**` — `plan/02-vendor-catalog.md` §2.4 bỏ upload ảnh sản phẩm vì vùng này không có chủ; `LANES.md` §3 Q18 vẫn ghi "chờ lane `media`". `plan/07-vendor-compliance-aftersales.md` §2 dựng bề mặt media cho gian hàng và **giao việc đó cho lane `contract`**, vì nó đi kèm một migration RLS. Đây là một ngoại lệ có chủ ý cho một lần, không phải lời tuyên bố rằng `media` thuộc `contract`.
- `apps/api/src/modules/promotions/**` — flash sale, hiện chỉ có bề mặt admin. Voucher của gian hàng **không** đặt ở đây mà ở `modules/vendors/**` (lane `vendor-ops`), vì bảng `vendor_vouchers` mang `vendor_id` và cô lập theo gian hàng, khác hẳn mô hình của flash sale cấp sàn.

---

## 3. Đồ thị phụ thuộc

```
                 ┌─────────────┐
                 │  contract   │  reference data + DTO + just contract
                 └──────┬──────┘
                        │ cần cho wizard bước 4 (địa chỉ, ngân hàng)
     ┌──────────────────┼───────────────────┐
     │                  │                   │
┌────▼──────────┐  ┌────▼────┐        ┌─────▼────┐
│ ui-foundation │→ │ vendor  │        │  admin   │
└────┬──────────┘  └────┬────┘        └─────┬────┘
     │ primitive        │                   │
     │                  └─────────┬─────────┘
     │                            │
     │                       ┌────▼────┐
     └──────────────────────→│   qa    │
                             └─────────┘

auth-polish ── độc lập, chạy được bất cứ lúc nào

vendor-catalog ─┐
admin-vendors  ─┼─ đợt ba: cần ui-foundation đã merge, không cần vendor/admin
admin-users    ─┘

đợt bốn — bề mặt tự phục vụ của gian hàng:

  vendor-ops  §4.1 voucher ─────┐  không phụ thuộc gì, chạy ngay
  vendor-ops  §4.3 hồ sơ ───────┤
  vendor-catalog §4.4a/c/d ─────┘

  contract: RLS + trigger products_reviews ──→ vendor-ops §4.2 trả lời đánh giá

  contract: media_assets.vendor_id + RLS ─┬─→ vendor-ops: chứng nhận ATTP
  contract: bảng vendor_certifications ───┤
  contract: bảng support_tickets ─────────┴─→ vendor-ops: hậu mãi, logo
```

**Chạy song song được ngay từ đầu:** `contract`, `ui-foundation`, `auth-polish` — ba lane, ba vùng file rời nhau.

**Chạy song song ở đợt hai:** `vendor` và `admin` — sau khi `ui-foundation` đã merge primitive mà cả hai cần, và `contract` đã merge reference data.

**Đợt ba — ba lane chưa có plan:** `vendor-catalog`, `admin-vendors`, `admin-users`. Ba lane này phủ ba entry sidebar hiện chưa có route (§9). Chúng **chưa có file plan**, nên mỗi lane bắt đầu bằng pha khảo sát của Opus — xem §10. Chúng không phụ thuộc `vendor` hay `admin`, nên chạy song song được ngay sau `ui-foundation`.

**Đợt bốn — một lane mới, hai file plan:** `vendor-ops`, theo [`plan/06-vendor-selfserve.md`](../../plan/06-vendor-selfserve.md) (bốn tính năng không cần bảng mới) rồi [`plan/07-vendor-compliance-aftersales.md`](../../plan/07-vendor-compliance-aftersales.md) (ba tính năng cần migration). Đợt này phủ bốn trong bảy mục sidebar mà Figma `61:4211` vẽ cho gian hàng. **Ba mục còn lại — Tổng quan, Đơn hàng, Doanh số — không thuộc đợt bốn**, vì cả ba đứng trên một domain chưa tồn tại: không có bảng `orders`, không có bảng payout, không có module `orders` trong `apps/api/src/modules/`. `apps/web/src/app/navigation/nav.ts:112-126` đã ghi đúng điều đó bằng `inSidebar: false` kèm lý do.

**`qa` chạy cuối**, nhưng test của từng lane do chính lane đó viết (rule 12 §I.1 và plan §12 mục 11). Lane `qa` chỉ lo E2E xuyên lane.

---

## 4. Worktree và nhánh

Một lane một worktree, một nhánh. Không hai agent trên cùng working tree.

```bash
git worktree add ../OCOPify-contract      -b feat/lane-contract
git worktree add ../OCOPify-ui            -b feat/lane-ui-foundation
git worktree add ../OCOPify-vendor        -b feat/lane-vendor
git worktree add ../OCOPify-admin         -b feat/lane-admin
git worktree add ../OCOPify-auth          -b feat/lane-auth-polish
```

Tất cả nhánh ra từ `feat/vendor-admin`.

**Hạ tầng dùng chung, không nhân bản:** `just up` một lần ở worktree gốc. Postgres 5432, Redis 6379, Mailpit 1025/8025, MinIO 9000/9001 dùng chung cho mọi lane. Hai agent cùng `just db-migrate` là tranh migration — chỉ lane `contract` được chạy migration.

**Port dev:** `just web` mặc định một port. Lane thứ hai trở đi đặt `--port` khác, hoặc không chạy dev server và dựa vào test.

**`pnpm install`:** chỉ chạy ở worktree gốc khi `package.json` đổi; `.pnpm-store` dùng chung nên các worktree khác chỉ cần `just install`.

**Migration:** chỉ lane `contract` chạy `just db-generate` và `just db-migrate`. Lane khác cần cột mới thì viết đặc tả cột vào `LANES.md` cột `Chặn bởi` và chờ — hai lane cùng sinh migration là hai file cùng số thứ tự, và Drizzle không gộp được.

---

## 5. Thứ tự merge

Merge theo thứ tự này, mỗi lần merge xong thì các lane còn lại rebase:

1. `contract` — vì nó sinh `openapi.json` + `generated.ts`, mọi lane web đọc type từ đó.
2. `ui-foundation` — primitive và token.
3. `auth-polish` — nhỏ, độc lập, merge sớm để không nằm lâu.
4. `vendor` rồi `admin` — hoặc đổi chỗ, hai lane này không phụ thuộc nhau.
5. `vendor-catalog`, `admin-users` — hai lane backend, merge cách nhau, mỗi lần merge xong thì lane còn lại rebase và chạy lại `just contract`.
6. `admin-vendors` — frontend thuần, merge lúc nào cũng được.
7. `vendor-ops` — đợt bốn. Merge sau `contract` của cùng đợt (migration RLS `products_reviews`, `media_assets.vendor_id`, hai bảng mới), và sau `vendor-catalog` nếu hai lane cùng mở, vì `plan/06` §4.4 giao bốn việc nhỏ cho `vendor-catalog` trên `modules/products/**`.
8. `qa`.

**Sau mỗi merge, các lane đang mở phải:** `git rebase origin/feat/vendor-admin` → `pnpm --filter @repo/shared-types build` → `just typecheck`. Bỏ bước build `shared-types` thì typecheck không thấy schema mới (HANDOFF §2).

---

## 6. Điểm conflict đã biết

| File                                             | Vì sao dễ conflict                                | Cách tránh                                                                                                                                  |
| :----------------------------------------------- | :------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/src/app/router.tsx`                    | mọi lane đều muốn thêm route                      | `ui-foundation` khai **sẵn** cả 6 route của plan §3 ngay đợt một, trỏ vào page rỗng; lane tính năng chỉ điền ruột page                      |
| `apps/web/src/app/navigation/nav.ts`             | mỗi lane một entry menu                           | như trên — khai sẵn toàn bộ registry                                                                                                        |
| `globals.css` `@theme`                           | hai lane thêm token cùng lúc                      | chỉ `ui-foundation` thêm token; lane khác xin qua `LANES.md`                                                                                |
| `packages/shared-types/src/domain/*.schema.ts`   | vendor và admin cùng cần field mới                | chỉ `contract` sửa                                                                                                                          |
| `apps/web/src/lib/i18n/locales/{vi,en}/*.json`   | nhiều lane thêm key                               | một namespace một lane; không ai sửa namespace của lane khác                                                                                |
| `apps/api/src/modules/<tên>/**`                  | nhiều lane backend                                | lane sở hữu đúng module của mình. `contract` sở hữu `vendor-applications`; `vendor-catalog` sở hữu `products`; `admin-users` sở hữu `users` |
| `apps/api/src/core/**`, `apps/api/src/common/**` | tầng dùng chung của API                           | chỉ `contract`. Lane khác gửi yêu cầu qua `LANES.md`                                                                                        |
| `packages/api-contract/**` (file sinh)           | mỗi lane backend đều chạy `just contract`         | không ai sửa tay. Conflict trên `generated.ts` và `openapi.json`: rebase rồi **chạy lại** `just contract`, không merge tay                  |
| `apps/api/drizzle/**`                            | hai migration cùng số thứ tự                      | chỉ `contract` chạy `just db-generate`                                                                                                      |
| `plan/HANDOFF.md`                                | mọi lane đều cập nhật trạng thái                  | lane ghi vào `docs/ai/LANES.md` (một dòng một lane); `HANDOFF.md` chỉ do agent điều phối tổng hợp                                           |
| `apps/api/src/modules/vendors/vendors.module.ts` | `contract` trả nợ §4n, `vendor-ops` thêm provider | ngoại lệ có chủ ý: `contract` merge trước, `vendor-ops` rebase rồi mới thêm dòng của mình. Hai lane không ghi cùng lúc                      |

---

## 7. Phase gate

Không lane nào bước sang phase sau khi gate của phase trước chưa xanh.

### Gate 0 — trước khi mở lane (agent điều phối, Opus)

- [ ] `just typecheck`, `just lint`, `just test` xanh trên `feat/vendor-admin`.
- [ ] `node scripts/check-ui-conventions.mjs` ghi lại **con số cơ sở** vào `LANES.md` (hiện 864). Lane nào làm số này tăng là fail.
- [ ] `LANES.md` đã có 6 dòng lane với chủ, nhánh, phạm vi, câu hỏi mở.
- [ ] 3 câu hỏi mở của plan §14 đều đã chốt (số 1 và 2 theo HANDOFF §5; số 3 — giới hạn file 10MB — theo [DR-0001](decisions/0001-gioi-han-file-upload-10mb.md)). Không mở lại.

### Gate 1 — hết đợt một (`contract`, `ui-foundation`, `auth-polish`)

- [ ] `just contract` đã chạy, `openapi.json` + `generated.ts` đã commit.
- [ ] Endpoint reference data trả dữ liệu thật; `TODO(provinces)` trong `use-apply-form.ts` đã xoá.
- [ ] 6 route của plan §3 có mặt trong `router.tsx`, guard bằng `checkAbility`, không thêm `allowedRoles` rời.
- [ ] Mọi primitive mà plan §4 liệt kê đã có hoặc đã ghi DR giải thích vì sao không cần.
- [ ] Số vi phạm `lint-ui` ≤ con số cơ sở.

### Gate 2 — hết đợt hai (`vendor`, `admin`)

- [ ] Wizard chạy hết 4 bước trên dữ liệu thật, upload qua MinIO 3 nhịp.
- [ ] `ApplicationStatusPage` in hạn SLA dạng ngày + thứ, không in "trong 24 giờ".
- [ ] ApprovalsTab: 6 trạng thái của `data-table`, filter/phân trang trên URL, không cột nào `sortable` khi `QueryVendorApplicationsDto` chưa allow-list.
- [ ] Ba hành động admin gửi mail thật, đọc được ở Mailpit `:8025`.
- [ ] Màn SLA quá hạn (Figma `504:50363`) có dải cảnh báo + 3 thẻ KPI.
- [ ] Chạy được ở 390px: gutter 16px, không scroll ngang, control 44px.

### Gate 3 — đóng tính năng

- [ ] 5 kịch bản E2E của plan §13 bước 10 xanh.
- [ ] `just verify` exit `0`.
- [ ] 864 vi phạm `lint-ui` về 0, rồi bật `--color-*: initial` và thêm `lint-ui` vào recipe `verify` **trong cùng một PR**.
- [ ] `plan/HANDOFF.md` cập nhật; mọi DR trong `docs/ai/decisions/` có trạng thái cuối.

---

## 8. Nhịp một phiên agent

```
1. Đọc  docs/rules/12-ai-agent-protocol.md  (luật)
2. Đọc  docs/ai/LANES.md  → lane của mình, việc tiếp theo, chặn bởi gì
3. Đọc  plan/01-plan.md mục tương ứng + plan/HANDOFF.md
4. codegraph_explore trên vùng sắp sửa → đọc blast radius
5. [Figma] nạp skill figma-design-to-code → get_design_context
6. Viết Decision Record cho mọi quyết định hình thức  ← TRƯỚC khi code
7. Code
8. just typecheck && just lint && node scripts/check-ui-conventions.mjs
9. Viết test của lane mình
10. Cập nhật docs liên quan (rule 12 §D4) + LANES.md dòng của mình
11. Commit theo Conventional Commits, không dòng attribution AI
```

Bỏ bước 6 là vi phạm rule 12 §D3. Bỏ bước 10 là bắt phiên sau dò lại từ đầu.

---

## 9. Ba entry sidebar chưa có route

`apps/web/src/app/navigation/nav.ts` khai `inSidebar: true` cho bốn đường mà `router.tsx` chưa đăng ký. `router.tsx` có `<Route path="*" element={<Navigate to="/" replace />} />`, nên bấm vào bất kỳ entry đó đẩy người dùng về trang chủ — không phải 404, không phải màn "đang xây". Lỗi chỉ lộ với người **có** quyền, tức đúng nhóm sẽ demo.

| Entry              | Lane phủ nó                                                                                                                                                            |
| :----------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/vendor/products` | `vendor-catalog`                                                                                                                                                       |
| `/admin/vendors`   | `admin-vendors`                                                                                                                                                        |
| `/admin/users`     | `admin-users`                                                                                                                                                          |
| `/vendor/orders`   | **không lane nào** — chưa có module `orders` trong `apps/api/src/modules/`. `ui-foundation` đặt `inSidebar: false` cho riêng entry này, kèm DR, và bật lại khi có lane |

Ba entry đầu: giữ `inSidebar: true`, vì lane của chúng mở trong cùng đợt. Nếu đợt ba bị hoãn, `ui-foundation` tắt cả bốn.

**Đã xử lý ngày 2026-10-17** ([DR-0007](decisions/0007-bon-entry-sidebar-chua-co-route.md)):

- `/vendor/orders` nay `inSidebar: false`. Entry vẫn trong registry nên `guardFor` còn trả lời cho đường đó.
- Ba đường còn lại giữ `inSidebar: true` và **đã có route thật** trong `router.tsx`, trỏ vào `app/components/under-construction.tsx` — trang in tên mục lấy từ `labelKey` của chính entry, cộng câu `nav.comingSoon`. Lane đợt ba chỉ thay `element` của route mình, không ai thêm route mới vào file hội tụ.
- `apps/web/test/nav-registry.test.tsx` khẳng định mọi entry `inSidebar: true` đều có route đăng ký, nên lần tới ai thêm entry mà quên route là test đỏ, không phải một lần bấm vào mới biết.

**Năm entry mới của đợt bốn (2026-10-22).** `plan/06` §6 và `plan/07` §6 đặc tả chúng; lane
`ui-foundation` là nơi thi công, lane `vendor-ops` ghi phụ thuộc vào `LANES.md` cột `Chặn bởi`:

| Route                          | `labelKey`             | Nhãn vi              | `can`              | Nhóm     |
| :----------------------------- | :--------------------- | :------------------- | :----------------- | :------- |
| `/vendor/promotions`           | `vendorPromotions`     | Ưu đãi               | `update` `Vendor`  | `vendor` |
| `/vendor/reviews`              | `vendorReviews`        | Chăm sóc khách hàng  | `manage` `Product` | `vendor` |
| `/vendor/settings`             | `vendorSettings`       | Thông tin cửa hàng   | `read` `Vendor`    | `vendor` |
| `/vendor/certifications`       | `vendorCertifications` | Hồ sơ sao & ATTP     | `update` `Vendor`  | `vendor` |
| `/admin/vendor-certifications` | `adminCertifications`  | Thẩm định chứng nhận | `manage` `all`     | `admin`  |

Bốn entry `vendor` đặt `requiresActiveVendor: true`. Nhãn phải vào `nav.json` của **cả hai** locale
trong cùng commit, nếu không là gãy kiểm tra parity i18n. `/vendor/orders` vẫn `inSidebar: false`:
đợt bốn không đụng tới nó, vì `orders` vẫn chưa tồn tại.

---

## 10. Lane chưa có plan — pha khảo sát đi trước pha thi công

`vendor-catalog`, `admin-vendors`, `admin-users` **không** có file plan. Không agent nào được mở editor và bắt đầu viết page cho chúng. Mỗi lane đi qua hai pha, hai model, hai PR.

### Pha A — khảo sát và viết plan (Opus, agent `ocopify-architect`)

Đầu ra của pha A là **một file** `plan/0N-<ten-lane>.md` và không có dòng code sản phẩm nào. Thứ tự làm:

1. **Đọc luật và khung:** `docs/rules/12-ai-agent-protocol.md`, `docs/ai/00-orchestration.md`, `docs/ai/LANES.md` dòng lane.
2. **Đọc nguồn chân lý nghiệp vụ**, theo thứ bậc rule 12 §A1: `docs/business-docs/OCOPify_Functional_Specification.md`, `docs/business-docs/handover_docs/` (nhất là `03_Product_Backlog.md`, `04_API_Integration_Matrix.md`, `06_Information_Architecture_Screens.md`), `docs/adr/`, `docs/rules/`.
3. **Khảo sát backend đang có** bằng `codegraph_explore`, không bằng grep. Câu phải trả lời được: endpoint nào đã tồn tại, guard của nó là gì, ability nào cho phép, service nào dùng lại được, RLS `accessMode` nào áp. Kết luận ghi kèm `file:line`.
4. **Khảo sát frontend đang có:** primitive nào trong `shared/ui` đủ dùng, entry nào trong `nav.ts` đã khai, feature nào đã có một phần.
5. **So Figma** theo `docs/ai/03-figma-ui-workflow.md`: tìm section tương ứng trong file `sLdzayGzNkNAJdylyXy7o6`, lấy thứ tự trường, nhãn tiếng Việt, trạng thái rỗng. Không lấy màu, radius, cỡ chữ. Figma không có màn hình tương ứng thì nói rõ trong plan là **không có**, và thiết kế theo primitive đã có — đừng bịa ra là Figma có.
6. **Viết `plan/0N-<ten-lane>.md`** theo đúng bộ khung của `plan/01-plan.md`: nguyên tắc → nợ kỹ thuật chặn đường → route → primitive cần → từng màn hình → hợp đồng dễ sai → state → bảo mật và PII → a11y → i18n → thứ không lấy từ Figma → Definition of Done → thứ tự làm → câu hỏi còn mở.
7. **Mọi quyết định nghiệp vụ gặp trên đường** (quyền được làm gì, trạng thái nào chuyển được sang trạng thái nào, ai duyệt cái gì) đi vào mục "Câu hỏi còn mở" của plan **và** `LANES.md` §3 — rule 12 §D2, agent không tự chốt.
8. **Gate pha A:** người đọc plan và chốt các câu hỏi mở. Pha B không bắt đầu trước khi gate này xanh.

### Pha B — thi công (Sonnet, agent `ocopify-implementer`, `ocopify-ui-designer`, `ocopify-test-writer`)

Chạy đúng như ba lane đợt hai: đọc plan của lane mình, `codegraph_explore` trước khi sửa, DR trước khi quyết định hình thức, chỉ sửa file trong cột `Sở hữu`, gate `/gate` trước khi nói xong.

### Vì sao tách hai pha

Lane đợt hai có plan vì một phiên Opus đã khảo sát trước và viết `plan/01-plan.md`. Ba lane này chưa ai khảo sát. Thi công không có plan nghĩa là agent vừa đoán nghiệp vụ vừa viết code — và nghiệp vụ đoán sai thì không hiện ra ở `just verify`, nó hiện ra khi một hợp tác xã mất quyền sửa sản phẩm của chính mình.

### Điểm khởi đầu khảo sát

Không phải kết luận, chỉ là nơi để bắt đầu đọc. Pha A phải tự xác minh lại từng dòng.

| Lane             | Nơi bắt đầu đọc                                                                                                                                                                                                                                                                             |
| :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `vendor-catalog` | `apps/api/src/modules/products/admin-products.controller.ts` (13 endpoint, `@CheckPolicies((ability) => ability.can('manage', 'all'))`), `product-publication.service.ts` (7 điều kiện xuất bản), `packages/shared-types/src/auth/ability.ts:81` (`can('manage', 'Product', { vendorId })`) |
| `admin-vendors`  | `apps/api/src/modules/vendors/admin-vendors.controller.ts` (5 endpoint), `dto/update-vendor-operation.dto.ts`                                                                                                                                                                               |
| `admin-users`    | `apps/api/src/modules/` — **không có module `users`**; `apps/api/src/core/database/schema/users.ts`, `audit-logs.ts`, và policy `users_access_policy` trong `apps/api/drizzle/0000_spicy_phalanx.sql:112`                                                                                   |
