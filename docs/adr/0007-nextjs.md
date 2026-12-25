# ADR-0007: Dùng Next.js cho ứng dụng web

- Trạng thái: **Accepted**
- Ngày: 2026-12-25
- Người quyết định: Nhóm InterviewLab theo kế hoạch v2.2, Q4

## Bối cảnh

Báo cáo chuyên đề mô tả Vite. Ứng dụng trong `apps/web` đã dùng Next.js App Router, route xác thực Neon và chuyển tiếp API đến Fastify.

## Quyết định

Giữ Next.js. Đặt các thao tác cần micro và Web Speech API trong Client Components, truy cập API trình duyệt sau khi trang được tải hoặc qua tương tác. Dùng `apiFetch` cho API nghiệp vụ cùng origin. Fastify tiếp tục quản lý dữ liệu và AI.

## Phương án đã cân nhắc

Chuyển về Vite cần thay routing, xử lý xác thực và cấu hình proxy. Việc này không giúp hoàn thành luồng phỏng vấn trong thời gian còn lại.

## Hệ quả

Cập nhật báo cáo cuối kỳ và hướng dẫn triển khai cho Next.js. Cấu hình `API_PROXY_ORIGIN` trỏ đến backend. Giữ tác vụ dài ngoài thời gian chờ của proxy theo mục 5 của kế hoạch.

## Tham chiếu

[Server và Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) · [Cấu hình web](../../apps/web/next.config.ts)
