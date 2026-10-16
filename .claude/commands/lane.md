---
description: Mở phiên làm việc trên một lane — nạp luật, lane, plan, rồi báo việc tiếp theo
argument-hint: contract | ui-foundation | vendor | admin | auth-polish | qa
---

Lane: `$1`

Thực hiện theo thứ tự, không bỏ bước:

1. Đọc `docs/rules/12-ai-agent-protocol.md` — luật agent, áp dụng tuyệt đối cho cả phiên.
2. Đọc `docs/ai/00-orchestration.md` §2 (phạm vi và cột `Sở hữu` của lane `$1`) và §6 (điểm conflict đã biết).
3. Đọc `docs/ai/LANES.md` — dòng lane `$1`: trạng thái, việc tiếp theo, cái đang chặn; cộng §3 câu hỏi mở.
4. Đọc `docs/ai/04-prompt-contracts.md` phần của lane `$1`.
5. Đọc mục tương ứng của `plan/01-plan.md` và `plan/HANDOFF.md`.
6. `codegraph_explore` trên vùng code sắp chạm, đọc blast radius.
7. Kiểm nhánh hiện tại khớp lane (`feat/lane-$1`); không khớp thì báo, đừng tự đổi nhánh.

Rồi báo cáo, trước khi sửa file nào:

- Việc tiếp theo của lane, một dòng.
- File sẽ chạm — và xác nhận tất cả nằm trong cột `Sở hữu` của lane.
- Quyết định hình thức cần ghi Decision Record trước khi code (rule 12 §D1, §D3).
- Câu hỏi thuộc rule 12 §D2 cần người chốt, nếu có.
