# ADR-0001: Chọn nhà cung cấp LLM / STT / TTS

- Trạng thái: **Proposed** (chờ số đo C1)
- Ngày: 2026-11-18, cập nhật 2026-12-25
- Người quyết định: Nguyễn Văn Hiền, Chu Văn Thơm

## Bối cảnh

Phỏng vấn cần transcript Việt và Anh có thuật ngữ IT để chấm điểm theo dẫn chứng. Mục tiêu phản hồi âm thanh đầu tiên là 5 giây. Chất lượng giọng phụ thuộc máy demo và trình duyệt.

## Quyết định

- LLM hiện dùng Gemini qua `LlmPort`, mặc định `gemini-3.6-flash`. C3 đo chất lượng và chi phí riêng.
- Thử STT bằng Web Speech API. Ngưỡng đề xuất là WER ≤ 20% cho từng ngôn ngữ. Nếu vượt, nhóm cân nhắc bước sửa text hoặc đổi dịch vụ. Người dùng luôn có thể nhập và sửa câu trả lời.
- Ưu tiên TTS trình duyệt nếu cả hai máy có giọng `vi-VN` và mỗi ngôn ngữ đạt trung bình ≥ 4/5 từ hai người chấm. Nếu không đạt, mở triển khai B7 để so sánh `gemini-3.8-flash-lite-tts` và `gemini-3.8-flash-tts` theo kế hoạch.

## Phương án đã cân nhắc

Dịch vụ STT ngoài làm tăng chi phí và yêu cầu truyền âm thanh. Mô hình hội thoại trực tiếp phức tạp hơn cho việc sửa và khóa transcript từng lượt. Đo phương án trình duyệt trước khi thêm dịch vụ.

## Hệ quả

Chờ [bảng đo C1](../voice-spike.md) trước khi chốt B7. Nếu cần B7, backend cung cấp `TtsPort` và `GET /interviews/:id/turns/:turnId/speech` có JWT, kiểm tra chủ phiên và ghi usage `TTS`. Web chỉ giữ âm thanh trong bộ nhớ. Luồng chính theo [ADR-0006](0006-voice-qua-rest.md).
