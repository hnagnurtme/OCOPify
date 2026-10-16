---
title: AI Agent Protocol
description: Quy tắc bắt buộc cho mọi agent (Claude Code, Cursor, Codex) khi đọc, quyết định và sửa code trong repo này
status: stable
updated: 2026-10-16
owner: Solution Architecture
---

# AI Agent Protocol

> Áp dụng cho: **mọi** phiên agent trên repo này, kể cả subagent. Đọc file này trước khi chạm vào bất kỳ file code nào.
>
> File này nói agent **được quyền gì**, **phải hỏi ai**, và **phải ghi lại cái gì**. Các quy tắc code cụ thể vẫn nằm ở `00`–`11`.

---

## A. Thứ bậc nguồn chân lý

### A1. `docs/` là nguồn chân lý duy nhất của nghiệp vụ 🤖

**Quy tắc.** Thứ tự ưu tiên khi hai nguồn nói khác nhau — trên thắng dưới, không có ngoại lệ:

| #   | Nguồn                       | Nói về                                                 |
| :-- | :-------------------------- | :----------------------------------------------------- |
| 1   | `docs/rules/`               | Code phải viết ra sao                                  |
| 2   | `docs/adr/`                 | Vì sao chọn kiến trúc này — ràng buộc không được phá   |
| 3   | `docs/business-docs/`       | Nghiệp vụ: state machine, escrow, backlog, IA màn hình |
| 4   | `docs/ai/`                  | Cách phối hợp nhiều agent, decision record, phân lane  |
| 5   | `plan/`                     | Kế hoạch thi công của một luồng cụ thể, có thời hạn    |
| 6   | Code + `@repo/api-contract` | Hợp đồng kỹ thuật đang chạy thật                       |
| 7   | Figma (qua MCP)             | **Chỉ** hình thức và logic tương tác — xem §B          |

**Vì sao.** Repo này có 6 nơi mô tả cùng một luồng. Không có thứ bậc thì mỗi agent chọn nguồn thuận tay nhất, và hai agent song song sinh ra hai nghiệp vụ khác nhau trên cùng một endpoint.

**Cưỡng chế.** 👀 + điều kiện merge: PR mô tả hành vi nghiệp vụ mà không trích được dòng trong `docs/` hoặc `plan/` thì bị trả lại.

### A2. Code đang chạy không phải nghiệp vụ đúng 👀

**Quy tắc.** Thấy code lệch `docs/`: **không** sửa docs theo code, cũng **không** lặng lẽ sửa code. Ghi một Decision Record (§D) nêu hai bên lệch chỗ nào, rồi sửa bên sai.

**Vì sao.** Code lệch docs là một trong hai thứ: bug, hoặc một quyết định chưa ai ghi. Cả hai đều cần dấu vết. Đồng bộ docs theo code là cách nhanh nhất để mất lịch sử quyết định.

### A3. Không agent nào tự chốt câu hỏi nghiệp vụ còn mở 🤖

**Quy tắc.** Danh sách câu hỏi mở nằm ở `plan/01-plan.md` §14 và `docs/ai/LANES.md`. Agent **được** đề xuất phương án kèm lý do; **không** được coi đề xuất của mình là đã chốt rồi code tiếp.

**Ngoại lệ duy nhất:** câu hỏi hoàn toàn thuộc tầng hình thức (màu, spacing, tên biến, chia component) — xem §D1.

**Cưỡng chế.** 🤖 Mọi giá trị nghiệp vụ chưa chốt phải viết `TODO(<tên-câu-hỏi>)` trong code; `just lint-ui` và grep CI tìm `TODO(` không có mục tương ứng trong `docs/ai/LANES.md`.

---

## B. Figma MCP — nguồn hình thức, không phải nguồn nghiệp vụ

### B1. Lấy gì và không lấy gì từ Figma 🤖

| Lấy từ Figma                                                    | Không lấy từ Figma                                 |
| :-------------------------------------------------------------- | :------------------------------------------------- |
| Thứ tự bước, nhóm trường, điều kiện hiện/ẩn                     | Màu, bo góc, cỡ chữ, shadow, khoảng cách tuyệt đối |
| Nhãn, placeholder, nội dung toast, trạng thái rỗng (tiếng Việt) | Tên field trên API, kiểu dữ liệu, luật validate    |
| Danh sách trạng thái của một control                            | Luật chuyển trạng thái nghiệp vụ                   |
| Ý tưởng layout, thứ bậc thị giác                                | Giới hạn file, regex, SLA, quyền                   |

