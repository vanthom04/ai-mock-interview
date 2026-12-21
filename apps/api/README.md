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
| `pnpm test`                           | Chạy toàn bộ test                              |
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

## Ghi chú

- Route mới đăng ký trong plugin có prefix `/api/v1`. Route cần đăng nhập đặt trong nhóm có hook `authenticate`, route công khai phải khai báo `security: []` trong schema.
- Có `GEMINI_API_KEY` thì dùng Gemini, không có thì dùng adapter giả. Production thiếu khóa sẽ không khởi động.
- Test không gọi Neon hay Gemini. DB được mock, JWT ký bằng khóa cục bộ nên chạy được khi chưa có `.env`.
- `@mock-interview/contracts` export thẳng file `.ts`, vì vậy `tsdown` được cấu hình bundle package này vào output.
