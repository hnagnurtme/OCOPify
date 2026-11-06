---
title: Prompt mở phiên
description: Prompt dán được cho từng lane, kèm phần dạo đầu bắt buộc dùng chung
status: stable
updated: 2026-10-16
owner: Solution Architecture
---

# Prompt mở phiên

> Mỗi lane một phiên, một worktree, một nhánh. Dán **Phần A** rồi dán **Phần B của lane đó**.

---

## Phần A — dạo đầu bắt buộc (mọi lane)

```
Đọc theo thứ tự, không bỏ file nào:
1. docs/rules/12-ai-agent-protocol.md     — luật của agent. Áp dụng tuyệt đối.
2. docs/ai/00-orchestration.md §2, §6     — lane và điểm conflict.
3. docs/ai/LANES.md                       — dòng lane của tôi: việc tiếp theo và cái đang chặn.
4. plan/01-plan.md + plan/HANDOFF.md      — mục liên quan đến lane.

Nguyên tắc cho cả phiên:
- docs/ là nguồn chân lý nghiệp vụ duy nhất. Figma chỉ cho hình thức và logic tương tác.
- Dùng codegraph_explore trước grep/Read. Đọc blast radius trước khi sửa symbol dùng chung.
- Tự quyết toàn bộ tầng hình thức (rule 12 §D1), nhưng viết Decision Record trong
  docs/ai/decisions/ TRƯỚC khi code.
- Không tự quyết nghiệp vụ, DTO, schema, migration, RLS, quyền (rule 12 §D2) — ghi DR
  trạng thái "Đề xuất" rồi dừng, báo tôi.
- Chỉ sửa file trong cột Sở hữu của lane. Cần file lane khác: ghi vào LANES.md cột
  "Chặn bởi", làm việc khác.
- Gate trước khi nói xong: just typecheck && just lint && node scripts/check-ui-conventions.mjs
  (không được thêm vi phạm mới), cộng test của phần vừa viết.
- Trả lời trong chat theo /caveman full. File, commit, PR, docs: văn xuôi bình thường.
- Commit: Conventional Commits, không dòng attribution AI nào (AGENTS.md §19).

Kết thúc phiên: cập nhật dòng lane trong docs/ai/LANES.md — trạng thái, commit cuối,
việc tiếp theo, chỗ đang vỡ.
```

---

## Phần B — theo lane

### `contract` (Opus lập kế hoạch → Sonnet thi công)

```
Lane: contract. Nhánh: feat/lane-contract.
Mục tiêu: HANDOFF §6 mục 3 — reference data cho bước 4 của wizard.

Việc:
1. Endpoint công khai cho provinces / districts / wards / banks. Bảng provinces và
   regions đã có trong apps/api/src/core/database/schema/. Thiếu endpoint.
2. Xoá TODO(provinces) trong apps/web/src/features/vendor-onboarding/pages/use-apply-form.ts
   (chỉ dòng đó — phần còn lại của file thuộc lane vendor; nếu phải sửa thêm thì ghi vào
   LANES.md và dừng).
3. just contract, commit cả openapi.json và generated.ts.
4. pnpm --filter @repo/shared-types build sau mỗi lần đổi schema dùng chung.

Ràng buộc:
- Phân trang / allow-list: theo docs/rules/06-api-design.md.
- Dữ liệu tham chiếu là công khai, nhưng vẫn qua TransactionManager với accessMode 'public'
  (AGENTS.md §4) — public mode là read-only.
- Chỉ lane này được chạy migration và just db-generate.
- Giới hạn file upload đã chốt 10MB (DR-0001). Không mở lại, không hạ theo Figma.
```

### `ui-foundation` (Opus lập kế hoạch → Sonnet thi công)

