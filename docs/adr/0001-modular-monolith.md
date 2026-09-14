# ADR-0001: Modular Monolith thay vì Microservices

- **Trạng thái:** accepted
- **Ngày:** 2026-09-14

## Bối cảnh

Nền tảng multi-vendor có nhiều miền nghiệp vụ (catalog, đơn hàng, thanh toán, payout, kiểm duyệt). Câu hỏi đặt ra từ đầu: tách microservices ngay, hay giữ một deployable duy nhất?

Ràng buộc: team nhỏ, chưa có nền tảng vận hành phân tán (service mesh, distributed tracing đầy đủ, saga orchestrator), và nghiệp vụ còn đang định hình.

## Các phương án đã cân nhắc

| Phương án                | Ưu                                                                                                             | Nhược                                                                                   |
| :----------------------- | :------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| Microservices ngay       | Scale độc lập, ranh giới cứng                                                                                  | Cần distributed transaction, ranh giới sai lúc đầu rất đắt để sửa, chi phí vận hành lớn |
| Monolith không phân tầng | Nhanh lúc đầu                                                                                                  | Sau 1 năm thành đống code không tách nổi                                                |
| **Modular Monolith**     | Một deployable, transaction ACID, ranh giới cưỡng chế bằng linter, tách service sau khi đã biết ranh giới đúng | Vẫn scale theo cả khối; kỷ luật phụ thuộc vào công cụ                                   |

## Quyết định

Modular Monolith 5 tầng, ranh giới cưỡng chế bằng `eslint-plugin-boundaries`.

Ngoại lệ **duy nhất** đã tách ra: `apps/ai-worker` — vì nó khác ngôn ngữ (Python), khác hồ sơ tài nguyên (GPU) và khác chu kỳ phát hành.

## Hệ quả

**Dễ hơn:** transaction ACID xuyên nghiệp vụ; refactor ranh giới chỉ là di chuyển thư mục; một pipeline, một lần deploy.

**Khó hơn:** không scale riêng phần catalog khi nó nóng; một lỗi nghiêm trọng ảnh hưởng toàn hệ thống; kỷ luật phân tầng sẽ trôi nếu có ai tắt linter.

**Đánh đổi chấp nhận:** trả giá bằng khả năng scale chi tiết để đổi lấy tốc độ phát triển và sự đơn giản khi vận hành, ở giai đoạn mà ranh giới nghiệp vụ còn chưa ổn định. Tách service khi có **dữ liệu** chỉ ra nút thắt, không tách theo linh cảm.
