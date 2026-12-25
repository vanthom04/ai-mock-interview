# ADR-0006: Phỏng vấn bằng giọng nói qua REST

- Trạng thái: **Accepted**
- Ngày: 2026-12-25
- Người quyết định: Nhóm InterviewLab theo kế hoạch v2.2, Q1, Q2 và Q10

## Bối cảnh

Người dùng cần sửa bản nhận dạng trước khi gửi. API đã quản lý phiên và lượt hỏi đáp. Hai trình duyệt demo là Chrome và Edge trên máy tính.

## Quyết định

Web hiển thị câu hỏi, tắt micro khi đọc và cho phép bỏ qua. Điều khiển trạng thái bằng sự kiện phát thực tế. Sau khi đọc, Web Speech API nhận giọng nói, giữ text tạm trên web. Người dùng sửa và gửi text cuối qua `POST /interviews/:id/turns/:turnId/answer`. Nếu thiếu câu kế tiếp sau khi lưu, gọi `POST /interviews/:id/next-question`.

Cảnh báo sau 8 giây im lặng, dừng micro sau 15 giây và giữ nội dung. Khi trống, mời nói lại hoặc nhập chữ. Giữ câu hỏi và nút nghe lại khi TTS lỗi. Dừng âm thanh và micro khi rời phòng, hết giờ hoặc kết thúc.

## Phương án đã cân nhắc

WebSocket và truyền từng đoạn âm thanh cần quản lý kết nối, xác thực và khôi phục luồng. REST phù hợp với lượt trả lời do người dùng xác nhận và API hiện có.

## Hệ quả

Sửa báo cáo chuyên đề để bỏ WebSocket, audio chunk và `wsToken`. Giữ nguyên các cột `ws_token_*`, `audio_*`, `store_audio` nhưng không sử dụng. Trình duyệt có thể gửi âm thanh đến dịch vụ nhận dạng bên ngoài. Luôn hỗ trợ nhập chữ. C1 đo chất lượng theo [ADR-0001](0001-chon-provider-ai.md), F4 tích hợp và kiểm tra T14–T15.
