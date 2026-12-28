---
id: DR-0066
title: Hoa hồng theo ngành hàng, cấn trừ nợ cước và hệ thống tự lập kỳ chi trả
status: Đã chốt
date: 2026-12-28
lane: finance
author: Claude Code / Opus 5.6
scope: apps/api/src/modules/checkout/commission.ts, apps/api/src/modules/admin-finance, payout_batches
---

## Bối cảnh

Spec 6.3 và 6.4 yêu cầu hoa hồng 3–5% theo ngành hàng, chốt kỳ ngày 1 và 15, và tự cấn trừ nợ cước. Code thu 8% cố định, kỳ chi trả lập bằng tay, còn nợ cước chỉ ghi sổ. Người dùng đã duyệt phương án đề xuất ngày 2026-12-28. Bảng tỷ lệ từng ngành không có trong tài liệu nên do agent đề xuất trong khung 3–5%; người dùng đã duyệt bảng này cùng ngày.

## Quyết định

**Hoa hồng.** Mỗi dòng hàng tính theo ngành của sản phẩm, trên giá trị sau voucher HTX. Voucher chia cho các dòng theo giá trị.

| Tỷ lệ | Ngành hàng                                                                                                          |
| :---- | :------------------------------------------------------------------------------------------------------------------ |
| 3%    | Thực phẩm, trái cây sấy, đặc sản Đà Nẵng, đặc sản vùng miền                                                         |
| 4%    | Đồ uống, thảo dược và trà, trà túi lọc, thức uống từ mật ong, nước yến sào, đông trùng khô; mọi ngành chưa có tỷ lệ |
| 5%    | Thủ công mỹ nghệ, vải và may mặc, du lịch cộng đồng, các set quà, đông trùng đế                                     |

Ngành con chưa có tỷ lệ thì lấy của ngành cha. Đơn con lưu số tiền và tỷ lệ hiệu dụng lúc đặt hàng. Đơn cũ giữ 8%.

**Cấn trừ.** Khi lập kỳ, nợ cước của HTX trừ vào tiền chi, tối đa về 0; phần dư chờ kỳ sau. Nợ còn lại = tổng nợ trên sổ phụ − tổng `payout_items.deduction_amount_minor`. Cước hoàn của đơn giao thất bại bị loại, kể cả bút toán ghi trước DR-0057.

**Kỳ tự động.** Ngày 1 và 15 theo giờ Việt Nam, hệ thống lập kỳ `DRAFT` gồm đơn giao trong 92 ngày gần nhất. Kế toán khóa số liệu, duyệt và chi. Kỳ tự động có `created_by_user_id = NULL`.

## Vì sao

- Khoảng 92 ngày giúp đơn COD đối soát muộn và đơn vừa khép khiếu nại không bị sót.
- Tỷ lệ hiệu dụng được làm tròn xuống nên phần hoàn sàn chịu không vượt hoa hồng đã thu.
- Kỳ đã hủy không được lập lại tự động, vì hủy là quyết định của kế toán.
- Chỉ chạy đúng ngày 1 và 15, không chạy bù, để đơn không vào kỳ vào ngày kế toán không chờ đợi.

## Phương án đã loại và vì sao

| Phương án                                | Vì sao loại                                                                       |
| :--------------------------------------- | :-------------------------------------------------------------------------------- |
| Cột tỷ lệ trên `categories`              | Cần thêm migration, API và màn chỉnh; để sau                                      |
| Hệ thống tự khóa sổ                      | `ck_payout_batches_lock_actor` đòi người khóa, và khóa sổ là bước kế toán kiểm số |
| Gán kỳ tự động cho một tài khoản kế toán | Nhật ký sẽ ghi sai người làm                                                      |
| Để tiền chi âm khi nợ lớn hơn            | `ck_payout_items_amounts` cấm, và không thể chuyển khoản số âm                    |

## Phạm vi ảnh hưởng

- File chạm: `checkout/commission.ts`, `checkout/checkout.service.ts`, `admin-finance/**`, `payments/ledger/financial-ledger.service.ts`
- Blast radius: đặt hàng, lập kỳ, duyệt chi, số "Dự chi Giải ngân".
- Có đổi hợp đồng API / schema không: API **không** đổi hình dạng. Schema **có**: migration `0053` bỏ `NOT NULL` của `payout_batches.created_by_user_id`, người dùng đã duyệt phương án kỳ tự động.

## Docs đã cập nhật kèm

- [x] `docs/feature/order-lifecycle.md`
- [x] `docs/ai/decisions/README.md`