**Vì sao.** Figma `OCOPify` dùng bảng slate (`#0F172A`, `#64748B`, `#E2E8F0`, `#F8FAFC`) không có trong `@theme` của `apps/web/src/app/styles/globals.css`; lấy nguyên là dựng hệ màu thứ hai. Và Figma có cả lỗi dựng thật: `borderRadius: 3.4e+38px`, `gap: -41px`, thanh trạng thái iOS `9:41` trong frame mobile. Bảng đối chiếu đầy đủ: `plan/01-plan.md` §11.

**Cưỡng chế.** 🤖 `node scripts/check-ui-conventions.mjs` (`just lint-ui`) chặn hex, palette Tailwind mặc định, arbitrary px, radius/cỡ chữ/shadow ngoài thang.

### B2. Quy trình đọc Figma 🤖

1. Nạp skill `figma-design-to-code` **trước** khi gọi `get_design_context`. Bắt buộc.
2. Gọi `get_design_context` với `nodeId` + `fileKey`. File design system: `sLdzayGzNkNAJdylyXy7o6`.
3. Coi output là **tài liệu tham khảo**, không phải code cuối. Việc của agent là quy nó về primitive trong `apps/web/src/shared/ui/` và token trong `globals.css`.
4. Thiếu primitive: xem §D1 trước khi viết mới.
5. Ghi lại mọi chỗ cố ý lệch Figma vào Decision Record (§D) — một dòng một lệch.

**Vì sao.** `get_design_context` trả code sinh tự động dùng giá trị tuyệt đối. Dán thẳng vào repo là 50 vi phạm `lint-ui` mỗi màn hình.

### B3. Chiều code → Figma phải `search_design_system` trước 🤖

**Quy tắc.** Trước `use_figma` hoặc `generate_figma_design`, luôn `search_design_system` để tìm component/variable đã có mà dùng lại. Không sinh component mới khi design system đã có bản khớp.

**Cưỡng chế.** 👀 — và một Figma file đầy component mồ côi là bằng chứng trực tiếp.

### B4. Figma MCP không phải lý do để bỏ qua `docs/business-docs/` 👀

**Quy tắc.** Màn hình nào có trong `docs/business-docs/handover_docs/06_Information_Architecture_Screens.md` thì IA đó thắng Figma về **phạm vi màn hình**; Figma thắng về **cách bày**.

---

## C. CodeGraph — đọc code bằng CodeGraph trước

### C1. `codegraph_explore` trước `grep` / `find` / `Read` 🤖

**Quy tắc.** Cần hiểu hoặc tìm code: một lần `codegraph_explore` trước. Chỉ `Read`/`grep` khi CodeGraph không phủ (config, `.md`, `.sql`, `.json`) hoặc cần xác nhận một chi tiết CodeGraph không trả.

✅ `codegraph_explore "VendorApplyPage LegalStep useApplyForm"`
❌ `grep -r "LegalStep" apps/web/src` rồi `Read` 6 file

**Vì sao.** CodeGraph trả source đã đánh số dòng **kèm** call path và blast radius trong một round-trip. Vòng grep + read tốn hàng chục lượt cho cùng câu trả lời, và bỏ sót hop dynamic-dispatch (render JSX, callback) mà grep không đi theo được.

**Cưỡng chế.** 💡 ở mức công cụ, 👀 ở mức review: PR nào có transcript mở 10 file để trả lời một câu hỏi về cấu trúc là làm sai quy trình.

### C2. Luôn đọc blast radius trước khi sửa 🤖

**Quy tắc.** Trước khi `Edit` một symbol dùng chung (primitive `shared/ui`, hàm trong `lib/`, DTO, schema `shared-types`), chạy `codegraph_explore` trên chính symbol đó và đọc phần blast radius. Mọi call site trong đó phải được kiểm hoặc nêu trong PR.

**Vì sao.** 61 primitive trong `shared/ui` dùng chéo giữa `vendor-onboarding` và `compliance-review`. Sửa một primitive là sửa hai lane cùng lúc — xem §E.

### C3. Tin kết quả CodeGraph, đừng grep lại 💡

**Quy tắc.** Không xác minh output CodeGraph bằng grep. Ngoại lệ: tool in banner `⚠️ Some files referenced below were edited since the last index sync` — khi đó `Read` đúng những file được liệt kê, và chỉ những file đó.

