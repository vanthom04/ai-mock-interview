# Architecture Decision Records (ADR)

Mỗi file trong thư mục này ghi lại **một quyết định kỹ thuật quan trọng**: đã chọn gì, vì sao chọn, và đã loại phương án nào. Mục đích là để không phải nhớ lại lý do sau vài tuần, và để trả lời câu hỏi "tại sao chọn X mà không chọn Y".

## Danh sách

| ADR                                        | Quyết định                                     | Trạng thái              |
| ------------------------------------------ | ---------------------------------------------- | ----------------------- |
| [0001](0001-chon-provider-ai.md)           | Chọn nhà cung cấp LLM / STT / TTS              | Proposed (chờ số đo C1) |
| [0002](0002-neon-postgres-auth-storage.md) | Dùng Neon cho Postgres, Auth và Object Storage | Accepted                |
| [0003](0003-khong-dung-redis.md)           | Không dùng Redis, hàng đợi chạy in-process     | Accepted                |
| [0004](0004-typebox-thay-zod.md)           | Dùng TypeBox + Ajv, không dùng zod             | Accepted                |
| [0005](0005-postgres-js-thay-pg.md)        | Dùng `postgres` (postgres.js) thay `pg`        | Accepted                |
| [0006](0006-voice-qua-rest.md)             | Voice qua REST                                 | Accepted                |
| [0007](0007-nextjs.md)                     | Next.js App Router                             | Accepted                |

## Quy ước

1. Copy [`0000-template.md`](0000-template.md), đặt tên `NNNN-ten-ngan-gon.md` với `NNNN` là số tiếp theo.
2. Viết ngắn, nửa đến một trang. Ba phần bắt buộc: **Bối cảnh**, **Quyết định**, **Phương án đã cân nhắc**.
3. Thêm một dòng vào bảng danh sách ở trên.
4. **Không sửa nội dung ADR đã Accepted.** Nếu đổi ý, viết ADR mới, đặt trạng thái ADR cũ là `Superseded by ADR-NNNN`.
5. Khi quyết định làm khác báo cáo chuyên đề, ghi rõ trong mục Hệ quả để sửa báo cáo cuối kỳ cho khớp.

## Trạng thái

| Trạng thái             | Ý nghĩa                        |
| ---------------------- | ------------------------------ |
| Proposed               | Đang đề xuất, chưa chốt        |
| Accepted               | Đã chốt và đang áp dụng        |
| Rejected               | Đã xem xét và không chọn       |
| Superseded by ADR-NNNN | Bị thay thế bởi quyết định mới |
