# AI Mock Interview

Web app luyện phỏng vấn IT bằng giọng nói. Bạn tải CV (bắt buộc) và JD (tùy chọn), chọn vị trí, hình thức, ngôn ngữ và thời lượng, rồi trả lời các câu hỏi do AI đặt dựa trên chính CV và JD đó. Khi kết thúc, app trả về báo cáo đánh giá theo rubric, có dẫn chứng từ transcript.

Đây là đồ án tốt nghiệp tại UIT (GVHD: ThS. Nguyễn Thành Luân), thực hiện từ 05/11/2026 đến 17/01/2027.

> Trạng thái (04/12/2026): API đã có hồ sơ, CV, JD và phiên phỏng vấn dạng text. Voice, báo cáo và lịch sử chưa làm. Web chạy bằng dữ liệu mock, chưa nối API. Xem [roadmap](docs/roadmap.md).

## Tính năng mục tiêu

- Tải CV PDF/DOCX và trích xuất profile ứng viên
- Phỏng vấn Technical, Behavioral hoặc Mixed cho vị trí Backend, Frontend, Fullstack, bằng tiếng Việt hoặc tiếng Anh
- Hỏi đáp bằng giọng nói, câu hỏi tiếp theo phụ thuộc câu trả lời trước
- Báo cáo theo 5 tiêu chí: kiến thức chuyên môn, giải quyết vấn đề, liên hệ CV/JD, cấu trúc trả lời, giao tiếp
- Lịch sử các phiên đã làm

## Công nghệ

| Phần       | Dùng gì                                                                        |
| ---------- | ------------------------------------------------------------------------------ |
| Backend    | Node.js, Fastify 5, TypeBox, Drizzle ORM, `jose` (kiểm tra JWT)                |
| Frontend   | Next.js App Router, React 19, Tailwind CSS 4                                   |
| Hạ tầng    | Neon: PostgreSQL, Auth (Better Auth) và Object Storage (S3-compatible)         |
| Dùng chung | `packages/contracts`: schema TypeBox cho request/response, mã lỗi, enum        |
| Công cụ    | TypeScript 6, pnpm workspaces, ESLint 10, Prettier, Vitest, Playwright, tsdown |

LLM đang dùng Gemini (gọi qua REST). STT và TTS chưa chốt ([ADR-0001](docs/adr/0001-chon-provider-ai.md)).

## Chạy thử

Cần Node.js ≥ 22.22.2, pnpm và một project Neon (không cần Docker).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env   # điền thông tin Neon, khóa Gemini nếu có
pnpm --filter api db:migrate             # tạo bảng trên branch Neon của bạn
pnpm dev
```

- Web: http://localhost:5173
- API: http://localhost:3000, Swagger UI ở `/docs`

Không có `GEMINI_API_KEY` thì API trả dữ liệu mẫu. Khóa gói miễn phí chỉ nên dùng với CV/JD hư cấu.

Cách tạo project Neon, ý nghĩa từng biến môi trường và các lệnh khác nằm trong [docs/getting-started.md](docs/getting-started.md).

## Cấu trúc repo

```
apps/
  api/            Fastify backend
  web/            Next.js frontend
packages/
  contracts/      schema và type dùng chung giữa api và web
docs/             tài liệu thiết kế, ADR
```

## Tài liệu

| File                                          | Nội dung                                                   |
| --------------------------------------------- | ---------------------------------------------------------- |
| [getting-started.md](docs/getting-started.md) | Cài đặt, thiết lập Neon, biến môi trường, lệnh thường dùng |
| [architecture.md](docs/architecture.md)       | Kiến trúc, xác thực, voice loop, máy trạng thái, rubric    |
| [api.md](docs/api.md)                         | Envelope, endpoint, WebSocket                              |
| [database-design.md](docs/database-design.md) | Thiết kế bảng, Neon Auth, Object Storage                   |
| [conventions.md](docs/conventions.md)         | Quy ước code, lint, cấu trúc thư mục, cách viết test       |
| [roadmap.md](docs/roadmap.md)                 | Phạm vi MVP, kế hoạch 11 tuần, nghiệm thu                  |
| [adr/](docs/adr/README.md)                    | Các quyết định kỹ thuật và lý do                           |

Mỗi package có README riêng: [api](apps/api/README.md), [web](apps/web/README.md), [contracts](packages/contracts/README.md).

## Nhóm thực hiện

| Họ tên          | MSSV     | Phụ trách                           |
| --------------- | -------- | ----------------------------------- |
| Nguyễn Văn Hiền | 25410208 | Frontend                            |
| Chu Văn Thơm    | 25410314 | Backend, cơ sở dữ liệu, tích hợp AI |