---

## D. Quyền tự quyết của agent, và giới hạn của nó

### D1. Agent tự quyết toàn bộ tầng hình thức 🤖

**Quy tắc.** Agent **được** tự quyết, không cần hỏi, các việc sau:

- Thêm primitive mới vào `apps/web/src/shared/ui/`.
- Thêm biến thể (`cva` variant), prop `size`/`tone`, trạng thái loading/empty/error cho primitive đã có.
- Chia lại một component to thành nhiều component nhỏ; đổi tên nội bộ; rút logic ra hook.
- Thêm token mới vào `@theme` của `globals.css` khi thang hiện tại thật sự thiếu một bước.
- Chọn layout, thứ bậc thị giác, animation, thứ tự tab, micro-copy phần hướng dẫn.
- Lệch Figma để màn hình đẹp hơn hoặc đọc được hơn.

**Điều kiện kèm theo, cả ba đều bắt buộc:**

1. **Quyết định trước, code sau.** Viết Decision Record (§D3) rồi mới sửa — không phải ghi lại sau khi đã xong.
2. **Không sinh hệ thứ hai.** Thêm token thay vì hard-code; sửa primitive có sẵn thay vì tạo bản song song (`InputV2`, `button-new`).
3. **Không đổi hợp đồng.** Prop mới của primitive không được mang nghĩa nghiệp vụ (`file-input` không biết `DocumentType` là gì — rule 04 §A4).

**Vì sao.** Giao diện đẹp cần quyết định nhanh và nhất quán; hỏi người từng khoảng cách là cách chắc nhất để màn hình không bao giờ xong. Nhưng ba điều kiện trên là lý do một quyết định nhanh không thành nợ: có dấu vết, không nhân bản, không rò nghiệp vụ vào tầng primitive.

**Cưỡng chế.** 🤖 `just lint-ui` + `just lint` (boundaries) + 👀 review tìm file `*-v2`, `*-new`.

### D2. Agent không tự quyết những thứ này 🤖

| Không được tự quyết                                      | Phải làm gì                                                        |
| :------------------------------------------------------- | :----------------------------------------------------------------- |
| Luật validate, regex, giới hạn (file size, min/max, SLA) | Decision Record + chờ người chốt                                   |
| Thêm/xoá/đổi field trên API, DTO, `shared-types` schema  | Decision Record + `just contract` + review backend                 |
| Migration DB, RLS policy, CHECK constraint               | Theo AGENTS.md §15, không gộp vào PR UI                            |
| Luật chuyển trạng thái (`canTransitionApplicationState`) | `docs/business-docs/handover_docs/01_Order_State_Machine.md` thắng |
| Quyền (CASL rule, `checkAbility` của route)              | `docs/rules/07-security.md` + ADR-0004                             |
| Nội dung email, nhãn trạng thái dùng chung cho 3 nơi     | File locale + chốt một tên (plan §10)                              |
| Xoá component "mồ côi"                                   | Xác nhận bằng blast radius CodeGraph, rồi Decision Record          |

**Vì sao.** Mỗi dòng ở cột trái đều là thứ có thể làm một hồ sơ HTX thật bị trả lại, hoặc làm dữ liệu rò giữa hai vendor. Chúng không thuộc tầng thẩm mỹ.

### D3. Mọi quyết định phải có dấu vết, viết trước khi code 🤖

**Quy tắc.** Mỗi quyết định thuộc §D1 hoặc mỗi đề xuất thuộc §D2 sinh ra một file trong `docs/ai/decisions/` theo `docs/ai/decisions/TEMPLATE.md`. Quyết định nhỏ cùng loại (ví dụ 12 lệch Figma trong một màn hình) gộp một file.

Quyết định nào đủ to để ràng buộc cả hệ thống (chọn thư viện, đổi tầng kiến trúc) thì nâng lên `docs/adr/` thật, không để ở `docs/ai/decisions/`.

**Cưỡng chế.** 🤖 PR sửa `apps/web/src/shared/ui/**` hoặc thêm token vào `globals.css` mà không kèm file mới/ sửa trong `docs/ai/decisions/` là CI fail (xem `docs/ai/02-decision-records.md` §4).

### D4. Cập nhật docs trong **cùng** PR, không để lần sau 🤖

**Quy tắc.** Code đổi hành vi thì sửa docs ngay trong PR đó:

