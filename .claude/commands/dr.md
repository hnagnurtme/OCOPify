---
description: Tạo Decision Record mới trong docs/ai/decisions theo mẫu
argument-hint: <mô tả ngắn quyết định>
---

Tạo Decision Record cho: $ARGUMENTS

1. Đọc `docs/ai/02-decision-records.md` (điều kiện bắt buộc và lỗi hay gặp) và `docs/ai/decisions/TEMPLATE.md`.
2. Tìm số DR tiếp theo: `ls docs/ai/decisions/` — số tăng dần toàn repo, 4 chữ số.
3. Ghi `docs/ai/decisions/NNNN-<slug-khong-dau>.md` theo đúng mẫu. Bắt buộc có:
   - Mục **Phương án đã loại và vì sao** — bảng, không để trống.
   - Lý do kiểm được. "Đẹp hơn" không phải lý do; "Figma ghi `borderRadius: 3.4e+38px`, là giá trị tràn số" là lý do.
   - Blast radius lấy từ `codegraph_explore`, không đoán.
   - Bảng **Lệch Figma** nếu có, mỗi lệch một dòng.
4. Trạng thái: `Đã chốt` nếu quyết định thuần hình thức (rule 12 §D1); `Đề xuất` nếu chạm nghiệp vụ, DTO, schema, regex, giới hạn, quyền (rule 12 §D2) — rồi **dừng**, chờ người chốt.
5. Thêm một dòng vào bảng trong `docs/ai/decisions/README.md`, cùng commit.

Viết DR **trước** khi sửa code. DR có `date` sau commit đầu của PR là dấu hiệu ghi lại sau khi code xong.
