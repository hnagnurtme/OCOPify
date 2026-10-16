---
id: DR-0001
title: Giới hạn file upload là 10MB, Figma sửa theo backend
status: Đã chốt
date: 2026-10-16
lane: contract
author: Solution Architect / Opus 5 — người ra quyết định chốt
scope: apps/api/src/modules/vendor-applications/dto/document-upload.dto.ts, apps/web/src/features/vendor-onboarding/api/upload-document.ts, Figma node 222:8999
---

## Bối cảnh

`plan/01-plan.md` §8 và §14 mục 3 để mở một câu hỏi: giới hạn kích thước tài liệu hồ sơ là 5MB hay 10MB. Hai nguồn nói hai số:

- Backend: `MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024` tại `apps/api/src/modules/vendor-applications/dto/document-upload.dto.ts:8`, kèm thông điệp lỗi `Kích thước file tối đa là 10MB`. `r2-storage.service.ts:147` cũng chặn ở 10MB.
- Figma: dòng chữ hướng dẫn trong khung upload ghi `PNG, JPG tối đa 5MB`.

Đây là câu hỏi thuộc rule 12 §D2 (giới hạn nghiệp vụ), nên agent không tự chốt.

## Quyết định

Giới hạn là **10MB**. Backend giữ nguyên. Dòng chữ `5MB` trong Figma là chỗ phải sửa, không phải backend.

MIME type giữ đúng 4 loại backend đang chặn: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.

## Vì sao

Ảnh chụp Giấy phép ĐKKD bằng điện thoại thường 6–8MB. Chốt 5MB nghĩa là phần lớn ứng viên HTX bị chặn ở bước 2 của wizard và phải tự đi nén ảnh — một việc họ không có công cụ để làm trên điện thoại ngoài vườn.

Thêm: 10MB là số **đang được cưỡng chế thật** ở hai tầng (DTO và storage service). Hạ xuống 5MB là sửa hai tầng backend cộng `openapi.json` cộng `generated.ts` để lấy một giới hạn chặt hơn mà không ai cần.

## Phương án đã loại và vì sao

| Phương án                                          | Vì sao loại                                                                                               |
| :------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| Hạ backend xuống 5MB theo Figma                    | Chặn chính nhóm người dùng của luồng này; Figma không phải nguồn nghiệp vụ (rule 12 §B1)                  |
| Giữ hai số: FE cảnh báo ở 5MB, backend chặn ở 10MB | Hai ngưỡng cho một luật. Ứng viên bị cảnh báo một file mà server nhận bình thường — không giải thích được |
| Nâng lên 20MB cho chắc                             | Không có bằng chứng cần; mỗi MB thêm là thời gian upload thật trên 3G ở vùng trồng                        |

## Phạm vi ảnh hưởng

- **Không đổi code.** Backend đã 10MB. Frontend đã lấy từ hằng số: `MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024` tại `apps/web/src/features/vendor-onboarding/api/upload-document.ts:63`, và `document-slot.tsx` sinh dòng hướng dẫn bằng `formatFileSize(MAX_DOCUMENT_SIZE_BYTES, i18n.language)` — không có chuỗi `5MB` nào hard-code trong `apps/web`.
- Có đổi hợp đồng API / schema không: **không**.
- Việc còn lại nằm ngoài repo: sửa dòng chữ `PNG, JPG tối đa 5MB` trong Figma thành `PNG, JPG, WEBP, PDF — tối đa 10MB`.

## Lệch Figma

| Figma                 | Dùng thay                                                              | Vì sao                                                                   |
| :-------------------- | :--------------------------------------------------------------------- | :----------------------------------------------------------------------- |
| `PNG, JPG tối đa 5MB` | `PNG, JPG, WEBP, PDF — tối đa 10MB`, sinh từ `MAX_DOCUMENT_SIZE_BYTES` | Backend chặn 10MB và nhận 4 MIME type; Figma kể thiếu hai loại và sai số |

## Docs đã cập nhật kèm

- [x] `plan/01-plan.md` §8 và §14
- [x] `docs/ai/LANES.md` §3
- [x] `docs/ai/00-orchestration.md` Gate 0
- [x] `docs/ai/04-prompt-contracts.md` lane `contract`
- [ ] `docs/rules/11-ui-design-system.md` — không liên quan