| Đổi gì                      | Sửa kèm                                                             |
| :-------------------------- | :------------------------------------------------------------------ |
| Primitive mới / variant mới | `docs/rules/11-ui-design-system.md` (bảng primitive)                |
| Token mới trong `@theme`    | `docs/rules/11-ui-design-system.md` (thang token)                   |
| Xong một mục của `plan/`    | `plan/HANDOFF.md` §1 và §6                                          |
| Chốt được một câu hỏi mở    | `plan/01-plan.md` §14 (gạch ngang + "Đã chốt") + `docs/ai/LANES.md` |
| Endpoint / DTO              | `just contract`, commit cả `openapi.json` và `generated.ts`         |

**Vì sao.** "Ghi lại sau" nghĩa là không ghi. Repo này đã có 669 vi phạm `lint-ui` tích lại đúng theo cách đó.

---

## E. Chạy nhiều agent song song

### E1. Một lane một chủ, không ai sửa file của lane khác 🤖

**Quy tắc.** Mỗi agent nhận đúng một lane trong `docs/ai/LANES.md`, chỉ sửa file trong cột `Sở hữu` của lane đó. Cần một file thuộc lane khác: ghi vào cột `Chặn bởi`, làm việc khác, **không** sửa.

**Vì sao.** `shared/ui`, `router.tsx`, `nav.ts`, `globals.css` và các file locale là điểm hội tụ của mọi màn hình. Hai agent sửa song song là conflict chắc chắn, và cái đau không phải conflict text mà là hai nửa tính năng cùng pass test riêng rồi vỡ khi merge.

**Cưỡng chế.** 🤖 Mỗi lane một git worktree + một nhánh; CI chạy `just verify` trên từng nhánh.

### E2. File hội tụ chỉ sửa ở lane nền tảng 🤖

| File                                  | Chỉ lane này được sửa                                                     |
| :------------------------------------ | :------------------------------------------------------------------------ |
| `apps/web/src/shared/ui/**`           | `ui-foundation`                                                           |
| `apps/web/src/app/styles/globals.css` | `ui-foundation`                                                           |
| `apps/web/src/app/router.tsx`         | `ui-foundation`                                                           |
| `apps/web/src/app/navigation/nav.ts`  | `ui-foundation`                                                           |
| `packages/shared-types/**`            | `contract`                                                                |
| `apps/api/drizzle/**`, `schema/**`    | `contract`                                                                |
| `apps/web/src/lib/i18n/locales/**`    | lane nào thêm key của namespace **của nó**; không sửa namespace lane khác |

### E3. Handoff phải đọc được bởi agent khác 🤖

**Quy tắc.** Kết thúc phiên, agent cập nhật `docs/ai/LANES.md` dòng của lane mình: trạng thái, commit cuối, việc tiếp theo, chỗ đang vỡ. Mẫu và mức chi tiết: lấy `plan/HANDOFF.md` làm chuẩn.

**Vì sao.** Phiên sau có thể là agent khác, model khác, không có context phiên này. Handoff mơ hồ bắt nó dò lại từ đầu — đắt hơn hẳn thời gian viết handoff.

---

## F. Phân vai model

### F1. Opus lo nghĩ, Sonnet lo làm 🤖

| Việc                                                                   | Model      |
| :--------------------------------------------------------------------- | :--------- |
| Đọc hiểu hệ thống, lập kế hoạch, chia lane, chọn kiến trúc             | Opus 5     |
| Quan sát / điều tra lỗi không rõ nguyên nhân, đọc blast radius         | Opus 5     |
| Decision Record, review PR, chốt đối chiếu Figma ↔ docs                | Opus 5     |
| Viết code theo plan đã có, port primitive, wiring, viết test, sửa lint | Sonnet 4.5 |
| Việc cơ học hàng loạt (đổi `h-4 w-4` → `size-4`, dọn 669 vi phạm)      | Sonnet 4.5 |

Khai báo bằng `model:` trong `.claude/agents/*.md`. Danh sách agent: `docs/ai/01-agent-roles.md`.

**Vì sao.** Sai ở tầng kế hoạch nhân lên trên mọi file mà agent implement chạm. Sai ở tầng implement là một file và một lượt lint. Tiền và độ chính xác nên đổ vào tầng nhân lên.

### F2. Khi nào Sonnet phải dừng và gọi Opus 🤖

Agent implement **dừng**, ghi vào `LANES.md` và escalate, khi gặp một trong các dấu hiệu:

