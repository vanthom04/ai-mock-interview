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

- ESLint 10 (flat config) ở `eslint.config.mjs`, dùng `strictTypeChecked` và `stylisticTypeChecked` của typescript-eslint, thêm `eslint-plugin-unicorn` (chỉ rule đặt tên file) và `@vitest/eslint-plugin` cho thư mục test. Web mở rộng từ config gốc, thêm rule của React hooks, React Refresh và TanStack Query.
- Script lint chạy với `--max-warnings 0`, nên cảnh báo cũng làm fail.
- Prettier (`prettier.config.mjs`): không dấu chấm phẩy, nháy kép, rộng 100 ký tự, không trailing comma.
- Chưa dùng `eslint-plugin-react` và `eslint-plugin-jsx-a11y` vì hai plugin này chưa hỗ trợ ESLint 10.

## Cấu trúc thư mục

Hiện tại:

```
apps/
  api/
    src/
      main.ts            khởi động server, graceful shutdown
      app.ts             buildApp(): đăng ký plugin và route
      config/env.ts      đọc và validate biến môi trường
      common/            AppError, helper tạo response envelope
      plugins/           auth (JWT Neon Auth), sensible, swagger
      db/                client postgres.js + Drizzle, schema/ (đang trống)
      lib/storage.ts     client S3 cho Neon Object Storage
      modules/           chưa có module nào
    tests/               unit/, integration/, helpers/
  web/
    src/
      main.tsx
      routes/router.tsx  khai báo route
      components/        providers.tsx, ui/ (component shadcn)
      features/          chưa có feature nào
      pages/             home-page.tsx
      lib/               api-client.ts (gọi API, kiểm tra response bằng contracts), utils.ts (cn)
packages/
  contracts/src/         envelope, mã lỗi, enum, schema REST dùng chung
docs/
```

Dự kiến thêm khi làm các module:

```
apps/api/src/
  modules/
    auth/              verify token, route người dùng
    cv/                routes, service, repository, kiểm tra file, trích văn bản PDF/DOCX
    job-description/
    interview/         routes, service, repository
      domain/          state machine, giới hạn, next-action policy (hàm thuần)
      planner/         sinh interview plan
      orchestrator/    điều phối voice loop, gọi ports
      ws/              gateway WebSocket, kiểm tra wsToken, buffer audio
    evaluation/        rubric, tính điểm, service
    reporting/         truy xuất báo cáo, xóa dữ liệu người dùng
  ai/
    ports/             llm, stt, tts
    adapters/          một thư mục mỗi provider, kèm fake/ cho test
    prompts/v1/        prompt có version, kèm schema input/output
    schemas/           CandidateProfile, NextQuestion, QuickEvaluation, FinalReport
    validate-ai-output.ts
    usage-tracker.ts
  jobs/                hàng đợi in-process, job parse CV và sinh báo cáo
apps/web/src/
  pages/               login, thư viện CV, tạo phiên, kiểm tra mic, phòng phỏng vấn, báo cáo, lịch sử
  features/            auth, cv, interview-room, report
  lib/                 ws-client.ts, audio/ (recorder, player, vad, permission)
  components/
packages/contracts/src/
  rest/                schema request/response từng endpoint
  ws/                  event WebSocket
```

Tên file và thư mục ở phần dự kiến chỉ là gợi ý, có thể đổi khi bắt đầu làm.

## Test

- Vitest ở cả ba package. Test của api nằm trong `apps/api/tests/`, của contracts trong `packages/contracts/tests/`, của web đặt cạnh file nguồn (`*.test.ts`). Phần dưới nói về api: `unit/` cho logic thuần, `integration/` dựng app Fastify thật và gọi bằng `app.inject`.
- Test không cần kết nối Neon: `tests/helpers/setup.ts` đặt biến môi trường giả và mock `@/db/client`. JWT trong test được ký bằng khóa cục bộ (`tests/helpers/jwt.ts`) và truyền vào app qua `authKeyResolver`.
- Test `auth-guard` tự duyệt mọi route trong OpenAPI và kiểm tra route nào không khai báo `security: []` đều trả 401 khi thiếu token. Thêm route mới thì không cần sửa test này.