```
Lane: ui-foundation. Nhánh: feat/lane-ui-foundation.
Mục tiêu: dựng xong tầng nền để lane vendor và admin không phải chạm file hội tụ.

Việc, theo thứ tự:
1. Khai SẴN cả 6 route của plan §3 trong app/router.tsx + toàn bộ entry trong
   app/navigation/nav.ts, trỏ vào page rỗng. Đây là cách tránh conflict đã chốt
   (docs/ai/00-orchestration.md §6). Guard bằng checkAbility, không thêm allowedRoles rời.
2. Rà primitive mà plan §4 liệt kê và plan §5.4 cần (data-table 6 trạng thái, toolbar,
   filter-chips, column-visibility, stacked rows ở mobile). Thiếu cái nào thì port từ
   /Users/anhnon/Viot/rts/apps/web/src/shared/ui/ — chỉ cái thật dùng.
3. Dọn 864 vi phạm lint-ui theo nhóm, mỗi nhóm một commit, bắt đầu từ B4 (h-N w-N → size-N)
   và A2 (radius) vì cơ học, không đổi hình. Phân bố: plan §2.7b.
4. Thay 33 call site của 3 token alias (surface-subtlest, gold-*, text-2xs) rồi xoá block
   alias có TODO(ui-tokens) trong globals.css.
5. Chỉ khi đã về 0: bật --color-*: initial trong @theme VÀ thêm lint-ui vào recipe verify,
   trong CÙNG một PR. Bật sớm là CI đỏ cho mọi lane.

Lane này là chủ duy nhất của: shared/ui/**, globals.css, router.tsx, navigation/**, layouts/**.
Mỗi primitive mới hoặc token mới cần một DR.
```

### `vendor` (Opus lập kế hoạch → Sonnet thi công)

```
Lane: vendor. Nhánh: feat/lane-vendor.
Mục tiêu: plan §5.2 bước 2–4, §8 upload, §5.3 ApplicationStatusPage, luồng NEED_INFO.

Việc:
1. ApplicationStatusPage (plan §5.3): reviewDueAt in ra ngày + thứ trong tuần
   ("Dự kiến có kết quả trước 17:00 thứ Năm 18/10"), không in "trong 24 giờ".
   Banner NEED_INFO + nút Bổ sung thông tin trỏ /vendor/apply?step=<bước chứa field bị trả lại>.
2. Wizard bước 2, 3, 4 (plan §5.2). Bước 3: mỗi chứng nhận là một bản ghi thật trên server
   (POST/PUT/DELETE :id/products), không phải field-array trong RAM.
3. Upload R2 ba nhịp (plan §8). Nhịp 2 KHÔNG đi qua lib/http/client.ts. Nhịp 3 fail thì
   "Thử lại" gọi lại confirm với cùng storageKey, không upload lại.
4. Nộp hồ sơ: dialog liệt kê đúng mục còn thiếu, mỗi mục là link scrollIntoView
   ({ block: 'center' }) + focus(). Không toast "Vui lòng điền đầy đủ".
5. Draft localStorage có TTL, KHÔNG chứa legalRepCccd và số tài khoản ngân hàng (plan §7).
6. Test (HANDOFF §6 mục 5): F5 giữa bước 3 giữ ?step=; submit thiếu field mở dialog và focus
   đúng control; upload fail nhịp 3 thì retry gọi confirm chứ không upload lại.

Ràng buộc:
- Luật validate lấy từ @repo/shared-types (.pick() theo bước, key literal — không mask động,
  xem HANDOFF §4). Type response lấy từ @repo/api-contract.
- Reference data chờ lane contract. Chưa có thì dựng UI với danh sách rỗng và ghi vào LANES.md.
- Bước 2 của wizard rộng hơn Figma, đã chốt — HANDOFF §5 mục 1, đừng mở lại.
- CCCD là PII: không log, không vào query key, không vào draft localStorage.
```

### `admin` (Opus lập kế hoạch → Sonnet thi công)