- Plan nói làm X nhưng code cho thấy X không khả thi (contract lệch, API không có field).
- Sửa đúng theo plan mà test đỏ sau 2 lần thử khác hướng.
- Phải chạm file thuộc lane khác (§E2).
- Gặp câu hỏi thuộc §D2.
- Phát hiện lỗ bảo mật hoặc rò PII.

**Vì sao.** Agent implement cố "làm cho xanh" khi plan sai sẽ sinh ra workaround — `as never`, tắt flag, copy schema. Repo này đã trả giá cho đúng ba thứ đó.

---

## G. Giao tiếp và cú pháp đầu ra

### G1. Chat nén, file không nén 🤖

**Quy tắc.** `/caveman` (mức `full`) áp cho phần trả lời trong chat. **Không** áp cho bất kỳ thứ gì ghi ra ngoài phiên: code, comment, commit message, PR body, file `docs/`, Decision Record, nội dung issue. Những thứ đó viết văn xuôi bình thường, đầy đủ.

**Vì sao.** Nén giảm token của hội thoại, nơi chỉ có hai bên đọc. Docs và PR body có người thứ ba đọc sau 6 tháng, không có context phiên.

**Cưỡng chế.** 👀 — và `docs/rules/00-nguyen-tac-chung.md` vẫn áp cho mọi text ghi vào repo.

### G2. Không bỏ cảnh báo an toàn vào chế độ nén 🤖

Cảnh báo bảo mật, xác nhận hành động không hoàn tác được (migration, xoá file, force push) và chuỗi nhiều bước dễ đọc sai thứ tự: viết đầy đủ, không nén.

### G3. Commit và PR 🤖

Theo AGENTS.md §19: **không** thêm `Co-authored-by:`, không thêm bất kỳ dòng attribution AI nào. Conventional Commits theo `docs/rules/09-git-va-ci.md`.

---

## H. Bảng chọn skill

| Tình huống                                      | Dùng                                                   |
| :---------------------------------------------- | :----------------------------------------------------- |
| Cần hiểu / định vị code                         | `codegraph_explore` (§C1)                              |
| Dựng UI từ node Figma                           | skill `figma-design-to-code` → `get_design_context`    |
| Đẩy màn hình đã code lên Figma                  | skill `figma-generate-design` + `search_design_system` |
| Map component code ↔ Figma                      | skill `figma-code-connect`                             |
| Chất lượng thị giác của một màn hình mới        | skill `frontend-design`                                |
| Thêm tính năng có nguy cơ làm quá               | skill `lean-build`                                     |
| Sửa bug ở tầng hẹp nhất                         | skill `surgical-patch`                                 |
| Lỗi chưa rõ nguyên nhân, lỗi chập chờn          | skill `investigate-first`                              |
| Đổi cấu trúc mà không đổi hành vi               | skill `safe-refactor`                                  |
| Migration schema / API / dependency             | skill `migration`                                      |
| Viết test trước khi code                        | skill `tdd-workflow`                                   |
| Review diff / PR                                | skill `code-review` hoặc `caveman-review`              |
| Xác minh việc đã xong, không mở rộng phạm vi    | skill `verify-and-stop`                                |
| Thêm auth / xử lý input / endpoint mới / secret | skill `security-review` + `docs/rules/07-security.md`  |
| Nén một memory file / CLAUDE.md                 | skill `caveman-compress`                               |

---

## I. Definition of Done cho một phiên agent

Phiên chỉ được tuyên bố xong khi **tất cả** đúng:

1. `just typecheck` và `just lint` sạch (`--max-warnings=0`).
2. `node scripts/check-ui-conventions.mjs` không thêm vi phạm mới **trên những file PR chạm vào**.
3. Không `any`, không `@ts-ignore`, không `as never` — kể cả trong `test/`.
4. Type response lấy từ `@repo/api-contract`; luật validate lấy từ `@repo/shared-types`.
5. Mọi chuỗi UI có mặt ở cả `vi` và `en`.
6. Mọi quyết định thuộc §D1 đã có file trong `docs/ai/decisions/`.
7. Docs liên quan đã sửa trong cùng PR (§D4).
8. `docs/ai/LANES.md` đã cập nhật dòng của lane (§E3).
9. Chỉ sửa file thuộc sở hữu của lane (§E1, §E2).
10. `just verify` exit code `0` với PR không tầm thường.

Chi tiết DoD riêng của luồng vendor onboarding: `plan/01-plan.md` §12 — bổ sung, không thay thế danh sách này.
