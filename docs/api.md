# API

REST nằm dưới tiền tố `/api/v1`. Swagger UI ở `/docs` khi bật `SWAGGER_ENABLED`. Schema request/response dùng chung giữa api và web được định nghĩa trong `packages/contracts`.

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

`healthz` trả `{ status: "ok", database: "up" }`, hoặc `{ status: "degraded", database: "down" }` khi không ping được DB (vẫn là HTTP 200).

## Endpoint dự kiến

Chưa làm, theo thiết kế ban đầu (có thêm `PUT /users/me/profile` để tạo hồ sơ lần đăng nhập đầu, xem database-design.md mục 3):

| Method | Đường dẫn                | Mục đích                                    |
| ------ | ------------------------ | ------------------------------------------- |
| POST   | `/cvs`                   | Upload CV, trạng thái `PROCESSING`          |
| GET    | `/cvs/:cvId`             | Trạng thái parse và profile                 |
| DELETE | `/cvs/:cvId`             | Xóa CV (204)                                |
| POST   | `/job-descriptions`      | Tạo JD                                      |
| POST   | `/interviews`            | Tạo phiên `DRAFT` hoặc `READY`              |
| POST   | `/interviews/:id/start`  | Bắt đầu phiên, trả `wsToken`                |
| POST   | `/interviews/:id/finish` | Kết thúc sớm hoặc an toàn, vào `COMPLETING` |
| GET    | `/interviews/:id/report` | Báo cáo, hoặc trạng thái đang xử lý         |
| GET    | `/interviews`            | Lịch sử phiên (phân trang)                  |

## WebSocket (dự kiến)

Đường dẫn `/ws/v1/interviews/:id`, xác thực bằng `wsToken` dùng một lần lấy từ `POST /interviews/:id/start`, có kiểm tra Origin.

Các event: `session.ready`, `interviewer.speaking`, `answer.recording`, `transcript.final`, `turn.completed`, `session.completed`. Mỗi event có `type`, `sequence`, `payload`. Client bỏ event có sequence cũ và yêu cầu đồng bộ lại khi thấy khoảng trống.
