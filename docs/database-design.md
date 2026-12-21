# Thiết kế cơ sở dữ liệu — AI Mock Interview

## 1. Nguyên tắc

1. **Một nguồn sự thật cho vòng đời phiên**: `interview_sessions.status` + `version` (optimistic concurrency).
2. **Snapshot bất biến**: CV/JD được chụp vào phiên khi bắt đầu, sửa hoặc xóa CV/JD sau đó không làm đổi phiên đã chạy.
3. **Cột có kiểu cho khóa, trạng thái, thời gian và trường lọc phổ biến; JSONB chỉ cho cấu trúc đổi theo phiên bản schema** (Bảng 4.2).
4. **Truy vết AI**: mỗi profile/summary/report lưu `schemaVersion`, `promptVersion`, `modelId`, `createdAt`.
5. **Không lưu dữ liệu không cần thiết**: audio chỉ lưu khi người dùng đồng ý; không lưu secrets của provider; không log CV/audio.
6. **Mọi truy vấn đều lọc theo `user_id`** (FR-01: không truy cập dữ liệu người khác).
7. Quy ước: bảng và cột `snake_case`, khóa chính `uuid` (`gen_random_uuid()`), thời gian `timestamptz`, enum Postgres lấy từ `packages/contracts` để một nguồn duy nhất cho API và DB.

## 2. Tổng quan

```mermaid
erDiagram
  NEON_AUTH_USER ||--o| USER_PROFILES : "sub = user_id"
  USER_PROFILES ||--o{ CV_DOCUMENTS : owns
  USER_PROFILES ||--o{ JOB_DESCRIPTIONS : owns
  USER_PROFILES ||--o{ INTERVIEW_SESSIONS : owns
  USER_PROFILES ||--o{ AI_USAGE_EVENTS : "cost log"
  CV_DOCUMENTS |o--o{ INTERVIEW_SESSIONS : "cv_id (SET NULL)"
  JOB_DESCRIPTIONS |o--o{ INTERVIEW_SESSIONS : "jd_id (SET NULL)"
  INTERVIEW_SESSIONS ||--o{ INTERVIEW_TURNS : has
  INTERVIEW_SESSIONS ||--o{ EVALUATION_REPORTS : has
  INTERVIEW_SESSIONS ||--o{ AI_USAGE_EVENTS : logs
```

| Thực thể (Bảng 4.2) | Bảng trong thiết kế                            | Thay đổi                                          |
| ------------------- | ---------------------------------------------- | ------------------------------------------------- |
| users               | `neon_auth.*` (Neon quản lý) + `user_profiles` | Tách tài khoản (Neon Auth) khỏi hồ sơ nghiệp vụ   |
| cv_documents        | `cv_documents`                                 | Giữ                                               |
| job_descriptions    | `job_descriptions`                             | Giữ                                               |
| interview_sessions  | `interview_sessions`                           | Giữ, bổ sung cột giới hạn, kết thúc, `wsToken`    |
| interview_turns     | `interview_turns`                              | Giữ                                               |
| evaluation_reports  | `evaluation_reports`                           | Giữ                                               |
| (6.4 Chi phí)       | `ai_usage_events`                              | Bảng log chi phí theo `sessionId`, task, provider |

## 3. Kết hợp Neon Auth

- Neon Auth lưu người dùng, session, tài khoản OAuth trong schema `neon_auth` của cùng database. **Ứng dụng không tạo, không sửa và không migrate schema này.** Bảng `user_profiles` và mọi bảng nghiệp vụ nằm ở schema `public` và vẫn được migrate bình thường.
- Định danh người dùng là claim `sub` của JWT, kiểu **`uuid`** (khớp `neon_auth."user".id`). Ở phía API nó là chuỗi trong `request.user.id`.
- `user_profiles.user_id` = `sub`. Mọi bảng nghiệp vụ trỏ về `user_profiles(user_id)` với `ON DELETE CASCADE`, nên xóa một dòng profile sẽ xóa sạch dữ liệu của người đó.
- **`user_profiles.user_id` có khóa ngoại tới `neon_auth."user"(id)` ON DELETE CASCADE** (cách Neon hướng dẫn trong các guide Managed Better Auth + Drizzle). Hệ quả: không thể tạo profile cho tài khoản không tồn tại, và xóa tài khoản trong Neon Auth sẽ tự xóa profile cùng toàn bộ dữ liệu phía sau (CV, phiên, lượt, báo cáo, log chi phí).
- **Cách khai báo trong Drizzle**: file `schema/neon-auth.ts` chỉ khai báo tối thiểu `neon_auth.user(id)` để tạo khóa ngoại và **không được `export` trong `schema/index.ts`**. Đã kiểm chứng: nếu export, `drizzle-kit generate` vẫn sinh `CREATE SCHEMA neon_auth` và `CREATE TABLE neon_auth.user` dù có `schemaFilter: ['public']` (filter này chỉ áp dụng khi introspect/push, không lọc những gì đã khai báo trong code).
- **Điều kiện khi migrate**: phải bật Neon Auth trên branch trước khi chạy migration (bảng `neon_auth.user` phải tồn tại). Với test/CI dùng `tests/fixtures/neon-auth-stub.sql` để giả lập.
- **Kiểm tra trên branch của bạn** trước khi migrate: tên bảng và kiểu cột (đã xác nhận trên branch dev: `id` là `uuid`). Chạy `SELECT table_name FROM information_schema.tables WHERE table_schema = 'neon_auth';` và `\d neon_auth."user"`. Nếu project dùng bản Neon Auth cũ (Stack Auth) thì bảng là `neon_auth.users_sync`, cần đổi tên bảng trong `schema/neon-auth.ts`.
- **Xóa tài khoản ngoài ứng dụng sẽ không xóa file** trong Neon Object Storage (khóa ngoại chỉ xóa dòng DB). Luồng xóa chuẩn: ứng dụng xóa tiền tố `users/{userId}/` trong bucket trước, rồi mới xóa tài khoản.
- **Onboarding**: lần đăng nhập đầu, web gọi `PUT /users/me/profile` để tạo profile (họ tên, vị trí mục tiêu, số năm kinh nghiệm — Bảng 3.1 yêu cầu bắt buộc). Các route khác trả lỗi `PROFILE_REQUIRED` nếu chưa có profile.
- Không lưu email hay mật khẩu trong bảng ứng dụng; cần email thì đọc từ claim hoặc từ Neon Auth.

