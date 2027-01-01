# API

REST nằm dưới tiền tố `/api/v1`. Swagger UI ở `/docs` khi bật `SWAGGER_ENABLED`. Schema request/response dùng chung giữa api và web được định nghĩa trong `packages/contracts`.

Frontend gọi API: xem [api-frontend-guide.md](api-frontend-guide.md).

## Envelope

Mọi response đều theo cùng một dạng:

```jsonc
// Thành công
{ "data": { }, "error": null, "meta": { "correlationId": "..." } }

// Lỗi
{ "data": null, "error": { "code": "NOT_FOUND", "message": "..." }, "meta": { "correlationId": "..." } }
```

- `meta.correlationId` là id của request, cũng có trong log của server.
- Endpoint phân trang thêm `total`, `page`, `limit`, `totalPages` hoặc `nextCursor` vào `meta`.
- `details` chỉ có khi cần (ví dụ danh sách lỗi validation). Ở môi trường production, lỗi 500 không trả stack.
- Mã lỗi là chuỗi ổn định, định nghĩa trong `packages/contracts/src/common/error-codes.ts`.

## Xác thực

Mọi route yêu cầu header `Authorization: Bearer <JWT>`, trừ `healthz`. JWT lấy từ Neon Auth ở phía client (`authClient.getSession()`, token sống 15 phút). Thiếu hoặc sai token trả `401`.

## Endpoint đã có

| Method | Đường dẫn                                     | Auth  | Mô tả                                        |
| ------ | --------------------------------------------- | ----- | -------------------------------------------- |
| GET    | `/api/v1/healthz`                             | Không | Trạng thái API và kết nối database           |
| GET    | `/api/v1/users/me`                            | Có    | `id`, `email`, `name`, `emailVerified` (JWT) |
| GET    | `/api/v1/users/me/profile`                    | Có    | Hồ sơ người dùng                             |
| PUT    | `/api/v1/users/me/profile`                    | Có    | Tạo hoặc cập nhật hồ sơ                      |
| POST   | `/api/v1/cvs`                                 | Có    | Upload CV                                    |
| GET    | `/api/v1/cvs`                                 | Có    | Danh sách CV theo trang                      |
| GET    | `/api/v1/cvs/:cvId/download`                  | Có    | URL tải CV có hiệu lực 5 phút                |
| GET    | `/api/v1/cvs/:cvId`                           | Có    | Trạng thái và hồ sơ CV                       |
| DELETE | `/api/v1/cvs/:cvId`                           | Có    | Xóa CV                                       |
| POST   | `/api/v1/job-descriptions`                    | Có    | Tạo JD kèm tóm tắt                           |
| POST   | `/api/v1/interviews`                          | Có    | Tạo phiên                                    |
| GET    | `/api/v1/interviews/:id`                      | Có    | Trạng thái phiên                             |
| POST   | `/api/v1/interviews/:id/start`                | Có    | Bắt đầu phiên                                |
| POST   | `/api/v1/interviews/:id/turns/:turnId/answer` | Có    | Trả lời một câu                              |
| POST   | `/api/v1/interviews/:id/next-question`        | Có    | Khôi phục câu hỏi tiếp theo                  |
| GET    | `/api/v1/interviews/:id/report`               | Có    | Xem trạng thái hoặc báo cáo                 |
| POST   | `/api/v1/interviews/:id/report/retry`         | Có    | Thử chấm lại phiên bị lỗi                   |
| POST   | `/api/v1/interviews/:id/finish`               | Có    | Kết thúc phiên                               |

`GET /api/v1/users/me/profile` (cần auth) trả hồ sơ; chưa tạo hồ sơ thì trả `404` với mã `NOT_FOUND`.

`PUT /api/v1/users/me/profile` (cần auth) tạo hoặc cập nhật hồ sơ. Body: `fullName`, `targetRole`, `experienceYears`; trả hồ sơ kèm `createdAt`, `updatedAt`.