```
Lane: admin. Nhánh: feat/lane-admin.
Mục tiêu: plan §5.4 và §5.5 — ApprovalsTab, chi tiết hồ sơ, ba hành động.

Việc:
1. ApprovalsTab: data-table trong AdminLayout. Cột mã hồ sơ, tên pháp nhân, loại hình,
   ngày nộp, hạn SLA, trạng thái, hành động.
   - Hạn SLA in thời gian còn lại ("còn 6 giờ", "quá hạn 2 giờ"), không in timestamp thô.
   - Dòng quá hạn: nền destructive-light, không chỉ đổi chữ.
   - Màn SLA quá hạn (Figma 504:50363): dải cảnh báo đỏ trên đầu danh sách + 3 thẻ KPI.
   - Một cột hành động, nhãn đổi theo status: Thẩm định → Xem lại → Xem kết quả.
   - Filter, khoảng ngày, phân trang trên URL search params, map thẳng vào
     QueryVendorApplicationsDto. Phân trang server. Không cột nào sortable khi DTO chưa allow-list.
2. Chi tiết (plan §5.5): hai cột. Trái <dl> thuộc tính + CCCD gốc + tài liệu signed URL mở
   tab mới. Phải: chứng nhận OCOP + timeline events.
3. Ba hành động: RevisionModal (226:15400), RejectModal (226:13721, trạng thái kết thúc nên
   có bước xác nhận thứ hai), accept + toast (226:15451).
4. RevisionModal sinh danh sách field cần bổ sung từ CÙNG VENDOR_APPLICATION_STEPS / stepForField
   mà wizard dùng để highlight. Hai nguồn tách ra là admin tích một field mà ứng viên không
   thấy nó sáng ở đâu.

Ràng buộc:
- CCCD gốc là dữ liệu định danh: không log, không cho vào URL.
- Ba hành động đã gửi mail thật (HANDOFF §2) — verify ở Mailpit :8025 trước khi tin câu toast.
- Một trạng thái một tên ở cả ba nơi: bảng admin, trang ứng viên, email (plan §10).
```

### `auth-polish` (Sonnet)

```
Lane: auth-polish. Nhánh: feat/lane-auth-polish.
Việc (plan §2.5, §2.6, §5.1):
1. Thay href="#support" trong features/auth/components/auth-header.tsx:18 bằng SupportModal
   (hotline + email CSKH) hoặc mailto:. <a href="#"> làm nút là lỗi a11y.
2. /register phân nhánh bằng RoleSelector: "Tôi mua hàng" → form thường;
   "Tôi là chủ thể OCOP / HTX" → đăng ký rồi chuyển /vendor/apply. Cùng một
   POST /auth/register, chỉ khác điểm đến. Lưu ý định vào URL: /register?intent=vendor.
   RoleSelector là role="radiogroup" với aria-checked, không phải hai div bấm được.
3. Sáu component mồ côi: role-selector, customer-banner, vendor-banner, customer-nav,
   vendor-nav, trust-badge. role-selector dùng lại ở việc 2; vendor-banner và vendor-nav dùng
   lại cho /vendor/apply. Bốn cái còn lại: xác nhận bằng blast radius codegraph, không chỗ
   dùng thì xoá kèm DR.
4. Kiểm otp-modal.tsx đã đủ ba trạng thái gửi lại OTP của Figma (chờ gửi lại có đồng hồ,
   có thể gửi lại, đã gửi lại thành công). Thiếu thì bổ sung, đừng dựng modal thứ hai.
```

### `vendor-catalog` / `admin-vendors` / `admin-users` — Pha A: khảo sát và viết plan (Opus)

Ba lane này chưa có plan. Dán prompt dưới đây, đổi tên lane và số thứ tự file plan.

```
Lane: <vendor-catalog | admin-vendors | admin-users>. Nhánh: feat/lane-<ten-lane>.
Pha A. Đầu ra là MỘT file plan, không một dòng code sản phẩm nào.

Đọc docs/ai/00-orchestration.md §10 và làm đúng 8 bước của Pha A ở đó. Tóm lại:
1. Đọc docs/business-docs/ (Functional Specification + handover_docs 03, 04, 06), docs/adr/,
   docs/rules/ — theo thứ bậc nguồn chân lý rule 12 §A1.
2. Khảo sát backend đang có bằng codegraph_explore: endpoint nào tồn tại, guard gì,
   ability nào cho phép, service nào dùng lại được, RLS accessMode nào áp. Ghi kèm file:line.
   Điểm khởi đầu đọc: bảng cuối 00-orchestration.md §10 — là nơi bắt đầu, không phải kết luận.
3. Khảo sát frontend: primitive nào trong shared/ui đủ dùng, nav.ts đã khai entry nào,
   feature nào đã có một phần.
4. So Figma theo docs/ai/03-figma-ui-workflow.md. Figma không có màn hình tương ứng thì
   nói rõ là KHÔNG CÓ và thiết kế trên primitive đã có — đừng bịa là Figma có.
5. Viết plan/0N-<ten-lane>.md theo đúng bộ khung của plan/01-plan.md.
6. Mọi quyết định nghiệp vụ gặp trên đường: đưa vào mục "Câu hỏi còn mở" của plan VÀ
   docs/ai/LANES.md §3. Không tự chốt (rule 12 §D2).
7. Cập nhật dòng lane trong LANES.md.

Dừng sau khi plan xong. Không mở Pha B. Báo tôi danh sách câu hỏi cần chốt.
```

