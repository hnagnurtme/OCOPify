---
id: DR-0018
title: '`/admin/products` dựng một route năm tab, hai hành động xuất bản nằm trên hàng, và `isFeatured` chỉ đặt được trong panel chi tiết'
status: Đã chốt
date: 2026-10-17
lane: vendor-catalog
author: UI Designer / Opus 5
scope: apps/web/src/features/admin-products/**, apps/web/src/lib/i18n/locales/{vi,en}/adminProducts.json, apps/web/src/lib/i18n/index.ts (bốn dòng), apps/web/src/app/router.tsx (một route), apps/web/src/app/navigation/nav.ts (một entry + mở rộng `NavRequirement.subject`), apps/web/test/admin-products-*.test.tsx
---

## Bối cảnh

Pha frontend của màn Kiểm duyệt Sản phẩm, đã chốt nghiệp vụ ở
[DR-0016](0016-man-kiem-duyet-san-pham-cua-san.md) và quyền ở
[DR-0012](0012-quyen-tren-san-pham-cua-gian-hang.md). Backend đã có 13 endpoint `admin/products*`,
tất cả gác `can('manage','all')`; `AdminProductSummary` vừa được mở rộng đủ mười hai trường và
`QueryAdminProductsDto` nay allow-list năm field `sortBy`.

Không có node Figma nào cho màn này — bảng node `docs/ai/03-figma-ui-workflow.md` §1 không liệt kê
màn kiểm duyệt sản phẩm. Hình thức vì thế lấy từ `features/compliance-review/**` (màn thẩm định hồ
sơ HTX, cùng loại công việc) và từ bộ bảng dùng chung `shared/ui/table/` theo rule 11 §D8. Màn gian
hàng `/vendor/products` ([DR-0014](0014-be-mat-quan-san-pham-cua-gian-hang.md)) là bề mặt song
song, nên mọi chỗ hai màn gặp nhau — tab, cột, panel, định dạng tiền — phải không mâu thuẫn với nó.

## Quyết định

**Một route, năm tab mở ở hàng đợi, hành động xuất bản nằm trên hàng, và lý do 422 in nguyên văn.**

| #   | Quyết định                                                                                                                                                                                                                                                                  |
| :-- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Trạng thái màn hình nằm trên đúng năm search param: `tab`, `page`, `q`, `sort`, `product`. Không param thứ sáu, không state điều hướng trong `useState`                                                                                                                     |
| 2   | Năm tab theo thứ tự `Chờ duyệt` · `Bản nháp` · `Đang bán` · `Lưu kho` · `Tất cả`; mặc định là `Chờ duyệt` (`PENDING_REVIEW`), đúng DR-0016                                                                                                                                  |
| 3   | `empty` chỉ dựng ở tab `Tất cả` khi không có `q`. Mọi tình huống không có dòng khác là `no-results`                                                                                                                                                                         |
| 4   | Nút của `no-results` là `Xem tất cả sản phẩm` và ghi `tab=all` vào URL, **không** phải `Xoá bộ lọc` về URL rỗng — URL rỗng là tab `Chờ duyệt`, tức xoá bộ lọc mà vẫn còn bộ lọc                                                                                             |
| 5   | Mười cột: Sản phẩm · Gian hàng · Ngành hàng · Hạng sao · Giá · Tồn · Trạng thái · Tiêu biểu · Cập nhật · Hành động. `sortable` đúng bốn cột có `id` nằm trong allow-list (`name`, `priceMinor`, `stockQuantity`, `updatedAt`); `createdAt` là sort mặc định và không có cột |
| 6   | `vendorName === null` in `Chưa dựng được tên gian hàng` cộng tám ký tự đầu của `vendorId` trong `CodeCell`, không bao giờ in UUID trần như thể đó là tên                                                                                                                    |
| 7   | `Duyệt hiển thị` và `Khoá / Gỡ hiển thị` nằm trong ô Hành động của từng hàng, cả hai luôn hiện, `disabled` kèm `title` nói lý do khi trạng thái không cho. Không chờ 409/422 để biết                                                                                        |
| 8   | Cả hai đi qua `ConfirmDialog` — một instance duy nhất ở tầng trang, điều khiển bằng một `useState` mang `{ id, name, kind }`                                                                                                                                                |
| 9   | Lỗi của hành động xuất bản in vào một `Alert tone="danger"` dưới `PageHeader`, mang `problem.detail` **nguyên văn** cộng tên sản phẩm. Không phải toast                                                                                                                     |
| 10  | Panel `?product=<uuid>` chỉ đọc với thuộc tính, biến thể, chứng nhận, ảnh — và là bề mặt **duy nhất** đặt `isFeatured` / `featuredSortOrder`, bằng `CheckboxField` + `NumberField` cộng một nút `Lưu` gọi `PATCH`                                                           |
| 11  | `featuredSortOrder` `disabled` khi `isFeatured` chưa bật: một thứ tự sắp xếp cho một sản phẩm không nổi bật là một con số không có nghĩa                                                                                                                                    |
| 12  | `Lưu kho` (`DELETE /admin/products/{id}`) nằm ở chân panel, không nằm trên hàng. Hai hành động xuất bản không lặp lại trong panel                                                                                                                                           |
| 13  | Không lọc `vendorSlug`, `categoryId`, `isFeatured` trong đợt này; chỉ `status` (tab) và `search`                                                                                                                                                                            |
| 14  | `NavRequirement.subject` mở rộng thành `Subject \| 'all'`, và entry mới hỏi `{ action: 'manage', subject: 'all' }`                                                                                                                                                          |

## Vì sao

**Quyền (số 14).** Đây là chỗ dễ sai nhất của màn này. `PLATFORM_ADMIN` giữ `can('manage','all')`
nên trả lời **có** cho mọi câu hỏi trong registry; ngược lại mọi thành viên gian hàng ACTIVE giữ
`can('manage','Product', { vendorId })`, và CASL **bỏ điều kiện** khi câu hỏi chỉ mang tên kiểu —
đúng cái bẫy `docs/rules/07-security.md` §B2 nêu. Nghĩa là `{ action: 'manage', subject: 'Product' }`
sẽ mở màn kiểm duyệt của sàn cho chủ nhiệm HTX. Câu hỏi duy nhất chỉ `PLATFORM_ADMIN` thoả là
`manage all`, và `'all'` đã hợp lệ ở tầng type: `AbilitySubject` trong
`packages/shared-types/src/auth/ability.ts:22` có `'all'` trong union, nên không cần ép kiểu ở đâu.

**Tab mặc định `Chờ duyệt` (số 2, 3, 4).** DR-0016 đã chốt: hàng đợi kiểm duyệt là lý do màn này
tồn tại, nên mở trang ra phải thấy việc phải làm. Hệ quả là một bộ lọc luôn được áp ngay lần đầu,
tức `empty` không bao giờ đạt được ở tab mặc định — đó là chính xác lý do DR-0014 chọn `Tất cả` làm
tab mặc định cho màn gian hàng. Hai màn khác nhau ở đây vì người dùng khác nhau: một HTX mở trang
để xem hàng của mình (nên cần thấy tất cả), một cán bộ sàn mở trang để duyệt (nên cần thấy hàng
đợi). `empty` vẫn dựng được, chỉ là ở tab `Tất cả`.

Và vì URL rỗng **là** một bộ lọc, nút của `no-results` không thể là `Xoá bộ lọc`: bấm xong vẫn còn
bộ lọc, màn hình vẫn rỗng, và người dùng kết luận nút hỏng. `Xem tất cả sản phẩm` ghi `tab=all` nói
đúng việc nó làm.

**Hành động trên hàng (số 7, 8, 12).** Công việc của màn này là triage: cán bộ quét hàng đợi và
quyết định từng dòng. Bắt mở panel để duyệt là bắt thêm hai cú bấm cho mỗi dòng trong một hàng đợi
có thể dài hai mươi dòng. Hai nút vì thế nằm ngay trong ô Hành động.

Cả hai luôn hiện và `disabled` kèm lý do, chứ không bị ẩn: rule 11 §E3 và `CanAction` cùng nói một
điều — một nút biến mất đọc như "sản phẩm này không có hành động nào", trong khi một nút mờ kèm
`title` nói "chưa tới lúc, vì …". `Duyệt hiển thị` bật khi `DRAFT` hoặc `PENDING_REVIEW`;
`Gỡ hiển thị` bật khi `PUBLISHED`. Backend từ chối phần còn lại, nên để bấm được là hứa một việc
rồi trả về lỗi.

Hai hành động **không** lặp lại ở chân panel, theo rule 11 §E3: hai control cùng tên trên cùng một
trang làm trình đọc màn hình và test đều phải đoán. Panel đóng trả focus về link của hàng vừa mở
(`useModalBehaviour`), mà hai nút nằm ngay trên hàng đó — đường đi từ "đã xem ảnh và chứng nhận"
tới "duyệt" là một lần Escape.

**Lý do 422 in nguyên văn (số 9).** `ProductPublicationService` kiểm bảy điều kiện và trả một câu
cụ thể cho từng điều kiện: `product-publication.service.ts:41` (HTX chưa `READY_FOR_SALE`), `:74`
(biến thể mặc định giá ≤ 0), `:87` (thiếu ảnh công khai đã xác thực), `:104` (thiếu chứng nhận OCOP
còn hiệu lực)… Nuốt chúng thành "Không xuất bản được" là bỏ đi toàn bộ giá trị của bảy lần kiểm:
cán bộ sẽ phải mở panel, đoán, rồi thử lại. Một `Alert` dưới header giữ câu đó trên màn hình cho
tới hành động tiếp theo; một toast thì tự tắt sau vài giây, và những câu này dài hơn một dòng toast.

**`isFeatured` chỉ ở panel (số 10, 11).** DR-0014 số 14 chốt bề mặt gian hàng **chỉ in** hai trường
này, không bao giờ cho sửa; nguyên tắc đó đứng được là vì có đúng một nơi sửa được, và đây là nơi
đó. Đặt chúng thành cột bật/tắt trong bảng thì một lần bấm lệch hàng là một sản phẩm lên trang chủ.

**Năm param (số 1, 13).** `vendorSlug` không có bộ chọn (không có endpoint danh sách gian hàng rút
gọn nào thuộc lane này), `categoryId` cần gọi thêm `/api/v1/categories` cho một bộ lọc chưa ai đòi,
và `isFeatured` đã có cột in ra. Thêm param thứ sáu để lọc một thứ xem được bằng mắt là thêm một
bề mặt phải bảo trì.

## Phương án đã loại và vì sao

| Phương án                                                    | Vì sao loại                                                                                                          |
| :----------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `{ action: 'manage', subject: 'Product' }` cho entry sidebar | CASL bỏ điều kiện với câu hỏi mức kiểu, nên chủ nhiệm HTX cũng thoả — lỗi đúng kiểu rule 07 §B2 cảnh báo             |
| Kiểm `role === 'PLATFORM_ADMIN'` trong registry              | Registry nói bằng câu hỏi ability, không bằng tên role (nav.ts đầu file); `manage all` diễn đạt đúng điều cần hỏi    |
| Tab mặc định `Tất cả` như màn gian hàng                      | DR-0016 chốt hàng đợi là lý do màn tồn tại; mở ra không thấy việc phải làm là mất chính công dụng của màn            |
| Nút `no-results` là `Xoá bộ lọc` về URL rỗng                 | URL rỗng là tab `Chờ duyệt`, tức vẫn còn bộ lọc; nút đọc như hỏng                                                    |
| Ẩn nút khi trạng thái không cho                              | Rule 11 §E3: nút vắng mặt đọc như "không có hành động nào"; nút mờ kèm `title` nói được vì sao                       |
| Hai hành động xuất bản chỉ nằm trong panel                   | Triage hai mươi dòng thành bốn mươi cú bấm                                                                           |
| Lặp lại hai hành động ở cả hàng và chân panel                | Hai control cùng tên trên một trang; rule 11 §E3                                                                     |
| Toast cho lỗi 422                                            | Bảy câu lý do dài hơn một dòng toast và tự tắt trước khi đọc xong                                                    |
| Gộp bảy lý do 422 thành một câu chung                        | Bỏ toàn bộ giá trị của bảy lần kiểm; cán bộ phải đoán rồi thử lại                                                    |
| `isFeatured` thành cột bật/tắt trong bảng                    | Một lần bấm lệch hàng là một sản phẩm lên trang chủ                                                                  |
| Thêm `AdminProductsPage` vào `features/vendor-catalog`       | Hai bề mặt, hai bộ endpoint, hai luật nghiệp vụ (DR-0016); một feature cho cả hai là nơi `if (isAdmin)` sẽ xuất hiện |
| Dùng `format.ts` của `features/vendor-catalog`               | Không được export qua `index.ts` của feature đó, và cross-feature import bị `no-restricted-imports` chặn             |
| Sửa tồn kho tại chỗ như màn gian hàng                        | Bề mặt sàn không bao giờ sửa tồn kho của ai (DR-0016); `admin/product-variants` có nhưng không thuộc việc kiểm duyệt |

## Phạm vi ảnh hưởng

- File chạm: `apps/web/src/features/admin-products/**` (13 file, mới),
  `apps/web/src/lib/i18n/locales/{vi,en}/adminProducts.json` (mới),
  `apps/web/src/lib/i18n/index.ts` (đúng bốn dòng),
  `apps/web/src/app/router.tsx` (một `lazy()` + một `<Route>`),
  `apps/web/src/app/navigation/nav.ts` (một entry + `NavRequirement.subject` rộng thêm `'all'`),
  `apps/web/src/lib/i18n/locales/{vi,en}/nav.json` (một key `adminProducts`),
  `apps/web/test/admin-products-list.test.tsx` + `admin-products-actions.test.tsx` (mới).
- Blast radius của `NavRequirement`: `navRequirementFor`, `navEntryFor`, `guardFor`,
  `visibleNavEntries` — bốn hàm cùng file; call site là `sidebar.tsx` và `route-guard.tsx`, cả hai
  truyền `entry.can` nguyên khối nên không đổi. `ability.can` nhận `'all'` sẵn
  (`AbilitySubject` trong `packages/shared-types/src/auth/ability.ts:22`), nên không có ép kiểu nào.
- `apps/web/test/nav-registry.test.tsx` có một mảng `REGISTERED_PATHS` liệt kê đường dẫn mà
  `router.tsx` đăng ký, và test khẳng định mọi entry `inSidebar` phải nằm trong mảng đó. Thêm một
  dòng sidebar mà không thêm dòng vào mảng là test đỏ, nên file đó nhận **đúng một dòng**
  `'/admin/products',`. Không sửa gì khác trong file.
- Có đổi hợp đồng API / schema không: **không**. Mọi kiểu response lấy từ `@repo/api-contract`;
  `admin-products/types.ts` chỉ hẹp lại các cột nullable mà `openapi-typescript` render thành
  `T | unknown`, bằng kiểm tại runtime trong `normalize.ts` chứ không bằng `as`.

## Lệch Figma (nếu có)

| Figma                                                 | Dùng thay                                                                 | Vì sao                                                                                      |
| :---------------------------------------------------- | :------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------ |
| Không có node nào cho màn Kiểm duyệt Sản phẩm         | Bố cục của `features/compliance-review/**` + bộ bảng `shared/ui/table/`   | Bảng node `docs/ai/03-figma-ui-workflow.md` §1 không có màn này; không bịa nội dung         |
| Nhãn IA `[Khóa/Từ chối]`                              | `Khoá / Gỡ hiển thị`                                                      | Endpoint là `DELETE .../publication`, đưa về `DRAFT` — không phải một lần từ chối vĩnh viễn |
| Trường IA `Hạn sử dụng cam kết`, `Phân loại tươi/khô` | `shelfLifeDays` của biến thể trong panel; không có cột phân loại tươi/khô | Hàng tươi sống bị Functional Spec mục 3 nguyên tắc 1 chặn khỏi MVP, nên không có field      |
| Giá và số lượng viết tay                              | `Intl.NumberFormat` theo `i18n.language`                                  | Một cách viết, và để `Intl` quyết (`plan` §10)                                              |
| Ký tự `★` dùng làm icon hạng sao                      | Icon `Star` của `lucide-react` + `text-ocop-star`                         | `lint-ui` C4 chặn glyph dùng làm icon                                                       |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — **không sửa**: lane không thêm primitive, không thêm
      biến thể `cva`, không thêm token nào. Bảng §E2 và thang token §A/§B giữ nguyên
- [x] `docs/ai/LANES.md` — dòng lane `vendor-catalog`
- [x] `docs/ai/decisions/README.md` — một dòng cho DR-0018
