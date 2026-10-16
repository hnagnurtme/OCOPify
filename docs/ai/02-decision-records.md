---
title: Decision Record
description: Khi nào agent phải ghi quyết định, ghi ở đâu, theo mẫu nào, cưỡng chế bằng gì
status: stable
updated: 2026-10-16
owner: Solution Architecture
---

# Decision Record (DR)

> DR là **giấy phép tự quyết** của agent. Quyền ở rule 12 §D1 chỉ có giá trị khi quyết định được ghi lại — và ghi **trước** khi code.

---

## 1. DR khác ADR ở đâu

|           | DR (`docs/ai/decisions/`)                                          | ADR (`docs/adr/`)                                  |
| :-------- | :----------------------------------------------------------------- | :------------------------------------------------- |
| Phạm vi   | Một màn hình, một primitive, một nhóm lệch Figma                   | Cả hệ thống                                        |
| Ai viết   | Bất kỳ agent                                                       | Solution Architect + người                         |
| Đảo ngược | Dễ — sửa component là xong                                         | Khó — kéo theo migration, thư viện, tầng kiến trúc |
| Ví dụ     | "Logo gian hàng dùng `rounded-pill` thay vì `3.4e+38px` của Figma" | "Drizzle thay vì Prisma"                           |

DR to dần tới mức ràng buộc toàn hệ thống thì **nâng lên ADR**, và DR cũ trỏ sang ADR đó.

---

## 2. Khi nào bắt buộc có DR

| Tình huống                                                      |                    DR                     |
| :-------------------------------------------------------------- | :---------------------------------------: |
| Thêm primitive mới vào `shared/ui`                              |                    ✅                     |
| Thêm biến thể / prop `size`, `tone` cho primitive đã có         |                    ✅                     |
| Thêm token vào `@theme` của `globals.css`                       |                    ✅                     |
| Cố ý lệch Figma (một DR gộp được nhiều lệch của cùng màn hình)  |                    ✅                     |
| Xoá component vì không ai import (kèm bằng chứng blast radius)  |                    ✅                     |
| Đề xuất đổi DTO / schema / regex / giới hạn — thuộc rule 12 §D2 | ✅ (trạng thái `Đề xuất`, chờ người chốt) |
| Chia một component to thành nhiều phần, không đổi hành vi       |         ❌ (commit message là đủ)         |
| Sửa bug, đổi tên biến, dọn vi phạm `lint-ui` cơ học             |                    ❌                     |
| Thêm key locale cho chuỗi đã có trong Figma                     |                    ❌                     |

---

## 3. Mẫu và cách đặt tên

Mẫu: [`decisions/TEMPLATE.md`](decisions/TEMPLATE.md).

Tên file: `NNNN-<slug>.md`, số tăng dần toàn repo (không theo lane), slug kebab-case tiếng Việt không dấu.

```
docs/ai/decisions/0001-logo-gian-hang-rounded-pill.md
docs/ai/decisions/0002-upload-progress-them-state-confirming.md
```

Trạng thái trong frontmatter: `Đề xuất` → `Đã chốt` → (`Đã thay thế bởi DR-NNNN` | `Đã nâng lên ADR-NNNN`). Không xoá DR; DR sai thì đổi trạng thái và nói DR nào thay nó.

---

## 4. Cưỡng chế

🤖 PR chạm vào một trong các đường sau **phải** kèm file thêm/sửa trong `docs/ai/decisions/`:

- `apps/web/src/shared/ui/**`
- `apps/web/src/app/styles/globals.css`
- `packages/shared-types/src/domain/**`

Thêm job vào CI (hoặc hook `pre-push`) kiểm:

```bash
# Nếu diff chạm vùng cần DR mà không có DR mới/sửa → exit 1
CHANGED=$(git diff --name-only "$BASE"...HEAD)
NEEDS_DR=$(printf '%s\n' "$CHANGED" | grep -E 'apps/web/src/shared/ui/|apps/web/src/app/styles/globals.css|packages/shared-types/src/domain/' || true)
HAS_DR=$(printf '%s\n' "$CHANGED" | grep -E '^docs/ai/decisions/[0-9]{4}-' || true)
if [ -n "$NEEDS_DR" ] && [ -z "$HAS_DR" ]; then
  echo "Thiếu Decision Record cho thay đổi ở tầng dùng chung (docs/rules/12-ai-agent-protocol.md §D3)"
  exit 1
fi
```

👀 Review: DR có `Ngày` sau commit đầu của PR là dấu hiệu ghi lại sau khi code xong — trái rule 12 §D3.

---

## 5. DR viết sai hay gặp

| Viết sai                                 | Vì sao sai                                                            | Viết đúng                                                                                  |
| :--------------------------------------- | :-------------------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| "Dùng `rounded-pill` cho đẹp hơn"        | "đẹp hơn" không kiểm được, phiên sau không biết có đổi lại được không | "Figma ghi `borderRadius: 3.4e+38px` — giá trị tràn số của Figma. Thang radius có `pill`." |
| Một DR cho 9 màn hình                    | không ai tìm lại được quyết định của màn hình thứ 5                   | Một DR một màn hình, hoặc một DR một primitive                                             |
| DR mô tả **cách làm** (dán cả đoạn code) | code đã có trong diff; DR trùng lặp sẽ lạc hậu ngay                   | DR mô tả **lựa chọn và phương án bị loại**, trỏ `file:line`                                |
| DR không nói phương án bị loại           | phiên sau lại đề xuất đúng phương án đã bị loại                       | luôn có mục "Phương án đã loại và vì sao"                                                  |