## 4. Enum

Nguồn: `packages/contracts/src/enums.ts`; Drizzle dùng `pgEnum(name, values)` từ các hằng này.

| Enum Postgres        | Giá trị                                                                                                   | Nguồn                                               |
| -------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `interview_role`     | `BACKEND`, `FRONTEND`, `FULLSTACK`                                                                        | Chuyên đề                                           |
| `interview_level`    | `FRESHER`, `JUNIOR`, `MIDDLE`, `SENIOR`                                                                   | Chuyên đề ghi "Fresher đến Senior"; hai mức giữa là |
| `interview_type`     | `TECHNICAL`, `BEHAVIORAL`, `MIXED`                                                                        | Chuyên đề                                           |
| `interview_language` | `vi`, `en`                                                                                                | Chuyên đề                                           |
| `session_status`     | `DRAFT`, `READY`, `IN_PROGRESS`, `COMPLETING`, `COMPLETED`, `FAILED`, `CANCELLED`                         | Bảng 4.1                                            |
| `session_end_reason` | `TIME_LIMIT`, `QUESTION_LIMIT`, `USER_STOPPED`, `CONNECTION_LOST`, `SYSTEM_ERROR`                         | Từ FR-08                                            |
| `parse_status`       | `PROCESSING`, `READY`, `FAILED`                                                                           | Chuyên đề (CV ở trạng thái `PROCESSING`)            |
| `cv_file_type`       | `PDF`, `DOCX`                                                                                             | Bảng 3.1                                            |
| `turn_kind`          | `MAIN`, `FOLLOW_UP`                                                                                       |                                                     |
| `turn_status`        | `AWAITING_ANSWER`, `ANSWERED`, `SILENT`, `INTERRUPTED`                                                    | Từ luật im lặng/ngắt mạng                           |
| `turn_next_action`   | `FOLLOW_UP`, `NEXT_TOPIC`, `END`                                                                          | Bảng 5.1 (nextAction)                               |
| `ai_task`            | `CV_PROFILE`, `JD_SUMMARY`, `INTERVIEW_PLAN`, `NEXT_QUESTION`, `QUICK_EVAL`, `FINAL_REPORT`, `STT`, `TTS` | Bảng 5.1 + pipeline                                 |

## 5. Chi tiết bảng

### 5.1. `user_profiles`

Hồ sơ nghiệp vụ, gắn với tài khoản Neon Auth.

| Cột                | Kiểu           | Null     | Ràng buộc / mặc định                                  | Ghi chú                |
| ------------------ | -------------- | -------- | ----------------------------------------------------- | ---------------------- |
| `user_id`          | uuid           | NOT NULL | **PK**, FK → `neon_auth."user"(id)` ON DELETE CASCADE | Claim `sub`            |
| `full_name`        | text           | NOT NULL | CHECK 1 ≤ độ dài ≤ 100, không toàn khoảng trắng       | Chuẩn hóa khoảng trắng |
| `target_role`      | interview_role | NOT NULL |                                                       | Vị trí mục tiêu        |
| `experience_years` | smallint       | NOT NULL | CHECK 0 ≤ giá trị ≤ 50                                |                        |
| `created_at`       | timestamptz    | NOT NULL | default `now()`                                       |                        |
| `updated_at`       | timestamptz    | NOT NULL | default `now()`                                       |                        |

