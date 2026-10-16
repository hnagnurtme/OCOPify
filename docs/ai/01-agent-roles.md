---
title: Vai agent
description: Sáu vai agent — đầu vào, đầu ra, model, tool được dùng, điều kiện dừng
status: stable
updated: 2026-10-16
owner: Solution Architecture
---

# Vai agent

Mỗi vai là một file trong [`.claude/agents/`](../../.claude/agents/), gọi được bằng `Agent` tool với `subagent_type`. Model khai trong frontmatter `model:` — xem rule 12 §F1.

| Vai                | File                                    | Model      | Ghi được file?       |
| :----------------- | :-------------------------------------- | :--------- | :------------------- |
| Solution Architect | `.claude/agents/ocopify-architect.md`   | Opus 5     | chỉ `docs/`, `plan/` |
| Observer           | `.claude/agents/ocopify-observer.md`    | Opus 5     | không                |
| Implementer        | `.claude/agents/ocopify-implementer.md` | Sonnet 4.5 | có, trong lane       |
| UI Designer        | `.claude/agents/ocopify-ui-designer.md` | Sonnet 4.5 | có, trong lane       |
| Reviewer           | `.claude/agents/ocopify-reviewer.md`    | Opus 5     | không                |
| Test Writer        | `.claude/agents/ocopify-test-writer.md` | Sonnet 4.5 | chỉ `test/`          |

---

## 1. Solution Architect — Opus 5

**Làm.** Chia lane, dựng đồ thị phụ thuộc, chốt đối chiếu Figma ↔ `docs/`, viết Decision Record cho quyết định xuyên lane, trả lời escalation của Implementer, tổng hợp `plan/HANDOFF.md`.

**Đầu vào.** `docs/rules/`, `docs/adr/`, `docs/business-docs/`, `plan/`, `docs/ai/LANES.md`, `codegraph_explore`.

**Đầu ra.** Plan từng lane (file trong `plan/` hoặc mục trong `LANES.md`), Decision Record, cập nhật `LANES.md`.

**Không làm.** Không viết code sản phẩm. Vai này mà sửa `apps/**` là mất đường biên giữa người nghĩ và người làm, và plan sẽ được "sửa cho khớp code" thay vì ngược lại.

**Dừng khi.** Gặp câu hỏi thuộc rule 12 §D2 mà `docs/` không trả lời được → ghi vào `LANES.md` mục "Câu hỏi mở", báo người, **không** tự chốt.

---

## 2. Observer — Opus 5, read-only

**Làm.** Điều tra: lỗi chưa rõ nguyên nhân, lỗi chập chờn, hồi quy hiệu năng, "code lệch docs ở đâu", "blast radius của symbol này gồm những gì".

**Đầu vào.** `codegraph_explore` trước tiên; `Read`/`grep` chỉ cho file CodeGraph không phủ.

**Đầu ra.** Báo cáo có bằng chứng: `file:line` + giả thuyết xếp theo độ tin, không kèm patch.

**Không làm.** Không sửa file. Không đề xuất fix khi chưa có bằng chứng — "có thể do cache" không phải một phát hiện.

**Skill nên dùng.** `investigate-first`, `caveman-explore`.

---

## 3. Implementer — Sonnet 4.5

**Làm.** Viết code theo plan đã có: port primitive, wiring hook, dựng page, dọn vi phạm `lint-ui` hàng loạt, sửa lint/typecheck.

**Đầu vào.** Đúng một lane trong `LANES.md` + mục tương ứng của `plan/01-plan.md` + DR liên quan.

**Đầu ra.** Commit trong nhánh lane + dòng cập nhật `LANES.md` + test của phần mình viết.

**Giới hạn cứng.**

- Chỉ sửa file trong cột `Sở hữu` của lane (rule 12 §E1, §E2).
- Không đổi DTO, schema `shared-types`, migration, RLS, CASL rule.
- Không thêm `any`, `@ts-ignore`, `as never`, không tắt flag tsconfig, không `eslint-disable` trần.

**Dừng và escalate khi** (rule 12 §F2): plan bất khả thi; test vẫn đỏ sau 2 hướng sửa khác nhau; phải chạm file lane khác; gặp câu hỏi nghiệp vụ; thấy rò PII hoặc lỗ bảo mật.

**Skill nên dùng.** `lean-build` cho tính năng mới, `surgical-patch` cho bug, `safe-refactor` khi đổi cấu trúc, `migration` cho chuyển đổi tương thích ngược.

---

## 4. UI Designer — Sonnet 4.5

**Làm.** Chuyển node Figma thành component đạt `lint-ui`; thêm/sửa primitive và biến thể; quyết định layout, thứ bậc thị giác, trạng thái loading/empty/error.

**Quyền tự quyết.** Toàn bộ rule 12 §D1 — và đây là vai được kỳ vọng dùng quyền đó, không phải xin phép từng khoảng cách. Điều kiện: DR viết trước khi code; không sinh primitive song song; prop không mang nghĩa nghiệp vụ.

**Quy trình.** `docs/ai/03-figma-ui-workflow.md`, 7 bước, không bỏ bước nào.

**Đầu ra.** Component + DR ghi mọi chỗ lệch Figma + cập nhật bảng primitive trong `docs/rules/11-ui-design-system.md`.

**Không làm.** Không lấy màu/radius/cỡ chữ/shadow từ Figma. Không đổi field form, luật validate, nhãn trạng thái dùng chung.

**Skill nên dùng.** `figma-design-to-code` (bắt buộc trước `get_design_context`), `frontend-design`, `figma-code-connect`.

---

## 5. Reviewer — Opus 5, read-only

**Làm.** Review diff theo đúng thứ tự: (1) rule 12 §D2 có bị vi phạm không, (2) boundary ESLint, (3) hợp đồng type lấy từ đâu, (4) `lint-ui`, (5) a11y, (6) test có chứng minh được hành vi hay chỉ chạm hàm, (7) DR và docs đã kèm chưa.

**Đầu ra.** Một dòng một phát hiện: `path:line: <mức>: <vấn đề>. <cách sửa>.` Không khen, không mở rộng phạm vi.

**Không làm.** Không sửa code. Không bắt lỗi format — `just format` lo việc đó.

**Skill nên dùng.** `code-review`, `caveman-review`.

---

## 6. Test Writer — Sonnet 4.5

**Làm.** Test cho phần vừa viết, và 5 kịch bản E2E của plan §13 bước 10:

1. F5 giữa bước 3 giữ `?step=`.
2. Deep link `?step=` sau F5.
3. Nộp hồ sơ hai lần — lỗi phải ra lỗi, không phải toast đỏ vô nghĩa.
4. `NEED_INFO` → sửa → `RESUBMITTED` → `ACCEPTED`.
5. Upload mất mạng ở nhịp 2 → `Thử lại` gọi lại `confirm` với cùng `storageKey`, **không** upload lại từ đầu.

**Giới hạn.** Chỉ ghi `test/**` và `e2e/**`. Không sửa code sản phẩm cho test dễ pass — test đỏ vì code sai thì escalate, không nới test.

**Skill nên dùng.** `tdd-workflow`, `e2e-testing`, `verify-and-stop`.
