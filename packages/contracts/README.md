# @mock-interview/contracts

Schema và type dùng chung giữa `apps/api` và `apps/web`. Viết bằng TypeBox: mỗi schema vừa kiểm tra dữ liệu lúc chạy, vừa cho ra type TypeScript, nên API và web không thể lệch nhau về dạng dữ liệu.

## Nội dung

| File                    | Có gì                                                        |
| ----------------------- | ------------------------------------------------------------ |
| `common/envelope.ts`    | `MetaSchema`, `successEnvelope(data)`, `ErrorEnvelopeSchema` |
| `common/error-codes.ts` | `ERROR_CODES`, kiểu `ErrorCode`                              |
| `common/enum-schema.ts` | `enumSchema(values)`: tạo schema enum từ mảng hằng           |
| `enums.ts`              | Trạng thái phiên, vị trí, hình thức, ngôn ngữ, thời lượng    |
| `rest/*.ts`             | Request/response của healthz, hồ sơ, CV, JD, phiên và lượt   |
| `ai/*.ts`               | Output của model: hồ sơ CV, tóm tắt JD, đề xuất câu hỏi      |

Mọi thứ được export từ `src/index.ts`.

## Cách dùng

```ts
import { HealthzResponseSchema, type HealthzResponse } from "@mock-interview/contracts"
```

Package này export trực tiếp file TypeScript (`"exports": { ".": "./src/index.ts" }`), không có bước build. Next.js xử lý được ngay; API dùng `tsdown` nên cấu hình bundle package này vào output (`deps.alwaysBundle` trong `apps/api/tsdown.config.ts`).

## Thêm schema mới

1. Tạo file trong `src/rest/` (hoặc `src/ws/` cho event WebSocket), bọc dữ liệu bằng `successEnvelope(...)`.
2. Export từ `src/index.ts`.
3. API dùng schema đó cho `response`, web dùng để kiểm tra kết quả fetch.

Với enum, khai báo danh sách giá trị bằng `as const` rồi sinh cả type lẫn schema từ đó. Enum của Postgres cũng dựng từ các hằng này.

## Lệnh

```bash
pnpm typecheck
pnpm lint
pnpm test
```

Test nằm trong `tests/` (Vitest), chạy bằng `pnpm test`.
