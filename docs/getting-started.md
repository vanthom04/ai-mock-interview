# Hướng dẫn cài đặt

## Yêu cầu

- Node.js ≥ 22.22.2 (CI dùng Node 24)
- pnpm 12 (`packageManager` đã khóa phiên bản, có thể bật bằng `corepack enable`)
- Một project Neon

Không cần Docker. Database, auth và storage đều chạy trên Neon.

## Thiết lập Neon

Làm một lần cho mỗi người:

1. Tạo project Neon, chọn region AWS gần Việt Nam (Singapore nếu có). Mỗi thành viên dùng một branch riêng, ví dụ `dev-hien`, `dev-thom`.
2. Lấy chuỗi kết nối cho `DATABASE_URL` và `DATABASE_URL_UNPOOLED` (xem phần biến môi trường bên dưới).
3. Bật Auth trên branch, copy Auth URL vào `NEON_AUTH_URL`, bật đăng nhập email/mật khẩu và thêm `http://localhost:5173` vào trusted domains.
4. Tạo bucket riêng tư và credential cho Object Storage theo quickstart của Neon, rồi điền các biến `AWS_*` và `STORAGE_BUCKET`.

Neon Auth phải được bật trên branch trước khi chạy migration, vì khóa ngoại của `user_profiles` trỏ tới `neon_auth."user"`.

## Chạy project

```bash
pnpm install
cp apps/api/.env.example apps/api/.env   # điền giá trị thật, xem bảng bên dưới
pnpm dev                                 # api (3000) và web (5173) chạy song song
```

Web chạy ở http://localhost:5173 và chuyển tiếp `/api/*` sang API. Kiểm tra API ở http://localhost:3000/api/v1/healthz. Swagger UI nằm ở http://localhost:3000/docs khi `SWAGGER_ENABLED=true`.

Tạo bảng trên branch Neon của bạn (lần đầu và sau khi pull có migration mới):

```bash
pnpm --filter api db:migrate    # áp dụng lên branch hiện tại
pnpm --filter api db:generate   # chỉ khi bạn vừa sửa schema Drizzle
```

## Biến môi trường

API và Drizzle Kit đọc file `apps/api/.env` (dotenv đọc từ thư mục đang chạy, pnpm chạy script trong thư mục của package). Danh sách đầy đủ có trong `apps/api/.env.example`. API dùng TypeBox ở `src/config/env.ts` để kiểm tra cấu hình và dừng khi thiếu biến bắt buộc.

| Biến                                  | Bắt buộc         | Mô tả                                                                                    |
| ------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------- |
| `NODE_ENV`                            | Có               | `development`, `test` hoặc `production`                                                  |
| `DATABASE_URL`                        | Có               | Chuỗi kết nối Postgres dùng khi chạy API                                                 |
| `DATABASE_URL_UNPOOLED`               | Với migrate/push | Chuỗi kết nối direct, chỉ `drizzle-kit` dùng                                             |
| `NEON_AUTH_URL`                       | Có               | Auth URL của branch, API dùng để lấy JWKS và kiểm tra token                              |
| `AWS_REGION`                          | Có               | Lấy từ credential Object Storage của branch                                              |
| `AWS_ENDPOINT_URL_S3`                 | Có               | Endpoint S3 của branch                                                                   |
| `AWS_ACCESS_KEY_ID`                   | Có               |                                                                                          |
| `AWS_SECRET_ACCESS_KEY`               | Có               |                                                                                          |
| `STORAGE_BUCKET`                      | Có               | Tên bucket                                                                               |
| `STORAGE_URL_EXPIRES_SECONDS`         | Không            | Thời hạn presigned URL, mặc định 3600                                                    |
| `CORS_ORIGIN`                         | Không            | Origin được phép, cách nhau bằng dấu phẩy, mặc định `localhost:5173`                     |
| `PORT`, `HOST`                        | Không            | Mặc định `3000` và `0.0.0.0`                                                             |
| `TRUSTED_PROXY_CIDRS`                 | Không            | IP hoặc CIDR của reverse proxy được tin cậy, cách nhau bằng dấu phẩy. Mặc định để trống. |
| `LOG_LEVEL`                           | Không            | Mặc định `info`                                                                          |
| `GEMINI_API_KEY`                      | Ở production     | Khóa Google AI Studio. Để trống ở dev thì API dùng dữ liệu mẫu                           |
| `GEMINI_MODEL`                        | Không            | Mặc định `gemini-3.6-flash`                                                              |
| `SWAGGER_ENABLED`                     | Không            | Mặc định `true`                                                                          |
| `RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW` | Không            | Mặc định 100 request mỗi phút                                                            |

Web dự kiến dùng `NEXT_PUBLIC_NEON_AUTH_URL` (cùng giá trị với `NEON_AUTH_URL`) đặt trong `apps/web/.env.local`. Biến này chưa được code nào đọc nên chưa cần tạo.

LLM đang dùng Gemini. STT và TTS sẽ thêm sau khi chốt ở [ADR-0001](adr/0001-chon-provider-ai.md). Với gói miễn phí, Google được dùng dữ liệu gửi lên để cải thiện sản phẩm và có thể có người đọc, nên chỉ gửi dữ liệu hư cấu.

## Lệnh thường dùng

Chạy ở thư mục gốc:

| Lệnh             | Tác dụng                                          |
| ---------------- | ------------------------------------------------- |
| `pnpm dev`       | Chạy api và web                                   |
| `pnpm build`     | Build api (tsdown) và web (Next.js)               |
| `pnpm lint`      | ESLint cho mọi package, cảnh báo cũng tính là lỗi |
| `pnpm typecheck` | Kiểm tra kiểu cho mọi package                     |
| `pnpm test`      | Chạy Vitest của api, web và contracts             |
| `pnpm format`    | Prettier toàn repo                                |

Riêng api: `pnpm --filter api test:unit`, `test:integration`, `test:coverage`, `db:push`, `start` (chạy bản đã build). Xem thêm trong [apps/api/README.md](../apps/api/README.md).