### Ba lane đợt ba — Pha B: thi công (Sonnet)

```
Lane: <ten-lane>. Nhánh: feat/lane-<ten-lane>. Pha B.
Plan đã chốt: plan/0N-<ten-lane>.md. Đọc nó cùng docs/ai/LANES.md dòng lane.

Thi công theo plan, không viết lại plan. Plan bất khả thi hoặc thiếu một quyết định
nghiệp vụ: dừng, ghi vào LANES.md, escalate — rule 12 §F2.

Chỉ sửa file trong cột Sở hữu của lane (00-orchestration.md §2). Lane backend phải chạy
just contract và commit cả openapi.json và generated.ts; conflict trên hai file đó giải
bằng rebase rồi chạy lại just contract, không merge tay. Cần cột DB mới: viết đặc tả vào
LANES.md và chờ lane contract, đừng tự chạy just db-generate.

Gate: /gate.
```

### `qa` (Sonnet viết, Opus review)

```
Lane: qa. Nhánh: feat/lane-qa.
Mục tiêu: 5 kịch bản E2E của plan §13 bước 10 — xem docs/ai/01-agent-roles.md §6.
Chỉ ghi test/** và e2e/**. Test đỏ vì code sai: escalate, không nới test.
Pattern Playwright và Page Object: skill e2e-testing.
```

---

## Đợt bảy — bàn nhân sự sàn (`plan/10`, DR-0043)

Ba lane chạy song song, mỗi lane một phiên, một worktree tách từ `feat/platform-staff-roles`. Dán **Phần A** ở trên, rồi **Phần A7**, rồi **Phần B7 của lane đó**.

### Phần A7 — chung cho ba lane bàn

```
Bối cảnh đợt bảy:
- Đọc plan/10-platform-staff-roles.md toàn bộ, và DR-0043. Pha 0 đã xong: cột
  users.platform_desk, ba subject CASL ComplianceDesk / FinanceDesk / DisputeDesk, ba nhóm
  sidebar, route stub, đăng nhập theo bàn. Mọi câu Q44–Q56 đã chốt (plan/10 §6): không mở lại.
- Tài khoản thử (sau `pnpm db:seed-master`): compliance@, finance@, dispute@example.com;
  admin@example.com là quản trị tổng, thấy mọi bàn.
- Figma: file sLdzayGzNkNAJdylyXy7o6, đọc node bằng MCP figma (get_figma_data). Bảng node của
  từng màn ở plan/10 §2. Số đo lấy từ node, quy về primitive shared/ui và token globals.css
  (rule 12 §B). Không nhân bản sidebar Figma: sidebar dùng chung đã có.
- Không viết E2E Playwright (người dùng chốt 2026-11-06). Gate: typecheck, lint, lint-ui
  không thêm vi phạm, unit + component test, integration test cho endpoint mới.

Quyền:
- Controller mới: @CheckPolicies((a) => a.can('manage', '<Desk của lane>')) ở mức class.
  Không dùng 'manage all', không dùng subject miền (Payout, Order...) — bẫy CASL mức type
  (DR-0018, DR-0043 mục Vì sao 1).
- Nav entry mới (nếu có trang con): cùng subject bàn, group của lane.
- Service đọc chéo vendor: runAsAdmin('<desk>:<việc>', ...), giống vendor-application-review.

Phạm vi được làm: chỉ bước Pha 1 và 2a của lane trong plan/10 §3. Endpoint mới chỉ đọc hoặc
gọi service ghi đã có; KHÔNG migration, KHÔNG sửa schema/** (đó là Pha 3, lane contract).
Thiếu cột/bảng thì: dựng UI phần có dữ liệu, phần thiếu để EmptyState hoặc ẩn, ghi
TODO(<mã Q hoặc bước plan>) và ghi vào LANES.md cột "Chặn bởi".
Endpoint mới đã được người dùng duyệt về phạm vi qua plan/10 §2; hình response do lane chọn
và ghi trong DR của lane.

File hội tụ — luật:
- apps/web/src/app/router.tsx: chỉ đổi element của route thuộc lane (thay <UnderConstruction />
  bằng page). Không thêm/xoá/sắp lại route khác.
- apps/web/src/app/navigation/nav.ts: chỉ thêm entry trong group của lane, cuối group.
- apps/api/src/app.module.ts: KHÔNG sửa — module của lane đã đăng ký sẵn.
- lib/i18n/index.ts: KHÔNG sửa — namespace của lane đã đăng ký sẵn.
- openapi.json + generated.ts: không bao giờ merge tay. Conflict khi rebase: lấy bản nhánh
  đích, chạy lại `pnpm contract:generate`, commit kết quả (plan/09 §2.5).
- docs/ai/decisions/README.md: thêm đúng một dòng cho DR của lane; conflict chỉ là thứ tự dòng.
- docs/ai/LANES.md: chỉ sửa dòng lane của mình trong bảng "Đợt bảy".

Thứ tự trong phiên: (1) /lane báo cáo; (2) đọc node Figma của lane, viết DR số đã giữ chỗ
(bản đồ nhãn + lệch Figma, trạng thái Đã chốt nếu chỉ hình thức); (3) code từng màn, mỗi màn
một commit; (4) gate; (5) cập nhật LANES.md + plan/10 §3.1 dòng của lane; (6) rebase lên
feat/platform-staff-roles trước khi báo xong. Không push, không mở PR khi tôi chưa bảo.
```

