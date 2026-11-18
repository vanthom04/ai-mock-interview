# @mock-interview/web

Giao diện của AI Mock Interview: React 19, Vite, Tailwind CSS 4, TanStack Query, React Router. Có bật React Compiler.

## Chạy

Chạy từ thư mục gốc cùng với API bằng `pnpm dev`, hoặc riêng web:

```bash
pnpm dev       # http://localhost:5173
pnpm build     # tsc -b rồi vite build
pnpm preview
pnpm lint
pnpm test       # Vitest, hiện test api-client
pnpm typecheck
```

Vite proxy mọi request `/api` sang `http://localhost:3000`, nên khi dev không cần cấu hình CORS hay URL API. Cần API đang chạy thì trang chủ mới hiện được trạng thái kết nối.

## Cấu trúc

```
src/
  main.tsx          điểm vào, render <Providers />
  routes/
    router.tsx      khai báo route
  components/
    providers.tsx   QueryClientProvider và RouterProvider
    ui/             component shadcn (button.tsx)
  features/         code theo tính năng (chưa có)
  pages/            mỗi trang một file (hiện có home-page.tsx)
  lib/
    api-client.ts   gọi API, kiểm tra response bằng schema trong contracts
    utils.ts        cn() gộp class Tailwind
  globals.css       Tailwind
```

Alias `@/` trỏ tới `src/`.

## Gọi API

Dùng hàm trong `lib/api-client.ts` kết hợp `useQuery` hoặc `useMutation`. Response được kiểm tra bằng schema từ `@mock-interview/contracts`, nên khi API đổi dạng response thì lỗi lộ ra ở đây thay vì ở chỗ render. Trang chủ gọi `fetchHealthz` làm ví dụ.

## Biến môi trường

Dự kiến dùng `VITE_NEON_AUTH_URL` (cùng giá trị với `NEON_AUTH_URL` của API) khi thêm đăng nhập. Hiện chưa có code nào đọc biến này.

## Lint

Config mở rộng từ `eslint.config.mjs` ở thư mục gốc, thêm rule cho React hooks, React Refresh và TanStack Query. Chưa dùng `eslint-plugin-react` và `jsx-a11y` vì chưa hỗ trợ ESLint 10.
