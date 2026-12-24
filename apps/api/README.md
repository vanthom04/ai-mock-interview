# @mock-interview/api

Backend của AI Mock Interview: Fastify 5, TypeBox, Drizzle ORM trên Neon Postgres. Xác thực bằng JWT do Neon Auth cấp, file lưu ở Neon Object Storage.

## Chạy

Cần file `.env` ở thư mục này. Copy từ `.env.example` rồi điền thông tin Neon (xem [hướng dẫn](../../docs/getting-started.md)). Thiếu biến bắt buộc thì server tự thoát khi khởi động.

```bash
pnpm dev     # tsx watch, http://localhost:3000
pnpm build   # đóng gói bằng tsdown ra dist/main.mjs
pnpm start   # chạy bản đã build
```

Khi `SWAGGER_ENABLED=true`, Swagger UI ở `/docs`.

## Script

| Lệnh                                  | Tác dụng                                       |
| ------------------------------------- | ---------------------------------------------- |
| `pnpm test`                           | Chạy test thường với DB mock                   |
| `pnpm test:db`                        | Kiểm tra migration, ràng buộc và quyền trên PostgreSQL 16 |
| `pnpm test:unit` / `test:integration` | Chạy riêng từng nhóm                           |
| `pnpm test:coverage`                  | Test kèm coverage (ngưỡng 70% lines/functions) |
| `pnpm typecheck`                      | `tsc --noEmit`                                 |
| `pnpm lint` / `lint:fix`              | ESLint                                         |
| `pnpm db:generate`                    | Sinh migration từ schema Drizzle               |
| `pnpm db:migrate`                     | Áp migration lên database                      |
| `pnpm db:push`                        | Đẩy thẳng schema, chỉ dùng cho branch dev      |

Các lệnh `db:*` đọc `DATABASE_URL_UNPOOLED` trong `drizzle.config.ts`.

## Cấu trúc

```
src/
  main.ts         khởi động server, tắt êm khi nhận SIGINT/SIGTERM
  app.ts          buildApp(): đăng ký plugin, error handler, route
  config/env.ts   validate biến môi trường
  common/         AppError, response envelope, làm sạch text, serialize lỗi cho log
  plugins/        auth (kiểm tra JWT), sensible, swagger
  db/             client Postgres + Drizzle, schema/, migrations/
  lib/storage.ts  S3 client cho Neon Object Storage
  ai/             LlmPort, adapter gemini và fake, prompts/
  jobs/           hàng đợi in-process
  modules/        auth, cv, job-description, interview (interview/domain/ là hàm thuần)
tests/            unit, integration, helpers
```

## Route hiện có

Hồ sơ người dùng, CV, JD, tạo phiên và phiên phỏng vấn text. Danh sách đầy đủ, dạng response và endpoint dự kiến: [docs/api.md](../../docs/api.md).

## Test PostgreSQL 16

Từ thư mục gốc, chạy `pnpm install --frozen-lockfile` sau khi cập nhật phụ thuộc. Sau đó chạy trực tiếp:

```sh
pnpm --filter @mock-interview/api test:db
```

Bộ test ưu tiên `TEST_DATABASE_URL` từ terminal hoặc CI, sau đó mới đọc `apps/api/.env`. Nếu biến bị thiếu hoặc để trống, bộ test tự khởi động PostgreSQL 16 trong thư mục tạm, chạy migration và dừng máy chủ sau khi test. Không cần Docker hay tệp `.env`.

Để dùng Neon, đặt `TEST_DATABASE_URL` trong `apps/api/.env` bằng URL của **branch test riêng** với quyền `CREATEDB`. Có thể dùng URL trực tiếp hoặc URL có `-pooler`. Bộ test chuyển sang kết nối trực tiếp, xác minh chứng chỉ TLS và giữ `channel_binding`. Tên branch không thể xác định từ URL, nên kiểm tra đúng branch trong Neon trước khi sao chép.

Với Neon hoặc PostgreSQL cục bộ, mỗi lần chạy tạo database riêng từ `template0` trên cùng máy chủ, dựng bảng `neon_auth."user"` tối thiểu, chạy các migration Drizzle rồi xóa database tạm. Database gốc trong URL không bị thay đổi. Không cần chạy migration thủ công.

CI vẫn dùng PostgreSQL 16 cục bộ. Để chạy tương tự với Docker và PowerShell:

```powershell
docker run --rm -d --name interviewlab-test -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:16
docker exec interviewlab-test pg_isready -U postgres
$env:TEST_DATABASE_URL = "postgresql://postgres:test@127.0.0.1:55432/postgres"
pnpm --filter @mock-interview/api test:db
Remove-Item Env:TEST_DATABASE_URL
docker stop interviewlab-test
```

Đợi `pg_isready` báo sẵn sàng trước khi chạy test.

## Ghi chú

- Route mới đăng ký trong plugin có prefix `/api/v1`. Route cần đăng nhập đặt trong nhóm có hook `authenticate`, route công khai phải khai báo `security: []` trong schema.
- Có `GEMINI_API_KEY` thì dùng Gemini, không có thì dùng adapter giả. Production thiếu khóa sẽ không khởi động.
- `pnpm test` dùng DB mock. Chỉ `test:db` kết nối Neon khi đặt URL Neon. Các test dùng JWT ký cục bộ và không gọi Gemini.
- `@mock-interview/contracts` export thẳng file `.ts`, vì vậy `tsdown` được cấu hình bundle package này vào output.