### `compliance` — Ban Kiểm duyệt

```
Lane: compliance. Nhánh: feat/lane-compliance. DR giữ chỗ: DR-0044.
Sở hữu: apps/api/src/modules/vendor-applications/**, file mới compliance-* trong
apps/api/src/modules/vendors/, apps/web/src/features/compliance-review/**, locale compliance.json.
Figma: section 222:11156. Sidebar 181:1395 (đã có).

Việc:
1a. Hàng đợi /compliance/applications (225:12208) và chi tiết /compliance/applications/:id
    (225:12949): dựng lại theo Figma trên page đã có. Hai modal RejectModal 226:13721,
    RevisionModal 226:15400; toast 226:15453 sau phê duyệt.
    - Dropdown "Lý do từ chối" chưa có cột lưu mã (Pha 3a): gửi mã + chi tiết ghép vào chuỗi
      `reason` hiện có, TODO(plan10-3a). Không đổi DTO reject.
    - Checkbox "lỗi cần khắc phục" map vào requestedChanges hiện có của request-info.
    - Xác minh API có gửi email khi phê duyệt (Mailpit :8025) trước khi giữ câu toast.
1a'. /compliance/certifications (226:15709): bảng chứng nhận OCOP từ GET
    admin/certification-expiries (đã chuyển sang ComplianceDesk). Nút "Thêm thủ công" nối
    POST admin/products/:id/certifications. Cột thiếu dữ liệu: ghi lệch trong DR-0044.
2a. Tổng quan /compliance (224:11157): endpoint mới GET compliance/summary trong
    modules/vendor-applications (controller mới, ComplianceDesk): hồ sơ chờ duyệt, gian hàng
    hoạt động, OCOP sắp hết hạn, OCOP còn hiệu lực; feed "Hoạt động gần đây" từ
    vendor_application_events; khối "Hồ sơ cần xử lý gấp" từ review_due_at.
Ngoài phạm vi: màn SLA 24h (504:50363) và gia hạn (504:50694) — cần migration 3a/3b.

Ràng buộc: CCCD là PII — không log, không vào URL/query key. Một trạng thái một tên ở bảng,
trang ứng viên và email. Link cũ /admin/vendor-applications* đã redirect, đừng gỡ.
```

### `finance` — Kế toán Sàn

