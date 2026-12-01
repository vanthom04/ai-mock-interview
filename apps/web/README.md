# @mock-interview/web

InterviewLab frontend built with Next.js App Router, React 19, TypeScript and
Tailwind CSS 4. It lives in the pnpm workspace alongside `apps/api` and
`packages/contracts`. Requires Node.js >=22.22.2 and pnpm 12.21.0.

## Chạy

Từ thư mục gốc:

```sh
pnpm install
pnpm --filter @mock-interview/web dev
```

Web chạy ở `http://127.0.0.1:5173`. Để chạy đồng thời FE và API, cấu hình
`apps/api/.env` theo `apps/api/.env.example`, sau đó chạy `pnpm dev`.

Next.js chuyển tiếp `/api/*` sang API. Mặc định đích là
`http://127.0.0.1:3000`; có thể đổi bằng `API_PROXY_ORIGIN`.

## Cấu trúc

```text
src/
  app/                 Next.js routes và layouts
  features/            UI, model, state và service theo nghiệp vụ
  shared/              design tokens, UI dùng chung, i18n và API client
  assets/              font cục bộ
e2e/                   Playwright critical flows
```

`src/shared/api/api-client.ts` gọi API và kiểm tra response bằng schema ở
`@mock-interview/contracts`. Form, transcript và phiên luyện vẫn dùng dữ liệu
mock khi API nghiệp vụ tương ứng chưa được triển khai.

## Kiểm tra

```sh
pnpm --filter @mock-interview/web typecheck
pnpm --filter @mock-interview/web lint
pnpm --filter @mock-interview/web test
pnpm --filter @mock-interview/web test:e2e
pnpm --filter @mock-interview/web build
```

Các lệnh workspace `pnpm build`, `pnpm lint`, `pnpm typecheck` và `pnpm test`
chạy trên tất cả package có khai báo script tương ứng.

## Mock và giới hạn hiện tại

- Đăng nhập hiện là tài khoản demo phía trình duyệt; chưa nối Neon Auth.
- CV, câu hỏi phỏng vấn, transcript và báo cáo dùng mock; CV không gửi tới API.
- Nhận dạng giọng nói dùng Web Speech API do trình duyệt cung cấp. Ứng dụng
  không lưu bản ghi âm trên máy chủ; việc xử lý âm thanh có thể tùy thuộc dịch
  vụ nhận dạng của trình duyệt.
- API hiện mới có health check và thông tin user; các endpoint nghiệp vụ xem
  trong `docs/api.md` vẫn đang được lên kế hoạch.