### 5.2. `cv_documents`

| Cột                         | Kiểu         | Null     | Ràng buộc / mặc định                   | Ghi chú                                               |
| --------------------------- | ------------ | -------- | -------------------------------------- | ----------------------------------------------------- |
| `id`                        | uuid         | NOT NULL | **PK**, default random                 |                                                       |
| `user_id`                   | uuid         | NOT NULL | FK → `user_profiles` ON DELETE CASCADE |                                                       |
| `original_file_name`        | text         | NOT NULL | CHECK độ dài ≤ 255                     | Chỉ để hiển thị, không dùng làm khóa lưu trữ          |
| `file_type`                 | cv_file_type | NOT NULL |                                        | Xác định bằng chữ ký file, không tin phần mở rộng     |
| `file_size_bytes`           | integer      | NOT NULL | CHECK 1 ≤ giá trị ≤ 5 242 880          | Giới hạn 5 MB                                         |
| `storage_key`               | text         | NOT NULL | **UNIQUE**                             | Khóa trong Neon Object Storage (mục 7)                |
| `parse_status`              | parse_status | NOT NULL | default `PROCESSING`                   |                                                       |
| `parse_error_code`          | text         | NULL     |                                        | `CV_PARSE_FAILED`, `UNSUPPORTED_SCAN`... khi `FAILED` |
| `raw_text`                  | text         | NULL     |                                        | Văn bản đã làm sạch; có khi `READY`                   |
| `profile`                   | jsonb        | NULL     |                                        | `CandidateProfile` (mục 6)                            |
| `profile_schema_version`    | smallint     | NULL     |                                        |                                                       |
| `profile_prompt_version`    | text         | NULL     |                                        |                                                       |
| `profile_model_id`          | text         | NULL     |                                        |                                                       |
| `parsed_at`                 | timestamptz  | NULL     |                                        |                                                       |
| `created_at` / `updated_at` | timestamptz  | NOT NULL | default `now()`                        |                                                       |

- CHECK: `parse_status <> 'READY' OR (raw_text IS NOT NULL AND profile IS NOT NULL)`.
- Index: `(user_id, created_at DESC)` cho danh sách CV.
- Xóa là **xóa thật** (không soft delete) vì yêu cầu quyền riêng tư; xem mục 8.

### 5.3. `job_descriptions`

MVP chỉ nhận JD **dạng text dán vào** **[Đề xuất]**; nếu cần JD dạng file sẽ thêm cột `storage_key` sau. Tóm tắt JD sinh đồng bộ khi tạo (Bảng 4.3 trả "JD summary"), nên bản ghi chỉ tồn tại khi đã có summary hợp lệ.

| Cột                         | Kiểu        | Null     | Ràng buộc / mặc định         | Ghi chú                          |
| --------------------------- | ----------- | -------- | ---------------------------- | -------------------------------- |
| `id`                        | uuid        | NOT NULL | **PK**                       |                                  |
| `user_id`                   | uuid        | NOT NULL | FK → `user_profiles` CASCADE |                                  |
| `title`                     | text        | NULL     | CHECK độ dài ≤ 120           | Nhãn do người dùng đặt           |
| `raw_text`                  | text        | NOT NULL | CHECK 1 ≤ độ dài ≤ 20 000    | Giới hạn sau làm sạch (Bảng 3.1) |
| `summary`                   | jsonb       | NOT NULL |                              | Tóm tắt có cấu trúc (mục 6)      |
| `summary_schema_version`    | smallint    | NOT NULL |                              |                                  |
| `summary_prompt_version`    | text        | NOT NULL |                              |                                  |
| `summary_model_id`          | text        | NOT NULL |                              |                                  |
| `created_at` / `updated_at` | timestamptz | NOT NULL | default `now()`              |                                  |

Index: `(user_id, created_at DESC)`.

### 5.4. `interview_sessions`

Nguồn sự thật của vòng đời phiên (Bảng 4.1).

