# Quy ước code

## Đặt tên

- File và thư mục: `kebab-case`. ESLint kiểm tra bằng `unicorn/filename-case`.
- Biến, hàm: `camelCase`. Type, interface, class, component: `PascalCase`. Hằng số: `UPPER_SNAKE_CASE`.
- Interface không có tiền tố `I`. Enum member viết `UPPER_CASE`.
- Bảng và cột DB: `snake_case`.

## Cách viết code

- Ưu tiên hàm thuần và factory function, không dùng class cho service/repository. Service nhận dependency qua tham số, ví dụ `createCvService({ cvRepository, storage, jobRunner })`. Logic nghiệp vụ thuần (state machine, scoring, next-action policy) đặt riêng và không chạm I/O.
- Mỗi module chia ba tầng `routes → service → repository`. Route chỉ validate và gọi service, chỉ repository được truy cập DB.
- Một file một trách nhiệm. Thêm provider AI mới chỉ là thêm một thư mục trong `ai/adapters/`.
- TypeScript strict, cấm `any`. Dữ liệu từ ngoài (body, env, JSON) phải qua schema TypeBox rồi mới dùng.
- Lỗi có mã ổn định, định nghĩa ở `packages/contracts`. Trong api, ném `AppError` (hoặc lớp con) thay vì tự trả response lỗi.
- Mỗi profile hoặc report do AI sinh lưu `schemaVersion`, `promptVersion`, `modelId`, `createdAt` để truy vết.

## Lint và format

- ESLint 10 (flat config) ở `eslint.config.mjs`, dùng `strictTypeChecked` và `stylisticTypeChecked` của typescript-eslint, thêm `eslint-plugin-unicorn` (chỉ rule đặt tên file) và `@vitest/eslint-plugin` cho thư mục test. Web có config riêng dựa trên `eslint-config-next`.
- Script lint chạy với `--max-warnings 0`, nên cảnh báo cũng làm fail.
- Prettier (`prettier.config.mjs`): không dấu chấm phẩy, nháy kép, rộng 100 ký tự, không trailing comma. Mã trong `apps/web` hiện chưa theo cấu hình này.

## Cấu trúc thư mục

```
apps/
  api/
    src/
      main.ts, app.ts    khởi động server, buildApp()
      config/            đọc và validate biến môi trường
      common/            AppError, response envelope, tiện ích dùng chung
      plugins/           auth (JWT Neon Auth), sensible, swagger
      db/                client postgres.js + Drizzle, schema/, migrations/
      lib/               client S3 cho Neon Object Storage
      ai/                ports/, adapters/ (gemini, fake), prompts/
      jobs/              hàng đợi in-process
      modules/
        auth/            hồ sơ người dùng
        cv/              upload, kiểm tra file, trích văn bản, phân tích nền
        job-description/
        interview/       routes, service, repository, domain/ (giới hạn, orchestrator)
    tests/               unit/, integration/, helpers/
  web/
    src/
      app/               route và layout của Next.js
      features/          UI, model, service theo nghiệp vụ
      shared/            UI dùng chung, i18n, API client
    e2e/                 Playwright
packages/
  contracts/src/         envelope, mã lỗi, enum, schema REST và schema output AI
docs/
```

Dự kiến thêm khi làm voice và báo cáo: `modules/interview/ws/`, `modules/evaluation/`, `modules/reporting/`, port `stt` và `tts` trong `ai/ports/`, `contracts/src/ws/`. Tên chỉ là gợi ý.

## Test

- Vitest ở cả ba package. Test của api nằm trong `apps/api/tests/`, của contracts trong `packages/contracts/tests/`, của web đặt cạnh file nguồn (`*.test.ts`). Phần dưới nói về api: `unit/` cho logic thuần, `integration/` dựng app Fastify thật và gọi bằng `app.inject`.
- Test không cần kết nối Neon: `tests/helpers/setup.ts` đặt biến môi trường giả và mock `@/db/client`. JWT trong test được ký bằng khóa cục bộ (`tests/helpers/jwt.ts`) và truyền vào app qua `authKeyResolver`.
- Test `auth-guard` tự duyệt mọi route trong OpenAPI và kiểm tra route nào không khai báo `security: []` đều trả 401 khi thiếu token. Thêm route mới thì không cần sửa test này.
