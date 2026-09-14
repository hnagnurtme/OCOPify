# ADR-0006: SPA cho toàn bộ web, chưa dùng SSR

- **Trạng thái:** accepted
- **Ngày:** 2026-09-14

## Bối cảnh

`apps/web` phục vụ ba nhóm người dùng: Storefront công khai, Vendor Portal, và Platform Admin. Storefront công khai về nguyên tắc cần SEO; hai phần còn lại thì không.

## Các phương án đã cân nhắc

| Phương án                                    | Ưu                                                          | Nhược                                                                         |
| :------------------------------------------- | :---------------------------------------------------------- | :---------------------------------------------------------------------------- |
| **React 19 + Vite SPA cho tất cả**           | Một app, một mô hình tư duy, build nhanh, cấu hình đơn giản | Storefront không index được tốt; LCP kém hơn trên mạng chậm                   |
| Next.js cho tất cả                           | SSR sẵn cho mọi thứ                                         | SSR vô ích cho phần portal; thêm tầng server phải vận hành                    |
| Tách 2 app: Next.js storefront + Vite portal | Mỗi phần dùng đúng công cụ                                  | Hai app, hai pipeline, hai bộ cấu hình; nhiều việc hơn ở giai đoạn dựng khung |

## Quyết định

Giữ **SPA thuần (React 19 + Vite)** cho toàn bộ `apps/web` ở giai đoạn này.

Lý do: dự án đang ở giai đoạn dựng boilerplate, chưa xây Storefront công khai. Dựng thêm một app Next.js bây giờ là trả chi phí cho thứ chưa dùng tới, trong khi ràng buộc SEO thật sự sẽ rõ hơn khi nghiệp vụ định hình.

## Hệ quả

**Dễ hơn:** một mô hình duy nhất cho toàn bộ frontend; build và deploy đơn giản; team không phải chuyển qua lại giữa hai framework.

**Khó hơn — cần biết trước:** khi Storefront công khai lên sóng, SEO sẽ là vấn đề thật. Marketplace sống bằng lưu lượng tìm kiếm vào trang sản phẩm và trang cửa hàng; SPA thuần khiến trang đó index kém và LCP chậm trên mạng di động.

**Kế hoạch khi tới lúc đó:** thêm `apps/storefront` (Next.js) như một app **riêng**, dùng lại `@repo/api-contract` và `@repo/shared-types`; `apps/web` thu hẹp về đúng Vendor Portal + Platform Admin. Quyết định này được ghi lại để lúc đó không ai phải tranh luận lại từ đầu — và để biết rằng đây là **hoãn có ý thức**, không phải bỏ sót.

**Điều kiện kích hoạt xem xét lại:** khi bắt đầu xây trang sản phẩm công khai, hoặc khi có yêu cầu SEO/marketing cụ thể.