| Cột                           | Kiểu               | Null     | Ràng buộc / mặc định                       | Ghi chú                                                      |
| ----------------------------- | ------------------ | -------- | ------------------------------------------ | ------------------------------------------------------------ |
| `id`                          | uuid               | NOT NULL | **PK**                                     |                                                              |
| `user_id`                     | uuid               | NOT NULL | FK → `user_profiles` CASCADE               |                                                              |
| `status`                      | session_status     | NOT NULL | default `DRAFT`                            |                                                              |
| `version`                     | integer            | NOT NULL | default 1                                  | Tăng mỗi lần đổi trạng thái; update kèm `WHERE version = $n` |
| `role`                        | interview_role     | NOT NULL |                                            |                                                              |
| `level`                       | interview_level    | NOT NULL |                                            |                                                              |
| `interview_type`              | interview_type     | NOT NULL |                                            |                                                              |
| `duration_minutes`            | smallint           | NOT NULL | CHECK IN (15, 30, 45)                      |                                                              |
| `language`                    | interview_language | NOT NULL |                                            |                                                              |
| `max_questions`               | smallint           | NOT NULL | CHECK > 0                                  | Sao chép từ `INTERVIEW_LIMITS` lúc tạo (mặc định 12)         |
| `max_follow_ups_per_question` | smallint           | NOT NULL | CHECK ≥ 0                                  | Mặc định 2                                                   |
| `max_follow_ups_total`        | smallint           | NOT NULL | CHECK ≥ 0                                  | Mặc định 6                                                   |
| `store_audio`                 | boolean            | NOT NULL | default false                              | Người dùng đồng ý lưu audio                                  |
| `cv_id`                       | uuid               | NULL     | FK → `cv_documents` ON DELETE SET NULL     | NULL sau khi CV bị xóa                                       |
| `jd_id`                       | uuid               | NULL     | FK → `job_descriptions` ON DELETE SET NULL | JD tùy chọn                                                  |
| `context_snapshot`            | jsonb              | NULL     |                                            | Chụp khi `READY → IN_PROGRESS`, **không sửa sau đó**         |
| `interview_plan`              | jsonb              | NULL     |                                            | Khung mục tiêu theo giai đoạn (mục 6)                        |
| `ws_token_hash`               | text               | NULL     |                                            | Băm của `wsToken`; NULL khi đã dùng                          |
| `ws_token_expires_at`         | timestamptz        | NULL     |                                            | Hạn rất ngắn (vài chục giây)                                 |
| `started_at`                  | timestamptz        | NULL     |                                            |                                                              |
| `ended_at`                    | timestamptz        | NULL     | CHECK `ended_at >= started_at`             |                                                              |
| `end_reason`                  | session_end_reason | NULL     |                                            | Dùng để tính `confidence` (phiên dừng sớm)                   |
| `failure_code`                | text               | NULL     |                                            | Khi `FAILED`                                                 |
| `created_at` / `updated_at`   | timestamptz        | NOT NULL | default `now()`                            |                                                              |

Ràng buộc bổ sung:

- CHECK: `status NOT IN ('IN_PROGRESS','COMPLETING','COMPLETED','FAILED') OR context_snapshot IS NOT NULL`.
- CHECK: `status NOT IN ('COMPLETING','COMPLETED') OR end_reason IS NOT NULL`.
- CHECK: `status NOT IN ('IN_PROGRESS','COMPLETING','COMPLETED','FAILED') OR started_at IS NOT NULL` (rate limit đếm theo `started_at`).
- Khóa ngoại `(cv_id, user_id)`, `(jd_id, user_id)` chặn gắn CV/JD của người khác (`SET NULL` khi xóa vẫn do khóa ngoại đơn lo). API vẫn lọc theo `user_id` để trả 404 thay vì lỗi 500.
- `updated_at` chỉ tự cập nhật khi ghi qua Drizzle; câu SQL thuần phải tự gán.

Index:

- `(user_id, created_at DESC)`: lịch sử phiên (FR-10).
- `(user_id, started_at)` WHERE `started_at IS NOT NULL`: đếm phiên theo ngày cho rate limit (3 phiên/ngày).
- UNIQUE `(user_id)` WHERE `status = 'IN_PROGRESS'`: mỗi người chỉ một phiên đang chạy.
- `(status, updated_at)` WHERE `status IN ('IN_PROGRESS','COMPLETING')`: job dọn phiên treo và khôi phục khi khởi động lại.

`wsToken` dùng một lần, tiêu thụ nguyên tử trong một câu lệnh:

```sql
UPDATE interview_sessions
SET ws_token_hash = NULL, ws_token_expires_at = NULL
WHERE id = $1 AND ws_token_hash = $2 AND ws_token_expires_at > now()
RETURNING id;
```

### 5.5. `interview_turns`

Mỗi lượt gồm một câu hỏi và câu trả lời, lưu theo thứ tự bất biến.

