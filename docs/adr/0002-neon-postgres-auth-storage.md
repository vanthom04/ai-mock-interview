# ADR-0002: Dùng Neon cho Postgres, Auth và Object Storage

- Trạng thái: Accepted
- Ngày: 2026-11-18
- Người quyết định: Nguyễn Văn Hiền, Chu Văn Thơm

## Bối cảnh

Chuyên đề đề xuất PostgreSQL tự host, auth tự viết (bảng `users`, refresh token) và object storage S3-compatible riêng. Máy phát triển không đủ khỏe để chạy Docker, và xác thực không phải trọng tâm của đề tài (trọng tâm là AI phỏng vấn bằng giọng nói). Thời gian chỉ có 11 tuần.

## Quyết định

Dùng Neon cho cả ba:

- **Neon Postgres** với Drizzle ORM, app kết nối bằng chuỗi **pooled** (`DATABASE_URL`, host có `-pooler`), `drizzle-kit` dùng chuỗi **direct** riêng (`DATABASE_URL_UNPOOLED`).
- **Neon Auth** (Managed Better Auth). Web đăng nhập bằng SDK, API chỉ xác thực JWT (EdDSA, qua JWKS) bằng `jose`.
- **Neon Object Storage** (S3-compatible): một bucket riêng tư, API tự upload, trả presigned URL ngắn hạn khi cần xem lại.

Mỗi thành viên dùng một **branch Neon riêng** (`dev-hien`, `dev-thom`); auth và file được cô lập theo branch.

## Phương án đã cân nhắc

- **Postgres local bằng Docker:** loại vì máy không đủ khỏe.
- **Tự viết auth (Argon2, JWT, refresh token):** loại vì tốn thời gian và không phải trọng tâm đề tài.
- **Cloudflare R2 cho file:** loại vì thêm một dịch vụ và một bộ credential, trong khi Neon đã có sẵn storage.

## Hệ quả

- **Dịch vụ Beta:** Neon Auth đang Beta, chỉ có trên AWS và chưa hỗ trợ project bật IP Allow hoặc Private Networking. Mọi phụ thuộc nằm sau `verifyAccessToken` để có thể thay bằng auth tự viết.
- **Khóa ngoại:** `user_profiles.user_id` trỏ tới `neon_auth."user"(id)` với `ON DELETE CASCADE`. Bảng ứng dụng nằm ở schema `public`. File `schema/neon-auth.ts` chỉ khai báo tối thiểu để tạo khóa ngoại và **không được export trong `schema/index.ts`**; nếu export, `drizzle-kit generate` vẫn sinh `CREATE TABLE neon_auth.user` dù có `schemaFilter: ['public']`.
- **Thứ tự:** phải bật Neon Auth trên branch trước khi chạy migration. Test/CI dùng `tests/fixtures/neon-auth-stub.sql`.
- **Phải kiểm tra trên branch thật:** tên bảng (`user` hay `users_sync` ở bản cũ); đã xác nhận `id` là `uuid` trên branch dev.
- **Xóa dữ liệu:** xóa tài khoản trong Neon Auth chỉ xóa dòng DB, không xóa file. Luồng xóa chuẩn: xóa tiền tố `users/{userId}/` trong bucket trước, rồi xóa tài khoản.
- **Cold start:** compute Neon ngủ khi không dùng nên truy vấn đầu tiên có thể chậm vài giây.
- **Sửa báo cáo:** Bảng 4.2 bỏ `users`, thêm `user_profiles`; Bảng 4.3 bỏ endpoint auth, thêm `GET /users/me`, `PUT /users/me/profile`, `DELETE /interviews/{id}`.
- **Giới hạn Free:** 5 GB object storage mỗi project, 60.000 MAU auth; dư cho đồ án.

## Tham chiếu

- `docs/database-design.md` (mục 3 và 7)
- ADR-0005 (driver Postgres)
