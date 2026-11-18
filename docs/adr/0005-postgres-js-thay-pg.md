# ADR-0005: Dùng `postgres` (postgres.js) thay `pg`

- Trạng thái: Accepted
- Ngày: 2026-11-18
- Người quyết định: Chu Văn Thơm

## Bối cảnh

Drizzle ORM hỗ trợ cả `pg` (node-postgres) và `postgres` (postgres.js). Backend là một server Node chạy liên tục kết nối tới Neon, nơi compute tự ngủ khi không dùng và cắt các kết nối rảnh.

## Quyết định

Dùng `postgres` với `drizzle-orm/postgres-js`, chuỗi kết nối pooled của Neon (`DATABASE_URL`), pool phía client tối đa 5 kết nối khi dev và 20 ở production.

## Phương án đã cân nhắc

- **`pg`:** phổ biến nhất, nhiều tài liệu. Loại vì cần `@types/pg` riêng, có 6 dependency, và `Pool` phát sự kiện `error` cho client rảnh; quên gắn handler `pool.on('error')` thì tiến trình có thể bị sập khi Neon cắt kết nối.
- **`@neondatabase/serverless`:** dành cho môi trường serverless/edge; server Node chạy liên tục không cần.

## Hệ quả

- `postgres` không có dependency nào và đi kèm kiểu TypeScript (đã kiểm tra bản 4.1.1).
- `drizzle-kit migrate` hỗ trợ cả hai driver (đã kiểm tra trong mã của drizzle-kit).
- Chuỗi pooled của Neon đi qua PgBouncer (chế độ transaction), nên nếu gặp lỗi prepared statement thì đặt `postgres(url, { prepare: false })`.
- Không tăng số kết nối tối đa vì gói Free của Neon có giới hạn kết nối.
- Đổi sang `pg` về sau rẻ: chỉ sửa `db/client.ts` và cài lại package, schema và truy vấn không đổi.

## Tham chiếu

- `apps/api/src/db/client.ts`
- ADR-0002