| Cột                         | Kiểu             | Null     | Ràng buộc / mặc định              | Ghi chú                                                              |
| --------------------------- | ---------------- | -------- | --------------------------------- | -------------------------------------------------------------------- |
| `id`                        | uuid             | NOT NULL | **PK**                            |                                                                      |
| `session_id`                | uuid             | NOT NULL | FK → `interview_sessions` CASCADE |                                                                      |
| `sequence_no`               | integer          | NOT NULL | CHECK > 0                         | Thứ tự lượt, bắt đầu từ 1                                            |
| `main_question_no`          | smallint         | NOT NULL | CHECK > 0                         | Câu chính mà lượt này thuộc về; follow-up dùng chung số              |
| `kind`                      | turn_kind        | NOT NULL |                                   |                                                                      |
| `question_text`             | text             | NOT NULL |                                   |                                                                      |
| `question_meta`             | jsonb            | NOT NULL |                                   | `category`, `difficulty`, `targetCompetency`, phase, meta AI (mục 6) |
| `asked_at`                  | timestamptz      | NOT NULL |                                   |                                                                      |
| `status`                    | turn_status      | NOT NULL | default `AWAITING_ANSWER`         |                                                                      |
| `answer_text`               | text             | NULL     |                                   | Transcript cuối                                                      |
| `answer_started_at`         | timestamptz      | NULL     |                                   |                                                                      |
| `answered_at`               | timestamptz      | NULL     |                                   |                                                                      |
| `stt_confidence`            | real             | NULL     | CHECK 0 ≤ giá trị ≤ 1             | Đầu vào để giảm `confidence` báo cáo                                 |
| `audio_storage_key`         | text             | NULL     |                                   | Chỉ có khi `store_audio = true`                                      |
| `audio_duration_ms`         | integer          | NULL     | CHECK ≥ 0                         |                                                                      |
| `quick_evaluation`          | jsonb            | NULL     |                                   | `QuickEvaluation` (mục 6)                                            |
| `next_action`               | turn_next_action | NULL     |                                   | Quyết định cuối của Orchestrator sau lượt này                        |
| `created_at` / `updated_at` | timestamptz      | NOT NULL | default `now()`                   |                                                                      |

Ràng buộc:

- **UNIQUE `(session_id, sequence_no)`** (Bảng 4.2).
- CHECK: `status <> 'ANSWERED' OR answer_text IS NOT NULL`.
- Index `(session_id, main_question_no)`: đếm follow-up theo câu để áp giới hạn.

Quy tắc ứng dụng: khi phiên sang `COMPLETING`, transcript bị khóa (không cho ghi thêm vào `interview_turns`). Có thể bảo vệ thêm bằng trigger nếu cần.

### 5.6. `evaluation_reports`

Chỉ lưu báo cáo đã qua kiểm định (Bảng 5.1). Retry tạo bản ghi mới, bản cũ đặt `is_current = false`.

| Cột                     | Kiểu         | Null     | Ràng buộc / mặc định              | Ghi chú                                           |
| ----------------------- | ------------ | -------- | --------------------------------- | ------------------------------------------------- |
| `id`                    | uuid         | NOT NULL | **PK**                            |                                                   |
| `session_id`            | uuid         | NOT NULL | FK → `interview_sessions` CASCADE |                                                   |
| `is_current`            | boolean      | NOT NULL | default true                      |                                                   |
| `overall_score`         | numeric(3,1) | NOT NULL | CHECK 0 ≤ giá trị ≤ 10            | Trung bình có trọng số, dùng cho lịch sử và FR-11 |
| `confidence`            | numeric(3,2) | NOT NULL | CHECK 0 ≤ giá trị ≤ 1             | Hiển thị như lưu ý, không dùng chỉnh điểm         |
| `rubric_version`        | text         | NOT NULL |                                   | Phiên bản trọng số rubric                         |
| `report`                | jsonb        | NOT NULL |                                   | `FinalReport` (mục 6)                             |
| `report_schema_version` | smallint     | NOT NULL |                                   |                                                   |
| `prompt_version`        | text         | NOT NULL |                                   |                                                   |
| `model_id`              | text         | NOT NULL |                                   |                                                   |
| `created_at`            | timestamptz  | NOT NULL | default `now()`                   |                                                   |

Ràng buộc: UNIQUE `(session_id)` WHERE `is_current` (một báo cáo hiện hành mỗi phiên). Khi retry, đổi `is_current` của bản cũ và chèn bản mới trong cùng một transaction.

### 5.7. `ai_usage_events`

Phục vụ dashboard chi phí theo `sessionId`, task, provider (chuyên đề mục 6.4). Chỉ ghi, không đọc trong luồng nghiệp vụ; có thể làm muộn (từ tuần 5–6, khi tích hợp provider).

| Cột                              | Kiểu          | Null     | Ràng buộc / mặc định              | Ghi chú                                            |
| -------------------------------- | ------------- | -------- | --------------------------------- | -------------------------------------------------- |
| `id`                             | bigint        | NOT NULL | **PK**, identity                  |                                                    |
| `user_id`                        | uuid          | NOT NULL | FK → `user_profiles` CASCADE      |                                                    |
| `session_id`                     | uuid          | NULL     | FK → `interview_sessions` CASCADE | NULL với tác vụ ngoài phiên (parse CV, tóm tắt JD) |
| `task`                           | ai_task       | NOT NULL |                                   |                                                    |
| `provider`                       | text          | NOT NULL |                                   |                                                    |
| `model_id`                       | text          | NOT NULL |                                   |                                                    |
| `input_tokens` / `output_tokens` | integer       | NULL     |                                   | LLM                                                |
| `audio_seconds`                  | numeric(8,2)  | NULL     |                                   | STT                                                |
| `characters`                     | integer       | NULL     |                                   | TTS                                                |
| `latency_ms`                     | integer       | NOT NULL |                                   |                                                    |
| `estimated_cost_usd`             | numeric(10,6) | NULL     |                                   |                                                    |
| `outcome`                        | text          | NOT NULL |                                   | `OK`, `TIMEOUT`, `ERROR`, ...                      |
| `created_at`                     | timestamptz   | NOT NULL | default `now()`                   |                                                    |

