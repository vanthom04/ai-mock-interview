# Hướng dẫn dùng API cho frontend

Tài liệu này chỉ ghi những endpoint **đã chạy được**. Thiết kế đầy đủ và danh sách dự kiến xem ở [api.md](api.md).

## 1. Chạy API và mở Swagger

```bash
pnpm install
pnpm dev   # api: http://localhost:3000, web: http://localhost:5173
```

API cần `apps/api/.env` (xem [getting-started.md](getting-started.md)).

- Swagger UI: http://localhost:3000/docs (khi `SWAGGER_ENABLED=true`)
- OpenAPI JSON: http://localhost:3000/docs/json

Thử endpoint cần đăng nhập trên Swagger: bấm **Authorize**, dán JWT (không gõ chữ `Bearer`), rồi **Try it out**.

Từ web, luôn gọi đường dẫn tương đối `/api/v1/...`. `next.config.ts` đã proxy sang API (`API_PROXY_ORIGIN`, mặc định `http://127.0.0.1:3000`) nên không vướng CORS.

## 2. Lấy JWT

Mọi route cần header `Authorization: Bearer <JWT>`, trừ `healthz`. API không có route đăng ký hay đăng nhập: web làm việc trực tiếp với Neon Auth. JWT sống 15 phút.

### Trong web

Web hiện còn dùng tài khoản demo, cần nối Neon Auth trước:

```bash
pnpm --filter @mock-interview/web add @neon/auth
```

```dotenv
# apps/web/.env.local — cùng giá trị với NEON_AUTH_URL của API
NEXT_PUBLIC_NEON_AUTH_URL="https://..."
```

```ts
import { createAuthClient } from "@neon/auth"

export const authClient = createAuthClient(process.env.NEXT_PUBLIC_NEON_AUTH_URL!)

// Đăng ký: authClient.signUp.email({ email, password, name })
// Đăng nhập: authClient.signIn.email({ email, password })
export const getToken = async () => {
  const { data, error } = await authClient.getSession()
  if (error) throw error
  return data?.session.token
}
```

