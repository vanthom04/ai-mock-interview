# Phạm vi và kế hoạch

## Phạm vi MVP

| Hạng mục      | Giá trị                                                                   |
| ------------- | ------------------------------------------------------------------------- |
| Vị trí        | Backend, Frontend, Fullstack                                              |
| Hình thức     | Technical, Behavioral, Mixed                                              |
| Ngôn ngữ      | Tiếng Việt, tiếng Anh                                                     |
| Thời lượng    | 15 / 30 / 45 phút                                                         |
| Đầu vào       | CV PDF/DOCX (text-based, ≤ 5 MB), JD dạng text (≤ 20.000 ký tự)           |
| Ngoài phạm vi | Nhận diện biểu cảm, avatar 3D, CV dạng ảnh scan (OCR), chấm bài lập trình |

Mức ưu tiên: FR-01 đến FR-09 là Must, FR-10 (lịch sử phiên) là Should, FR-11 (xu hướng điểm) là Could và chỉ làm nếu còn thời gian. Mô tả chi tiết từng FR nằm trong báo cáo chuyên đề và đề cương.

## Cắt giảm để kịp 11 tuần

Báo cáo chuyên đề ước tính Sprint 0–5 mất 11–17 tuần, trong khi đồ án có 11 tuần. Các điều chỉnh đã đề ra:

| Hạng mục            | Điều chỉnh                                                                                                        |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Background job      | Hàng đợi in-process, trạng thái nằm trong DB, khởi động lại thì nạp lại việc dang dở. Không dùng Redis (ADR-0003) |
| FR-11 xu hướng điểm | Bỏ nếu chưa xong các mục Must                                                                                     |
| Voice loop          | Làm text-only trước (tuần 4), thêm STT/TTS sau adapter (tuần 5–6)                                                 |
| Audio chunk         | Bắt đầu theo từng lượt, nâng lên streaming nếu độ trễ vượt mục tiêu                                               |
| Xác thực            | Dùng Neon Auth (Beta) thay vì tự viết, nằm sau một plugin để có thể thay (ADR-0002)                               |

## Mốc theo đề cương

| Tuần  | Nội dung                  |
| ----- | ------------------------- |
| 1–2   | Thiết kế, spike AI        |
| 3     | Tạo phiên, CV/JD          |
| 4     | Phiên text                |
| 5     | Voice                     |
| 6     | Câu hỏi theo ngữ cảnh     |
| 7     | Báo cáo, lịch sử          |
| 8     | Tích hợp MVP              |
| 9     | Kiểm thử                  |
| 10–11 | Hoàn thiện, báo cáo, demo |

## Sprint 0

- [x] Khởi tạo monorepo pnpm, ESLint, Prettier, tsconfig
- [x] Khung API: Fastify, auth plugin (JWT Neon Auth), kết nối DB và storage, envelope response, Swagger
- [x] Khung web: React, router, TanStack Query, gọi thử `healthz`
- [x] `packages/contracts`: envelope, mã lỗi, enum phiên, schema `healthz`
- [x] Tạo project Neon, branch cho từng người, bật Neon Auth
- [x] CI trên GitHub Actions (lint, typecheck, test, build), xem `.github/workflows/ci.yml`
- [x] Drizzle: bảng nghiệp vụ và migration
- [ ] `packages/contracts`: schema REST còn lại và event WebSocket
- [ ] Spike AI: đo WER, độ trễ, nghe thử TTS tiếng Việt rồi ghi ADR-0001
- [ ] Chuẩn bị 10 CV mẫu có gán nhãn

## Tiến độ backend (04/12/2026, tuần 5)

- [x] Tuần 3: hồ sơ, upload và phân tích CV, JD, tạo phiên
- [x] Tuần 4: phiên text qua REST (bắt đầu, trả lời, follow-up, kết thúc)
- [ ] Tuần 5: voice (STT/TTS, WebSocket)
- [ ] Tuần 6: interview plan, câu hỏi theo ngữ cảnh
- [ ] Tuần 7: báo cáo chấm điểm, lịch sử phiên
- [ ] Web nối API (đăng nhập Neon Auth thật)

## Kiểm thử và nghiệm thu

| Loại          | Phạm vi                                                                    |
| ------------- | -------------------------------------------------------------------------- |
| Unit          | Parser helper, validator, scoring, chuyển trạng thái                       |
| Contract      | OpenAPI, WS event, adapter (dùng adapter giả)                              |
| Integration   | DB, storage, job: upload → parse → phiên → báo cáo                         |
| AI evaluation | Trích xuất CV, độ liên quan, nhất quán rubric trên bộ dữ liệu gắn nhãn     |
| Voice         | STT Việt/Anh, nhiễu, im lặng, ngắt mạng; log độ chính xác và độ trễ        |
| Security      | Upload, phân quyền, truy cập chéo, HTTPS/WSS, rate limit (checklist OWASP) |
| Usability     | 5–10 người dùng thử: tạo phiên, quyền mic, kết thúc, xem báo cáo           |

Tiêu chí hiệu năng: API CRUD p95 ≤ 800 ms, audio phản hồi đầu tiên ≤ 5 giây trong điều kiện mạng thử nghiệm.