Index: `(session_id)`, `(created_at)`.

## 6. Cấu trúc JSONB

Schema chính thức định nghĩa bằng TypeBox trong `packages/contracts` (hoặc `apps/api/src/ai/schemas`), kiểm định bằng Ajv trước khi lưu. Dưới đây là hình dạng dự kiến. Các trường bắt buộc theo Bảng 5.1 được giữ nguyên; phần chi tiết bên trong là **[Đề xuất]**.

| JSONB              | Cột chứa                           | Hình dạng                                                                                                                                                                                                                         |
| ------------------ | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CandidateProfile` | `cv_documents.profile`             | `skills[]`, `experience[]`, `projects[]`, `education[]`, `gaps[]`. Mỗi phần tử (trừ `gaps`) có `evidence` là đoạn trích trong CV. Không bịa trường thiếu                                                                          |
| `JdSummary`        | `job_descriptions.summary`         | `title`, `responsibilities[]`, `requiredSkills[]`, `niceToHave[]`, `seniorityHints`                                                                                                                                               |
| `context_snapshot` | `interview_sessions`               | `schemaVersion`, `config` (role, level, type, duration, language, giới hạn), `candidate` (`fullName`, `targetRole`, `experienceYears`, `profile`), `jd` (summary hoặc `null`), `cv` (`id`, `fileName`). **Không chép `raw_text`** |
| `interview_plan`   | `interview_sessions`               | `schemaVersion`, `promptVersion`, `modelId`, `phases[]` (`WARM_UP`, `TECHNICAL_CORE`, `DEEP_DIVE`, `BEHAVIORAL` nếu chọn, `CLOSING`), mỗi phase có mục tiêu năng lực, ưu tiên, ngân sách câu hỏi                                  |
| `question_meta`    | `interview_turns`                  | `category`, `difficulty`, `targetCompetency`, `phase`, `promptVersion`, `modelId`                                                                                                                                                 |
| `QuickEvaluation`  | `interview_turns.quick_evaluation` | `score` (0–10), `evidence[]` (trích từ câu trả lời), `covered[]` (năng lực đã phủ), `shouldFollowUp`                                                                                                                              |
| `FinalReport`      | `evaluation_reports.report`        | `overallScore`, `criteria[]` (khóa, điểm, trọng số, nhận xét, `evidence[]`), `strengths[]`, `improvements[]`, `actionPlan[]`                                                                                                      |

Quy ước `evidence`: `{ sequenceNo, quote }`, trong đó `quote` **phải xuất hiện nguyên văn trong `answer_text` của lượt `sequenceNo`**. Nhờ vậy việc kiểm tra "evidence có trong transcript" (Bảng 5.1) là phép so khớp chuỗi trên DB. Điểm thành phần phải khớp điểm tổng theo trọng số rubric.

## 7. Neon Object Storage

Neon Object Storage là kho tương thích S3 nằm cùng project với Postgres, mỗi branch có không gian lưu trữ riêng, dùng chung hệ thống credential. Gói Free có 5 GB mỗi project. Có ở các region AWS gồm US East (Ohio), US East (N. Virginia), Europe (Frankfurt) và Asia Pacific (Singapore); hãy xác nhận region project của bạn trong Console.

### 7.1. Bucket và khóa

- **Một bucket riêng tư** (`private`: mọi thao tác đều cần credential), ví dụ `mock-interview`. Không dùng `public_read`.
- Khóa do hệ thống sinh, **không bao giờ dùng tên file người dùng**:

| Loại               | Khóa                                                            | Cột DB                              |
| ------------------ | --------------------------------------------------------------- | ----------------------------------- |
| CV                 | `users/{userId}/cvs/{cvId}.{pdf\|docx}`                         | `cv_documents.storage_key`          |
| Audio lượt trả lời | `users/{userId}/interviews/{sessionId}/turns/{sequenceNo}.webm` | `interview_turns.audio_storage_key` |

Tiền tố `users/{userId}/` cho phép liệt kê và xóa toàn bộ tệp của một người.

### 7.2. Luồng

**Upload CV** (qua API, không để trình duyệt ghi trực tiếp vào bucket, nên không cần cấu hình CORS cho bucket):

```
Client ──multipart (≤5MB)──► API
API: allowlist đuôi file → kiểm tra chữ ký (PDF: "%PDF-", DOCX: ZIP + cấu trúc) → sinh cvId
API: INSERT cv_documents (PROCESSING, storage_key)  →  PutObject lên bucket
       └ PutObject lỗi ⇒ xóa dòng vừa tạo, trả lỗi