Đoạn này viết theo [tài liệu Neon Auth](https://neon.com/docs/auth/guides/plugins/jwt), chưa chạy thử trong repo.

### Để thử Swagger khi web chưa có đăng nhập

Chạy trong Git Bash, thay `$AUTH_URL` bằng `NEON_AUTH_URL`. Dùng tài khoản thử trên branch Neon của bạn.

```bash
# Đăng ký một lần (đã có tài khoản thì đổi sang /sign-in/email, bỏ "name")
curl -X POST "$AUTH_URL/sign-up/email" -c cookies.txt \
  -H "Content-Type: application/json" -H "Origin: http://localhost:5173" \
  -d '{"email":"test@example.com","password":"your-password","name":"Test User"}'

# JWT nằm ở response header set-auth-jwt
curl "$AUTH_URL/get-session" -b cookies.txt -H "Origin: http://localhost:5173" -D - -o /dev/null
```

Xong thì xóa `cookies.txt`, đừng commit file này.

## 3. Dạng response

```jsonc
// Thành công
{ "data": { }, "error": null, "meta": { "correlationId": "..." } }

// Lỗi
{ "data": null, "error": { "code": "...", "message": "...", "details": [] }, "meta": { "correlationId": "..." } }
```

Rẽ nhánh theo `error.code`, không theo `message`. Khi báo lỗi cho backend, gửi kèm `meta.correlationId`.

| HTTP | `error.code`          | Khi nào                             | Web nên làm                                 |
| ---- | --------------------- | ----------------------------------- | ------------------------------------------- |
| 401  | `UNAUTHORIZED`        | Thiếu, sai hoặc hết hạn token       | Lấy token mới, không được thì đăng nhập lại |
| 404  | `NOT_FOUND`           | Không có dữ liệu hoặc sai đường dẫn | Tùy endpoint                                |
| 409  | `PROFILE_REQUIRED`    | Chưa tạo hồ sơ                      | Chuyển sang form tạo hồ sơ                  |
| 422  | `VALIDATION_ERROR`    | Body không đúng schema              | Hiện lỗi trên form (`details`)              |
| 413  | `BAD_REQUEST`         | File CV quá 5 MB                    | Báo giới hạn dung lượng                     |
| 422  | `CV_INVALID_TYPE`     | Không phải PDF/DOCX hợp lệ          | Yêu cầu chọn file khác                      |
| 409  | `CONFLICT`            | Xóa CV đang dùng trong phiên        | Giải thích vì sao chưa xóa được             |
| 422  | `CV_PARSE_FAILED`     | CV đã chọn phân tích lỗi            | Yêu cầu chọn hoặc tải CV khác               |
| 502  | `BAD_GATEWAY`         | AI hoặc kho file đang lỗi           | Báo lỗi tạm thời, cho thử lại               |
| 504  | `AI_PROVIDER_TIMEOUT` | AI không trả lời kịp                | Cho thử lại                                 |
| 429  | `TOO_MANY_REQUESTS`   | Quá giới hạn (mặc định 100/phút)    | Chờ rồi thử lại                             |
| 500  | `INTERNAL_ERROR`      | Lỗi server                          | Thông báo chung, cho thử lại                |

Danh sách mã đầy đủ: `packages/contracts/src/common/error-codes.ts`.

## 4. Hàm gọi API gợi ý

```ts
import type { ErrorEnvelope } from "@mock-interview/contracts"

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorEnvelope["error"]["code"],
    message: string
  ) {
    super(message)
  }
}

export async function apiFetch<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set("Authorization", `Bearer ${token}`)
  // Chỉ đặt Content-Type khi có body JSON
  if (typeof init.body === "string") headers.set("Content-Type", "application/json")

  const response = await fetch(`/api/v1${path}`, { ...init, headers })
  const body: unknown = await response.json()

  if (!response.ok) {
    const { error } = body as ErrorEnvelope
    throw new ApiError(response.status, error.code, error.message)
  }
  return (body as { data: T }).data
}
```

Cần kiểm tra response lúc chạy thì dùng `Value.Check` với schema trong contracts, như `apps/web/src/shared/api/api-client.ts`.

## 5. Endpoint

| Method | Đường dẫn                                     | Auth  | Mô tả                      |
| ------ | --------------------------------------------- | ----- | -------------------------- |
| GET    | `/api/v1/healthz`                             | Không | Trạng thái API và database |
| GET    | `/api/v1/users/me`                            | Có    | Tài khoản, lấy từ JWT      |
| GET    | `/api/v1/users/me/profile`                    | Có    | Hồ sơ của người dùng       |
| PUT    | `/api/v1/users/me/profile`                    | Có    | Tạo hoặc cập nhật hồ sơ    |
| POST   | `/api/v1/job-descriptions`                    | Có    | Tạo JD kèm tóm tắt         |
| POST   | `/api/v1/interviews`                          | Có    | Tạo phiên phỏng vấn        |
| GET    | `/api/v1/interviews/:id`                      | Có    | Trạng thái phiên           |
| POST   | `/api/v1/interviews/:id/start`                | Có    | Bắt đầu phiên              |
| POST   | `/api/v1/interviews/:id/turns/:turnId/answer` | Có    | Trả lời một câu            |
| POST   | `/api/v1/interviews/:id/finish`               | Có    | Kết thúc phiên             |
| POST   | `/api/v1/cvs`                                 | Có    | Upload CV                  |
| GET    | `/api/v1/cvs/:cvId`                           | Có    | Trạng thái và hồ sơ CV     |
| DELETE | `/api/v1/cvs/:cvId`                           | Có    | Xóa CV                     |

### GET /healthz

`data`: `{ "status": "ok", "database": "up" }`. Mất database thì là `degraded` / `down`, vẫn HTTP 200.

### GET /users/me

`data`: `{ "id": "...", "email": "...", "name": "...", "emailVerified": false }`

### GET /users/me/profile

`data` (200):

```json
{
  "fullName": "Nguyễn Văn A",
  "targetRole": "FRONTEND",
  "experienceYears": 1,
  "createdAt": "2026-12-04T09:00:00.000Z",
  "updatedAt": "2026-12-04T09:00:00.000Z"
}
```

**404 `NOT_FOUND` nghĩa là người dùng chưa tạo hồ sơ.** Chuyển sang form tạo hồ sơ, đừng coi là lỗi.

### PUT /users/me/profile

Gửi đủ cả 3 trường (ghi đè, không cập nhật từng phần). Trả 200 với `data` như GET, kể cả khi tạo mới.

| Trường            | Kiểu    | Ràng buộc                                                         |
| ----------------- | ------- | ----------------------------------------------------------------- |
| `fullName`        | string  | 1–100 ký tự, không toàn khoảng trắng. Server bỏ khoảng trắng thừa |
| `targetRole`      | string  | `BACKEND`, `FRONTEND` hoặc `FULLSTACK`                            |
| `experienceYears` | integer | 0–50                                                              |

Server tự ép kiểu: `"2"` thành `2`, còn `null` thành `0`. Form nên chặn ô trống trước khi gửi. Trường lạ bị bỏ qua.

```ts
import type { UpsertProfileBody, UserProfile } from "@mock-interview/contracts"

// Trả null khi chưa có hồ sơ
export const getProfile = async (token: string) => {
  try {
    return await apiFetch<UserProfile>("/users/me/profile", token)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

export const saveProfile = (token: string, body: UpsertProfileBody) =>
  apiFetch<UserProfile>("/users/me/profile", token, { method: "PUT", body: JSON.stringify(body) })
```

Giá trị cho dropdown lấy từ `INTERVIEW_ROLES` của `@mock-interview/contracts`, đừng chép tay.

### POST /job-descriptions

Cần có hồ sơ trước, nếu không sẽ nhận `409 PROFILE_REQUIRED`.

| Trường    | Bắt buộc | Ràng buộc                                             |
| --------- | -------- | ----------------------------------------------------- |
| `rawText` | Có       | Text dán vào, 1–20.000 ký tự, không toàn khoảng trắng |
| `title`   | Không    | Tối đa 120 ký tự, bỏ trống thì là `null`              |

Trả `201`:

```json
{
  "id": "…",
  "title": "Backend Developer",
  "summary": {
    "title": "…",
    "responsibilities": ["…"],
    "requiredSkills": ["…"],
    "niceToHave": ["…"],
    "seniorityHints": ["…"]
  },
  "createdAt": "2026-12-04T09:00:00.000Z"
}
```

`summary` do Gemini sinh, thường mất khoảng 10 giây và có thể lâu hơn: cần trạng thái đang chờ. Nếu server không có `GEMINI_API_KEY` thì trả mẫu cố định có nhãn `[mẫu]`.

```ts
import type { CreateJobDescriptionBody, JobDescription } from "@mock-interview/contracts"

export const createJobDescription = (token: string, body: CreateJobDescriptionBody) =>
  apiFetch<JobDescription>("/job-descriptions", token, {
    method: "POST",
    body: JSON.stringify(body)
  })
```

Mỗi lần gọi tạo một JD mới, nên khóa nút gửi khi đang chờ. Chưa có endpoint xem, sửa hay xóa JD: hãy giữ lại `id` để tạo phiên sau này.

### POST /interviews

Cần `cvId` lấy từ `POST /cvs`. CV chưa phân tích xong thì phiên ở `DRAFT`, xong sẽ tự sang `READY`.

| Trường            | Bắt buộc | Giá trị                                                        |
| ----------------- | -------- | -------------------------------------------------------------- |
| `cvId`            | Có       | uuid của CV thuộc người dùng                                   |
| `jdId`            | Không    | uuid của JD. Không chọn thì **bỏ hẳn trường**, đừng gửi `null` |
| `role`            | Có       | `INTERVIEW_ROLES`                                              |
| `level`           | Có       | `INTERVIEW_LEVELS`                                             |
| `interviewType`   | Có       | `INTERVIEW_TYPES`                                              |
| `durationMinutes` | Có       | Số `15`, `30` hoặc `45` (không gửi chuỗi)                      |
| `language`        | Có       | `vi` hoặc `en`                                                 |
| `storeAudio`      | Không    | Mặc định `false`                                               |

Trả `201` với các trường trên (`jdId` là `null` khi không chọn) cùng `id`, `status` (`READY` hoặc `DRAFT`), `version`, `createdAt`. Kiểu: `Interview` trong contracts.

### POST /cvs

Cần có hồ sơ trước. Gửi `multipart/form-data` đúng một file ở trường `file`, không kèm trường khác. PDF (tối đa 20 trang) hoặc DOCX, ≤ 5 MB. CV dạng ảnh scan không đọc được.

```ts
import { CV_MAX_FILE_SIZE_BYTES, type Cv } from "@mock-interview/contracts"

export const uploadCv = (token: string, file: File) => {
  const body = new FormData()
  body.append("file", file)
  // Không tự đặt Content-Type: trình duyệt tự thêm boundary
  return apiFetch<Cv>("/cvs", token, { method: "POST", body })
}

export const getCv = (token: string, cvId: string) => apiFetch<Cv>(`/cvs/${cvId}`, token)

export const isTooLarge = (file: File) => file.size > CV_MAX_FILE_SIZE_BYTES
```

Trả `201` với `parseStatus: "PROCESSING"`. Sau đó gọi `getCv` mỗi 2 giây đến khi:

| `parseStatus` | Ý nghĩa                                                                   |
| ------------- | ------------------------------------------------------------------------- |
| `READY`       | `profile` có dữ liệu                                                      |
| `FAILED`      | `parseErrorCode`: `UNSUPPORTED_SCAN` (CV ảnh scan), `CV_NO_CONTENT` (không có kỹ năng, kinh nghiệm, dự án, học vấn) hoặc `CV_PARSE_FAILED` |

`profile` do Gemini sinh (mẫu có nhãn `[mẫu]` nếu server không có khóa). AI lỗi hoặc quá tải thì CV thành `FAILED` với `CV_PARSE_FAILED`, cho người dùng upload lại. **Khóa gói miễn phí: chỉ thử bằng CV hư cấu.** Chưa có endpoint liệt kê CV, hãy giữ lại `id`.

### DELETE /cvs/:cvId

Trả `204`, **không có body**, nên đừng dùng `apiFetch` (nó luôn đọc JSON).

```ts
export const deleteCv = async (token: string, cvId: string) => {
  const response = await fetch(`/api/v1/cvs/${cvId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` }
  })
  if (!response.ok) throw new Error(`Xóa CV thất bại: ${response.status}`)
}
```

### Phiên phỏng vấn text

Bốn endpoint đều trả cùng một kiểu `InterviewState` (contracts). Câu đang chờ trả lời là lượt có `status: "AWAITING_ANSWER"`.

```ts
import type { InterviewState } from "@mock-interview/contracts"

const post = (token: string, path: string, body?: object) =>
  apiFetch<InterviewState>(path, token, {
    method: "POST",
    // start và finish không có body: đừng gửi Content-Type JSON
    ...(body ? { body: JSON.stringify(body) } : {})
  })

export const getInterview = (token: string, id: string) =>
  apiFetch<InterviewState>(`/interviews/${id}`, token)
export const startInterview = (token: string, id: string) => post(token, `/interviews/${id}/start`)
export const answerTurn = (token: string, id: string, turnId: string, answerText: string) =>
  post(token, `/interviews/${id}/turns/${turnId}/answer`, { answerText })
export const finishInterview = (token: string, id: string) =>
  post(token, `/interviews/${id}/finish`)
```

- `start` và `answer` chờ AI, có thể mất vài chục giây: khóa nút gửi và hiện trạng thái đang chờ.
- `status` khác `IN_PROGRESS` nghĩa là phiên đã đóng. Hiện phiên dừng ở `COMPLETING` vì chưa có báo cáo.
- `endsAt` là hạn của phiên. Server không tự đóng đúng giờ: hết giờ thì web gọi `finish`.
- `answerText` tối đa `ANSWER_MAX_LENGTH` (5000) ký tự.
- AI lỗi thì server dùng câu hỏi dự phòng, phiên vẫn chạy.
- Tải lại trang hoặc nhận `409`: gọi `getInterview` để đồng bộ.

| Lỗi                         | Khi nào                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| `409 SESSION_INVALID_STATE` | CV còn đang xử lý, phiên đã kết thúc, hoặc câu hỏi đã được trả lời |
| `409 CONFLICT`              | Đang có phiên khác `IN_PROGRESS`, cần `finish` phiên đó trước      |
| `429 TOO_MANY_REQUESTS`     | Đã bắt đầu 3 phiên trong ngày (giờ Việt Nam)                       |

## 6. Chưa có

WebSocket, voice, báo cáo và lịch sử **chưa làm**, gọi sẽ nhận 404. Xem danh sách dự kiến ở [api.md](api.md).

## Khi thêm endpoint mới (backend)

Thêm một mục vào tài liệu này, và khai báo `summary`, `body`, `response` trong route để Swagger tự cập nhật.
