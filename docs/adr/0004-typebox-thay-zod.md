# ADR-0004: Dùng TypeBox + Ajv, không dùng zod

- Trạng thái: Accepted
- Ngày: 2026-11-18
- Người quyết định: Chu Văn Thơm

## Bối cảnh

Project mẫu dùng zod để validate env và schema. Chuyên đề thiết kế validation bằng TypeBox + Ajv, và Fastify v5 yêu cầu JSON Schema đầy đủ cho `querystring`, `params`, `body`. TypeBox sinh đúng dạng JSON Schema đó và suy ra kiểu TypeScript từ cùng một định nghĩa. `packages/contracts` (dùng chung giữa API và web) đã viết bằng TypeBox.

## Quyết định

Dùng **TypeBox (package `typebox`, bản 1.x)** cho mọi schema: env, request/response, WebSocket event, đầu ra AI. Ajv do Fastify cung cấp. Không cài zod.

## Phương án đã cân nhắc

- **zod:** loại để tránh hai thư viện validate song song, và vì cần thêm lớp chuyển zod sang JSON Schema cho Fastify và OpenAPI.
- **`@sinclair/typebox` (0.34):** loại vì `@fastify/type-provider-typebox` bản mới yêu cầu peer dependency `typebox` ^1.1.14 và `ajv-formats`.

## Hệ quả

- Import từ `typebox` và `typebox/value`, không phải `@sinclair/typebox`.
- Đã kiểm chứng với `typebox` 1.4.6, có hai điểm khác kỳ vọng:
  - `Value.Parse` không áp giá trị mặc định như mong đợi, nên `loadEnv` chạy từng bước `Value.Default` → `Value.Convert` → `Value.Check`.
  - `Type.Enum` suy ra kiểu `string | number`; dùng `Type.Unsafe<T[number]>(Type.Enum([...values]))` để giữ kiểu literal union (xem `contracts/common/enum-schema.ts`, có test).
- Lỗi validation của TypeBox 1.x có dạng Ajv (`instancePath`, `message`).
- Ghim `typescript@6` vì typescript-eslint chưa hỗ trợ TypeScript 7.
- Khi nâng major của `typebox`, đọc tài liệu chính thức và chạy lại `pnpm test`.

## Tham chiếu

- `apps/api/src/config/env.ts`, `packages/contracts/`
- ADR-0003 (cũng gỡ `zod` khỏi dependency)