API: đưa job parse vào hàng đợi in-process → 201 (PROCESSING)
Job: trích văn bản (từ file còn trong bộ nhớ) → LLM → profile JSON → UPDATE READY | FAILED
       └ READY ⇒ phiên DRAFT đang chờ CV này chuyển sang READY
```

**Audio** (chỉ khi `store_audio = true`): API gom chunk của một lượt rồi `PutObject` sau khi lượt kết thúc. Lưu audio lỗi **không được làm hỏng phiên**: ghi log, để `audio_storage_key` NULL.

**Xem lại / tải về**: API kiểm tra quyền sở hữu rồi cấp **presigned GET URL** có thời hạn ngắn (≤ 10 phút). Không trả URL cố định.

### 7.3. Cấu hình client S3

Dùng AWS SDK for JavaScript, trỏ về endpoint của branch:

```ts
import { S3Client } from "@aws-sdk/client-s3"

const s3 = new S3Client({
  region: env.AWS_REGION,
  endpoint: env.AWS_ENDPOINT_URL_S3,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY
  },
  forcePathStyle: true,
  requestChecksumCalculation: "WHEN_REQUIRED"
})
```

Biến môi trường (xem `apps/api/.env.example`): `STORAGE_BUCKET`, `STORAGE_URL_EXPIRES_SECONDS`, `AWS_REGION`, `AWS_ENDPOINT_URL_S3`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`. Tạo credential theo hướng dẫn Object Storage quickstart của Neon. Mỗi thành viên dùng credential của branch riêng.

### 7.4. Dung lượng và lưu giữ

- CV ≤ 5 MB; audio WebM/Opus một phiên 30 phút ước chừng vài MB, đủ thoải mái trong 5 GB cho đồ án.
- Job dọn audio sau N ngày (ví dụ 30), xóa object rồi đặt `audio_storage_key = NULL`. Chưa có lifecycle rule tự động nên dọn bằng job.

## 8. Vòng đời dữ liệu và xóa

| Hành động                                          | Tác động DB                                                                                                                                          | Tác động storage                                     |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Xóa CV (`DELETE /cvs/{id}`)                        | Từ chối nếu CV đang gắn với phiên `DRAFT/READY/IN_PROGRESS/COMPLETING`; ngược lại xóa dòng, `interview_sessions.cv_id` thành NULL (snapshot vẫn còn) | Xóa object CV (thử lại nếu lỗi, ghi log khóa mồ côi) |
| Xóa JD                                             | Xóa dòng; `jd_id` thành NULL                                                                                                                         | Không có                                             |
| Xóa phiên **[Đề xuất: `DELETE /interviews/{id}`]** | Cascade `interview_turns`, `evaluation_reports`, `ai_usage_events`                                                                                   | Xóa các object audio trong tiền tố của phiên         |
| Xóa toàn bộ dữ liệu của người dùng                 | Xóa `user_profiles` ⇒ cascade mọi bảng                                                                                                               | Xóa tiền tố `users/{userId}/`                        |
| Hủy phiên (`CANCELLED`)                            | Chỉ đổi trạng thái                                                                                                                                   | Giữ audio theo chính sách chung                      |

Việc xóa tài khoản trong Neon Auth nằm ngoài phạm vi MVP.

Job phục hồi (chạy khi khởi động và định kỳ, vì hàng đợi in-process không bền):

- `cv_documents` ở `PROCESSING` quá ~10 phút ⇒ đặt `FAILED` (`CV_PARSE_FAILED`).
- `interview_sessions` ở `IN_PROGRESS` không hoạt động quá thời lượng + ngưỡng ⇒ đóng phiên an toàn (`CONNECTION_LOST`) và sang `COMPLETING`.
- `interview_sessions` ở `COMPLETING` chưa có báo cáo hiện hành ⇒ chạy lại sinh báo cáo (tối đa 1 retry, sau đó `FAILED`).

## 9. Truy vấn chính và chỉ mục