`POST /api/v1/job-descriptions` (cần auth) tạo JD. Body: `rawText` (1–20.000 ký tự), `title` tùy chọn (≤ 120). Trả `201` với `id`, `title`, `summary`, `createdAt`. Chưa có hồ sơ thì `409 PROFILE_REQUIRED`. Tóm tắt do Gemini sinh (mẫu cố định nếu server không có `GEMINI_API_KEY`). Lỗi AI: `502 BAD_GATEWAY`, `504 AI_PROVIDER_TIMEOUT`.

`POST /api/v1/interviews` (cần auth) tạo phiên. Body: `cvId`, `role`, `level`, `interviewType`, `durationMinutes`, `language`; tùy chọn `jdId`, `storeAudio`. Trả `201`, trạng thái `READY` nếu CV đã phân tích xong, `DRAFT` nếu đang xử lý. Lỗi: `404 NOT_FOUND` (CV/JD không có hoặc của người khác), `409 PROFILE_REQUIRED`, `422 CV_PARSE_FAILED`.

Các API phiên phỏng vấn yêu cầu đăng nhập và trả về `InterviewState` gồm trạng thái phiên và danh sách lượt.

- `GET /api/v1/interviews/:id` trả trạng thái mới nhất, gồm `endsAt` khi phiên đã bắt đầu.
- `POST /api/v1/interviews/:id/start` lưu hồ sơ CV, tóm tắt JD và kế hoạch 4–12 chủ đề. Câu đầu lấy từ kế hoạch. Nếu AI lỗi hoặc kế hoạch không hợp lệ, server dùng mẫu theo loại phỏng vấn và ngôn ngữ. Gọi lại khi đang chạy trả trạng thái hiện tại. Mỗi người chỉ có một phiên đang chạy (`409 CONFLICT`). Hạn mức `MAX_SESSIONS_PER_DAY` mặc định 3 phiên/ngày theo giờ Việt Nam (`429`).
- `POST /api/v1/interviews/:id/turns/:turnId/answer` nhận `answerText` (1–5000 ký tự). Server lưu trước khi gọi AI. Gửi lại cùng nội dung sau khi làm sạch trả trạng thái hiện tại, đổi nội dung trả `409 SESSION_INVALID_STATE`.
- `POST /api/v1/interviews/:id/next-question` từ chối body (`422`). Khi phiên đang chạy đã lưu câu trả lời cuối và thiếu lượt chờ, API tạo tiếp câu hỏi. Nếu đã có lượt chờ thì trả trạng thái hiện tại.
- `POST /api/v1/interviews/:id/finish` kết thúc phiên với `USER_STOPPED`. Gọi lại sau khi kết thúc trả trạng thái hiện tại.

Khi còn dưới 60 giây, server lưu câu trả lời rồi kết thúc với `TIME_LIMIT`. Server nhận câu đang dở đến 30 giây sau `endsAt`. Quá thời gian này, câu trả lời mới bị từ chối (`409`), phiên được đóng khi truy cập hoặc khi bộ quét chạy mỗi 60 giây.

Server chọn chủ đề theo thứ tự kế hoạch. Khi AI lặp câu chính hoặc câu hỏi sâu, server thử câu mở đầu của các chủ đề chưa dùng, rồi đến bộ câu dự phòng. Hết câu thì kết thúc phiên. Giới hạn là 12 câu chính, 2 câu hỏi sâu trên mỗi câu chính và 6 câu hỏi sâu toàn phiên.

### Báo cáo luyện tập

Khi phiên chuyển sang `COMPLETING`, server đưa việc chấm vào hàng đợi riêng và trả trạng thái ngay. Khi khởi động và mỗi 60 giây, server quét lại các phiên còn ở trạng thái này. Không cần giữ trang mở.

`GET /api/v1/interviews/:id/report` trả `200` với `data` theo kiểu `ReportState` trong `@mock-interview/contracts`.

