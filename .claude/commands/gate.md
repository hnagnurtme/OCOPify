---
description: Chạy gate Definition of Done của một phiên agent và báo cáo trung thực
---

Chạy, theo thứ tự này, và báo output thật — không kết luận xanh khi chưa chạy:

```bash
just typecheck
just lint
node scripts/check-ui-conventions.mjs
just test
```

Rồi kiểm bằng mắt, mỗi mục một dòng kết luận:

1. Số vi phạm `lint-ui` so với con số cơ sở trong `docs/ai/LANES.md` §1 — **không được tăng**; và 0 vi phạm mới trên file mà diff chạm vào.
2. `git diff --name-only` — mọi file có nằm trong cột `Sở hữu` của lane không (`docs/ai/00-orchestration.md` §2).
3. Không `any`, `@ts-ignore`, `as never` trong diff, kể cả `test/`.
4. Type response lấy từ `@repo/api-contract`; luật validate lấy từ `@repo/shared-types`.
5. Chuỗi UI mới có mặt ở **cả** `locales/vi` và `locales/en`.
6. Diff chạm `shared/ui/**`, `globals.css`, hoặc `shared-types/src/domain/**` thì có file DR kèm theo không (rule 12 §D3).
7. Docs liên quan đã sửa trong cùng diff chưa (rule 12 §D4).
8. Dòng lane trong `docs/ai/LANES.md` đã cập nhật chưa: trạng thái, commit cuối, việc tiếp theo, chỗ đang vỡ.
9. Đổi DTO hoặc `*.openapi.ts` thì `just contract` đã chạy và cả `openapi.json` + `generated.ts` đã nằm trong diff chưa.
10. PR không tầm thường: `just verify` exit `0`.

Có mục nào đỏ: nói rõ mục nào, dán dòng lỗi quyết định ngắn nhất, và **không** tuyên bố đã xong.