| Nhu cầu                           | Truy vấn                                                                                                                 | Chỉ mục                                         |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| Danh sách CV                      | `WHERE user_id = $1 ORDER BY created_at DESC`                                                                            | `cv_documents (user_id, created_at DESC)`       |
| Lịch sử phiên (FR-10)             | `WHERE user_id = $1 ORDER BY created_at DESC` (phân trang keyset theo `(created_at, id)`), `LEFT JOIN` báo cáo hiện hành | `interview_sessions (user_id, created_at DESC)` |
| Rate limit 3 phiên/ngày           | Đếm theo `user_id` và `started_at` trong ngày                                                                            | `(user_id, started_at)` một phần                |
| Trạng thái phiên cho Orchestrator | Đọc theo PK; ghi `WHERE id = $1 AND version = $2`                                                                        | PK                                              |
| Tải transcript                    | `WHERE session_id = $1 ORDER BY sequence_no`                                                                             | UNIQUE `(session_id, sequence_no)`              |
| Đếm follow-up theo câu            | `WHERE session_id = $1 AND main_question_no = $2 AND kind = 'FOLLOW_UP'`                                                 | `(session_id, main_question_no)`                |
| Xem báo cáo                       | `WHERE session_id = $1 AND is_current`                                                                                   | UNIQUE một phần `(session_id)`                  |
| Xu hướng điểm (FR-11)             | Join báo cáo hiện hành với phiên theo `user_id`, sắp theo `started_at`                                                   | Các chỉ mục trên                                |
| Chi phí theo phiên/task           | `GROUP BY session_id, task, provider`                                                                                    | `ai_usage_events (session_id)`                  |

## 10. Triển khai bằng Drizzle

- Thư mục: `apps/api/src/db/schema/` — mỗi bảng một file kebab-case: `user-profiles.ts`, `cv-documents.ts`, `job-descriptions.ts`, `interview-sessions.ts`, `interview-turns.ts`, `evaluation-reports.ts`, `ai-usage-events.ts`, cộng `enums.ts`, `index.ts`.
- `enums.ts` dựng `pgEnum` từ hằng trong `@mock-interview/contracts` (một nguồn duy nhất).
- Ràng buộc CHECK và chỉ mục một phần khai báo trong callback của `pgTable`. Mẫu (kiểm tra cú pháp theo tài liệu Drizzle của phiên bản đã cài):

```ts
export const interviewSessions = pgTable(
  "interview_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => userProfiles.userId, { onDelete: "cascade" }),
    status: sessionStatusEnum("status").notNull().default("DRAFT"),
    version: integer("version").notNull().default(1)
    // ... các cột khác theo mục 5.4
  },
  (table) => [
    check("interview_sessions_duration_chk", sql`${table.durationMinutes} IN (15, 30, 45)`),
    uniqueIndex("interview_sessions_one_active_per_user")
      .on(table.userId)
      .where(sql`${table.status} = 'IN_PROGRESS'`),
    index("interview_sessions_user_created_idx").on(table.userId, table.createdAt.desc())
  ]
)
```

- Migration chạy bằng chuỗi kết nối **direct** của Neon; `drizzle.config.ts` đặt `schemaFilter: ['public']`. `schema/neon-auth.ts` chỉ phục vụ khóa ngoại và không được export trong `schema/index.ts` (xem mục 3).
- Mỗi thành viên migrate trên branch riêng; khi gộp, ai merge schema lên branch chính thì chạy migration ở đó.
- Test tích hợp dùng một branch Neon riêng cho CI (hoặc DB tạm), nạp fixture từ `tests/fixtures`.

### Lộ trình tạo bảng theo đề cương

| Tuần                 | Bảng                                                                      |
| -------------------- | ------------------------------------------------------------------------- |
| 3 (CV/JD, tạo phiên) | `user_profiles`, `cv_documents`, `job_descriptions`, `interview_sessions` |
| 4 (phiên văn bản)    | `interview_turns`                                                         |
| 5–6 (STT/TTS/LLM)    | `ai_usage_events`, cột audio của `interview_turns`                        |
| 7 (báo cáo, lịch sử) | `evaluation_reports`                                                      |

## 11. Khác biệt so với chuyên đề và điểm cần xác nhận

| #   | Nội dung                                                                           | Gợi ý                                 |
| --- | ---------------------------------------------------------------------------------- | ------------------------------------- |
| 1   | Thay `users` bằng `neon_auth` + `user_profiles`; sửa Bảng 4.2 ở báo cáo cuối kỳ    | Chốt (ADR-0002)                       |
| 2   | Bảng `ai_usage_events` cho dashboard chi phí                                       | Làm nếu còn thời gian, không chặn MVP |
| 3   | JD chỉ nhận text dán vào (chuyên đề cho phép cả file)                              | Giữ text để kịp 11 tuần               |
| 4   | Giá trị `interview_level` giữa Fresher và Senior (`JUNIOR`, `MIDDLE`)              | Xác nhận với nhóm                     |
| 5   | Chỉ một phiên `IN_PROGRESS` mỗi người                                              | Giữ, đơn giản hóa WebSocket           |
| 6   | API bổ sung: `PUT /users/me/profile`, `DELETE /interviews/{id}`, `GET /users/me`   | Cần thêm vào Bảng 4.3                 |
| 7   | Dọn audio sau N ngày                                                               | Chọn N (mặc định 30)                  |
| 8   | Xóa CV thật (không soft delete) và từ chối khi đang dùng trong phiên chưa kết thúc | Giữ, khớp "204; kiểm tra ràng buộc"   |