```
Lane: finance. Nhánh: feat/lane-finance. DR giữ chỗ: DR-0045.
Sở hữu: apps/api/src/modules/admin-finance/** (module rỗng đã đăng ký),
apps/web/src/features/finance/** (mới), locale finance.json.
Đọc, không sửa: modules/payments/**, modules/logistics/**, modules/vendor-finance/**,
FinancialLedgerService. Cần đổi chúng: ghi LANES.md và dừng phần đó.
Figma: section 282:9561. Sidebar 181:1396 (đã có).

Việc:
1b. /finance/escrow (287:10604): GET finance/escrow — danh sách đơn con theo
    escrow_status/payout_status, delivered_at, escrow_release_at; tìm theo mã đơn con / gian
    hàng, lọc trạng thái, phân trang server. Chỉ đọc: chưa có nút phong tỏa (Q50 cần cột/audit).
1b'. /finance/refunds (287:11328): GET finance/refunds — danh sách refunds có phân trang,
    lọc reason/status. Card "Hạch toán Đơn Chuyển Hoàn" và hai dialog cần cột Pha 3d: để
    EmptyState, TODO(plan10-3d).
2a. Tổng quan /finance (282:9562): GET finance/summary (tổng giao dịch, số dư ký quỹ
    HOLDING/FROZEN, dự chi giải ngân ELIGIBLE, doanh thu dịch vụ PLATFORM_REVENUE) và
    GET finance/escrow-flow (7 ngày, tiền vào / tiền giải ngân) từ financial_ledger_entries.
    Biểu đồ dùng primitive SeriesChart đã có (DR-0042).
Ngoài phạm vi: /finance/payouts, /finance/tax và màn 504:* — cần migration 3c/3e; để stub.

Ràng buộc: tiền là số nguyên minor unit, format ở UI. Tỷ lệ phí hiển thị từ dữ liệu
sub_orders.commission_*, không ghi cứng 5%/6% (Q56). Kỳ tính theo giờ Asia/Ho_Chi_Minh.
```

### `dispute` — Cán bộ Phân xử

```
Lane: dispute. Nhánh: feat/lane-dispute. DR giữ chỗ: DR-0046.
Sở hữu: apps/api/src/modules/disputes/** (module rỗng đã đăng ký),
apps/web/src/features/disputes/** (mới), locale disputes.json.
Đọc, không sửa: modules/payments/refunds/** (RefundService), modules/logistics/**.
Gọi RefundService qua module export; cần sửa nó là bước 4f, không phải đợt này.
Figma: section 314:19043. Sidebar 181:1397 (đã có). Badge 400:20175–78, khung 400:20148–51.

Việc:
1c. /disputes/cases (395:16902): GET disputes/cases — refunds reason QUALITY_DISPUTE /
    DISPUTE_WON đang PENDING, kèm đơn con, khách, HTX, giá trị; tìm theo mã đơn con, phân
    trang. Panel minh chứng: ảnh từ support_tickets.media nếu nối được qua order_ref, không
    thì EmptyState (evidenceImages chưa được lưu — TODO(plan10-3f)).
    Quyết định: POST disputes/cases/:id/decision gọi RefundService.resolveDispute hiện có.
    Ba nút Figma map về {approved, notes}: "Duyệt & Khách tự hủy" và "Duyệt & Thu hồi" đều
    approved=true (khác nhau chỉ ở isReturnRequired đã lưu sẵn — nút không khớp thì tắt kèm
    giải thích); "Từ chối" cần lý do. Ghi lệch trong DR-0046.
    Khung "Đánh giá hệ thống": chỉ hiện khung ngưỡng 150k (tính được từ giá trị). Khung hạn
    mức 2 lần/năm và cận date cần dữ liệu Pha 3f: ẩn, TODO(Q52).
2a. Tổng quan /disputes (314:19044): GET disputes/summary — khiếu nại chờ, tổng ký quỹ
    FROZEN, số đơn RTO chờ (shipments RETURNING/RETURNED), chênh lệch so với hôm qua. Khối
    "sắp chạm hạn": chỉ đếm được ca ≤150k đang chờ; câu "tự hoàn sau 2 giờ" chưa có job
    (Q51, Pha 4f) nên không in.
Ngoài phạm vi: /disputes/returns (395:17071) — cần rto_assessments, call logs (Pha 3f); stub.

Ràng buộc: endpoint resolve cũ (logistics/refunds/:id/resolve) giữ nguyên cho simulator;
lane không xoá nó. Quyết định phân xử phải ghi audit_logs nếu RefundService chưa ghi —
nếu chưa, ghi vào LANES.md, không tự sửa RefundService.
```
