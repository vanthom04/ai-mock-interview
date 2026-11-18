# ADR-0003: Không dùng Redis, hàng đợi chạy in-process

- Trạng thái: Accepted
- Ngày: 2026-11-18
- Người quyết định: Chu Văn Thơm

## Bối cảnh

Project mẫu từng dùng `ioredis` cho cache, rate limit và hàng đợi. Với đồ án này, chuyên đề cần: tác vụ nền (parse CV, sinh báo cáo), rate limit (3 phiên/ngày/user) và trạng thái phiên. Chỉ chạy một instance backend, và máy dev không chạy được Docker nên Redis đồng nghĩa với thêm một dịch vụ cloud.

## Quyết định

Không dùng Redis và không cài `ioredis`.

- **Tác vụ nền:** hàng đợi in-process (`jobs/job-runner.ts`), trạng thái bền nằm trong Postgres (`parse_status`, `session_status = COMPLETING`).
- **Trạng thái phiên:** Postgres (`interview_sessions.status` + `version`).
- **Rate limit 3 phiên/ngày:** truy vấn `COUNT` theo `started_at` trong DB.
- **Rate limit request:** `@fastify/rate-limit` với store in-memory.

## Phương án đã cân nhắc

- **Redis + BullMQ:** loại vì thêm hạ tầng, thêm biến môi trường và chỗ lỗi, trong khi một instance không cần.
- **Hàng đợi trong Postgres (pg-boss hoặc tương tự):** loại để giữ đơn giản; hàng đợi in-process cộng job phục hồi là đủ cho khối lượng đồ án.

## Hệ quả

- Khởi động lại server sẽ mất việc đang chờ trong bộ nhớ. Bù lại bằng **job phục hồi** quét định kỳ: CV `PROCESSING` quá hạn thì đặt `FAILED`; phiên `COMPLETING` chưa có báo cáo thì chạy lại.
- Bộ đếm rate limit in-memory bị reset khi restart. Chấp nhận được cho đồ án.
- Chỉ chạy một instance. Khi cần mở rộng nhiều instance, thêm Redis hoặc hàng đợi dựa trên DB; ghi trong báo cáo là hướng mở rộng.
- Gỡ phần đã merge dở từ project mẫu: `pnpm --filter api remove ioredis zod @vitest/ui`.

## Tham chiếu

- `docs/roadmap.md`, mục "Cắt giảm để kịp 11 tuần"
- `docs/database-design.md`, mục 8 (job phục hồi)
