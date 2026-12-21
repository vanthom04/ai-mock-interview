# ADR-0001: Chọn nhà cung cấp LLM / STT / TTS

- Trạng thái: **Proposed** (chốt sau spike tuần 2)
- Ngày: 2026-11-18
- Người quyết định: Nguyễn Văn Hiền, Chu Văn Thơm

## Bối cảnh

Hệ thống chạy pipeline STT → LLM → TTS (xem `docs/architecture.md`, mục "Voice loop"). Chuyên đề chủ ý **chưa chốt provider**: mọi lời gọi đi qua các port `LlmPort`, `SttPort`, `TtsPort`, nên đổi provider không làm đổi nghiệp vụ. Ràng buộc: nội dung tiếng Việt (có lẫn thuật ngữ tiếng Anh như "REST", "middleware"), mục tiêu audio phản hồi đầu tiên ≤ 5 giây, chi phí mỗi phiên phải chấp nhận được với ngân sách đồ án.

## Quyết định

**Chưa chốt.** Chạy spike ở tuần 2 trên cùng một bộ dữ liệu rồi điền kết quả vào bảng bên dưới và đổi trạng thái thành Accepted.

Cập nhật 04/12/2026: LLM đang tạm dùng Gemini (mặc định `gemini-3.6-flash`, gói miễn phí) sau `LlmPort`. Mới thử vài mẫu hư cấu, chưa đo theo kế hoạch spike. STT và TTS chưa chọn.

Hướng dự kiến (chưa kiểm chứng chất lượng, chỉ dùng để chọn ứng viên đưa vào spike):

| Vai trò   | Ứng viên                                               | Dùng cho                                      |
| --------- | ------------------------------------------------------ | --------------------------------------------- |
| LLM nhanh | Tầng Flash / Haiku của các hãng                        | Sinh câu hỏi, đánh giá nhanh mỗi lượt         |
| LLM mạnh  | Tầng Pro / Sonnet                                      | Phân tích CV/JD, interview plan, báo cáo cuối |
| STT       | Deepgram Nova-3 (`vi`), OpenAI                         | Nhận dạng giọng nói Việt / Anh                |
| TTS       | Google Cloud Chirp 3 HD, ElevenLabs Flash v2.5, OpenAI | Đọc câu hỏi                                   |

Ghi chú đã kiểm tra tài liệu: Nova-3 có hỗ trợ tiếng Việt (`vi`), nhưng bản cập nhật gần đây cho `vi` nói rõ ở chế độ batch, chưa rõ về streaming. Deepgram Flux (có sẵn turn detection) hiện không hỗ trợ tiếng Việt nên không phải ứng viên.

## Phương án đã cân nhắc

- **Speech-to-speech realtime (một model nghe và nói trực tiếp):** loại vì cần transcript riêng để chấm điểm có dẫn chứng, cần kiểm soát tiếng Việt và chi phí.
- **Chốt provider ngay từ chuyên đề:** loại vì chưa có số đo, dễ chọn sai.

## Kế hoạch spike (tuần 2)

Chạy trên 10 câu trả lời tiếng Việt thật, trong đó có câu lẫn thuật ngữ tiếng Anh, và 10 câu hỏi mẫu cho TTS.

| Tiêu chí                            | Cách đo                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------- |
| Độ chính xác STT                    | WER trên 10 câu trả lời, ghi riêng lỗi ở thuật ngữ tiếng Anh                |
| Chất lượng giọng TTS                | Nghe thử 3 giọng, cả nhóm chấm 1–5                                          |
| Độ trễ một lượt hỏi–đáp             | Từ lúc kết thúc câu trả lời đến audio phản hồi đầu tiên (mục tiêu ≤ 5 giây) |
| Chất lượng sinh câu hỏi và đánh giá | Chấm theo phiếu ở `docs/evaluation/`                                        |
| Chi phí                             | Ước tính chi phí mỗi phiên 30 phút                                          |

### Kết quả (điền sau spike)

| Vai trò   | Ứng viên | Số đo | Nhận xét |
| --------- | -------- | ----- | -------- |
| STT       |          |       |          |
| TTS       |          |       |          |
| LLM nhanh |          |       |          |
| LLM mạnh  |          |       |          |

## Hệ quả

- Provider nằm trong `apps/api/src/ai/adapters/<provider>/`, kèm adapter `fake/` cho test.
- Sau khi chốt, cập nhật dòng nhà cung cấp AI trong README và đổi trạng thái ADR này.
- Mỗi lời gọi AI ghi `modelId`, `promptVersion` để truy vết, và chi phí vào `ai_usage_events`.
