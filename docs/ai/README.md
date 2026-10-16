---
title: AI Orchestration
description: Cách chạy nhiều agent song song trên repo này — lane, vai, model, decision record
status: stable
updated: 2026-10-16
owner: Solution Architecture
---

# AI Orchestration

Thư mục này trả lời: **nhiều agent chạy cùng lúc thì ai làm gì, đọc gì, và ghi lại ở đâu.**

Quy tắc bắt buộc cho từng agent nằm ở [`docs/rules/12-ai-agent-protocol.md`](../rules/12-ai-agent-protocol.md). Thư mục này là phần vận hành.

## Đọc theo thứ tự

| #   | File                                                                   | Trả lời                                                         |
| :-- | :--------------------------------------------------------------------- | :-------------------------------------------------------------- |
| —   | [`../rules/12-ai-agent-protocol.md`](../rules/12-ai-agent-protocol.md) | Luật. Đọc trước tiên, không bỏ qua                              |
| 00  | [`00-orchestration.md`](00-orchestration.md)                           | Chia lane, thứ tự phụ thuộc, worktree, thứ tự merge, phase gate |
| 01  | [`01-agent-roles.md`](01-agent-roles.md)                               | 6 vai agent: đầu vào, đầu ra, model, tool, điều kiện dừng       |
| 02  | [`02-decision-records.md`](02-decision-records.md)                     | Khi nào viết DR, viết ở đâu, cưỡng chế bằng gì                  |
| 03  | [`03-figma-ui-workflow.md`](03-figma-ui-workflow.md)                   | Quy trình 7 bước từ node Figma tới component đạt `lint-ui`      |
| 04  | [`04-prompt-contracts.md`](04-prompt-contracts.md)                     | Prompt mở phiên cho từng lane — copy, dán, chạy                 |
| —   | [`LANES.md`](LANES.md)                                                 | Bảng sống: ai đang giữ lane nào, chặn bởi gì, câu hỏi mở        |
| —   | [`decisions/`](decisions/)                                             | Decision Record đã ghi                                          |

## Ba câu một agent mới phải trả lời được trước khi sửa file đầu tiên

1. **Lane của tôi là gì?** → `LANES.md`. Không có lane thì không code.
2. **Tôi được tự quyết cái gì?** → rule 12 §D1 (hình thức: có) / §D2 (nghiệp vụ: không).
3. **Nguồn chân lý của việc này ở đâu?** → rule 12 §A1. Figma **không** phải nguồn nghiệp vụ.
