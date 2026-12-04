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

| Method | Đường dẫn          | Auth  | Mô tả                                                         |
| ------ | ------------------ | ----- | ------------------------------------------------------------- |
| GET    | `/api/v1/healthz`  | Không | Trạng thái API và kết nối database                            |
| GET    | `/api/v1/users/me` | Có    | Thông tin lấy từ JWT (`id`, `email`, `name`, `emailVerified`) |

`GET /api/v1/users/me/profile` (cần auth) trả hồ sơ; chưa tạo hồ sơ thì trả `404` với mã `NOT_FOUND`.

`PUT /api/v1/users/me/profile` (cần auth) tạo hoặc cập nhật hồ sơ. Body: `fullName`, `targetRole`, `experienceYears`; trả hồ sơ kèm `createdAt`, `updatedAt`.

`POST /api/v1/job-descriptions` (cần auth) tạo JD. Body: `rawText` (1–20.000 ký tự), `title` tùy chọn (≤ 120). Trả `201` với `id`, `title`, `summary`, `createdAt`. Chưa có hồ sơ thì `409 PROFILE_REQUIRED`. Tóm tắt do Gemini sinh (mẫu cố định nếu server không có `GEMINI_API_KEY`). Lỗi AI: `502 BAD_GATEWAY`, `504 AI_PROVIDER_TIMEOUT`.

`POST /api/v1/interviews` (cần auth) tạo phiên. Body: `cvId`, `role`, `level`, `interviewType`, `durationMinutes`, `language`; tùy chọn `jdId`, `storeAudio`. Trả `201`, trạng thái `READY` nếu CV đã phân tích xong, `DRAFT` nếu đang xử lý. Lỗi: `404 NOT_FOUND` (CV/JD không có hoặc của người khác), `409 PROFILE_REQUIRED`, `422 CV_PARSE_FAILED`.

CV (cần auth):

- `POST /api/v1/cvs`: `multipart/form-data`, một file ở trường `file`, PDF hoặc DOCX ≤ 5 MB. Trả `201` với `parseStatus: "PROCESSING"`, phân tích chạy nền. Lỗi: `409 PROFILE_REQUIRED`, `422 CV_INVALID_TYPE`, `413` khi file quá lớn, `502` khi không lưu được file.
- `GET /api/v1/cvs/:cvId`: trạng thái và `profile`. `parseErrorCode` là `UNSUPPORTED_SCAN` hoặc `CV_PARSE_FAILED`.
- `DELETE /api/v1/cvs/:cvId`: `204`. `409 CONFLICT` nếu CV đang gắn với phiên chưa kết thúc.

`healthz` trả `{ status: "ok", database: "up" }`, hoặc `{ status: "degraded", database: "down" }` khi không ping được DB (vẫn là HTTP 200).

## Endpoint dự kiến

Chưa làm, theo thiết kế ban đầu:

| Method | Đường dẫn                | Mục đích                                    |
| ------ | ------------------------ | ------------------------------------------- |
| POST   | `/interviews/:id/start`  | Bắt đầu phiên, trả `wsToken`                |
| POST   | `/interviews/:id/finish` | Kết thúc sớm hoặc an toàn, vào `COMPLETING` |
| GET    | `/interviews/:id/report` | Báo cáo, hoặc trạng thái đang xử lý         |
| GET    | `/interviews`            | Lịch sử phiên (phân trang)                  |

## WebSocket (dự kiến)

Đường dẫn `/ws/v1/interviews/:id`, xác thực bằng `wsToken` dùng một lần lấy từ `POST /interviews/:id/start`, có kiểm tra Origin.

Các event: `session.ready`, `interviewer.speaking`, `answer.recording`, `transcript.final`, `turn.completed`, `session.completed`. Mỗi event có `type`, `sequence`, `payload`. Client bỏ event có sequence cũ và yêu cầu đồng bộ lại khi thấy khoảng trống.