| status | Dữ liệu và cách xử lý |
| --- | --- |
| `PENDING` | Chờ và gọi lại GET. |
| `READY` | `report` có `rubricVersion`, `overallScore` (0–10), `coverage`, `confidence` (0–1), `criteria`, `strengths`, `improvements`, `actionPlan` và `summary`. Hiển thị lưu ý chỉ dùng cho luyện tập. |
| `FAILED` | `failureCode` và `canRetry`. Chỉ hiện nút thử lại khi `canRetry` là `true`. Transcript vẫn xem được qua API chi tiết phiên. |

Rubric v1 dùng trọng số `RUBRIC_V1`. Behavioral bỏ kiến thức chuyên môn, tổng trọng số áp dụng là 65 theo Q8 đang chờ xác nhận. Tiêu chí thiếu dẫn chứng có điểm `null`. Dưới 2 lượt trả lời hoặc độ phủ dưới 50% trả `INSUFFICIENT_EVIDENCE`, không có điểm và không cho thử lại.

`POST /api/v1/interviews/:id/report/retry` không cần body. Chỉ nhận phiên `FAILED` với `REPORT_GENERATION_FAILED`, trả `200` và `data.status = PENDING`. Cả hai API trả `404` khi phiên không tồn tại hoặc thuộc người khác, `409` khi trạng thái không phù hợp.

### CV (cần auth)

- `POST /api/v1/cvs`: `multipart/form-data`, một file ở trường `file`, PDF hoặc DOCX ≤ 5 MB. Trả `201` với `parseStatus: "PROCESSING"`, phân tích chạy nền. Lỗi: `409 PROFILE_REQUIRED`, `422 CV_INVALID_TYPE`, `413` khi file quá lớn, `502` khi không lưu được file.
- Khi phân tích CV, hệ thống chỉ giữ kỹ năng, kinh nghiệm, dự án và học vấn có `evidence` trích nguyên văn từ CV sau khi chuẩn hóa Unicode và khoảng trắng.
- `GET /api/v1/cvs?limit=20&cursor=…` trả mảng `data` gồm thông tin file và trạng thái của người dùng, mới nhất trước (theo `createdAt`, rồi `id` giảm dần). Không trả văn bản gốc, hồ sơ hay khóa lưu trữ. Bỏ `cursor` ở trang đầu, dùng `meta.nextCursor` cho trang tiếp theo đến khi nhận `null`. Mặc định 20 mục, cho phép 1–50.
- `GET /api/v1/cvs/:cvId/download` trả `data.url` và `data.expiresIn` bằng 300 giây. Giữ kín URL vì ai có liên kết đều có thể tải trong thời hạn này. Trả `404` nếu CV không tồn tại hoặc thuộc người khác, `502` nếu ký URL thất bại.
- `GET /api/v1/cvs/:cvId`: trạng thái và `profile`. `parseErrorCode` là `UNSUPPORTED_SCAN`, `CV_NO_CONTENT` (không có kỹ năng, kinh nghiệm, dự án, học vấn nào) hoặc `CV_PARSE_FAILED`.
- `DELETE /api/v1/cvs/:cvId`: `204`. `409 CONFLICT` nếu CV còn gắn với phiên `DRAFT`, `READY` hoặc `IN_PROGRESS`. Có thể xóa khi phiên đã sang `COMPLETING`.

`healthz` trả `{ status: "ok", database: "up" }`, hoặc `{ status: "degraded", database: "down" }` khi không ping được DB (vẫn là HTTP 200).

## Endpoint dự kiến

Chưa làm, theo thiết kế ban đầu:

| Method | Đường dẫn                | Mục đích                            |
| ------ | ------------------------ | ----------------------------------- |
| GET    | `/interviews`            | Lịch sử phiên (phân trang)          |

## WebSocket (dự kiến)

Đường dẫn `/ws/v1/interviews/:id`, xác thực bằng `wsToken` dùng một lần (khi làm voice, `start` sẽ trả thêm token này), có kiểm tra Origin.

Các event: `session.ready`, `interviewer.speaking`, `answer.recording`, `transcript.final`, `turn.completed`, `session.completed`. Mỗi event có `type`, `sequence`, `payload`. Client bỏ event có sequence cũ và yêu cầu đồng bộ lại khi thấy khoảng trống.
