# C2 — Bộ CV và JD giả lập

Dùng cho [issue #11](https://github.com/vanthom04/ai-mock-interview/issues/11) và [kế hoạch mục 10.3, 12.2](../../plan.md). Các ứng viên, tổ chức, dự án và số liệu trong CV đều hư cấu. Mỗi hàng là một cặp đầu vào. Tải CV lên, dán nội dung tệp JD và chọn vị trí, cấp độ, ngôn ngữ theo hàng đó.

| Mã | Dự án | Vị trí | Cấp độ | Ngôn ngữ | CV | Mô tả việc làm |
| --- | --- | --- | --- | --- | --- | --- |
| 01 | Lịch phòng Mây | BACKEND | FRESHER | vi | [PDF](cv/01-backend-fresher-vi.pdf) | [JD](jd/01-backend-fresher-vi.txt) |
| 02 | Receipt Lens | FRONTEND | JUNIOR | en | [DOCX](cv/02-frontend-junior-en.docx) | [JD](jd/02-frontend-junior-en.txt) |
| 03 | Sổ kho ngoại tuyến | FULLSTACK | MIDDLE | vi | [DOCX](cv/03-fullstack-middle-vi.docx) | [JD](jd/03-fullstack-middle-vi.txt) |
| 04 | Parcel Replay | BACKEND | SENIOR | en | [PDF](cv/04-backend-senior-en.pdf) | [JD](jd/04-backend-senior-en.txt) |
| 05 | Bảng điểm theo lớp | FRONTEND | MIDDLE | vi | [PDF](cv/05-frontend-middle-vi.pdf) | [JD](jd/05-frontend-middle-vi.txt) |
| 06 | Shift Garden | FULLSTACK | FRESHER | en | [DOCX](cv/06-fullstack-fresher-en.docx) | [JD](jd/06-fullstack-fresher-en.txt) |
| 07 | Đối soát cuối ngày | BACKEND | JUNIOR | vi | [DOCX](cv/07-backend-junior-vi.docx) | [JD](jd/07-backend-junior-vi.txt) |
| 08 | Editor Palette | FRONTEND | SENIOR | en | [PDF](cv/08-frontend-senior-en.pdf) | [JD](jd/08-frontend-senior-en.txt) |
| 09 | Lịch khám liên cơ sở | FULLSTACK | SENIOR | vi | [PDF](cv/09-fullstack-senior-vi.pdf) | [JD](jd/09-fullstack-senior-vi.txt) |
| 10 | Meter Window | BACKEND | MIDDLE | en | [DOCX](cv/10-backend-middle-en.docx) | [JD](jd/10-backend-middle-en.txt) |

Mẫu 01 và 06 chưa có kinh nghiệm làm việc. Mẫu 05 thiếu bằng cấp, mẫu 07 thiếu thời gian học. Mẫu 04, 08 và 09 có hai công việc để kiểm tra việc gán đúng chức danh, công ty và thời gian.

## Kết quả ngày 25/12/2026

Gemini `gemini-3.6-flash`, prompt `v1`, chạy trên Windows với Node.js 26.14.0. [Kết quả từng CV](measurement-2026-12-25.json) được tổng hợp từ ba lần chạy trên cùng bộ mẫu và cùng cách chấm.

| Chỉ số | Kết quả |
| --- | --- |
| CV có phản hồi ngay lần phân tích đầu | 8/10 |
| Nhóm đúng nếu tính mỗi CV hết thời gian chờ là 0/4 | 32/40 (80%) |
| CV có phản hồi sau khi thử lại | 10/10 |
| Nhóm đúng trên 10 phản hồi hoàn chỉnh | 40/40 (100%) |

Lượt đầu dừng tại mẫu 07 sau 60 giây. Chạy tiếp từ 07 đến 10, mẫu 10 cũng hết thời gian chờ. Chạy lại riêng mẫu 10 thành công. Giữ nguyên kết quả của các mẫu đã có phản hồi. Không thay đổi prompt, nhãn hoặc giới hạn thời gian.

Độ chính xác trích xuất sau khi thử lại đạt mục tiêu 90% trên bộ mẫu này. Hai lần hết thời gian chờ ảnh hưởng đến khả năng nhận kết quả ngay lần đầu. Phép đo dùng parser, adapter Gemini và bộ lọc dẫn chứng của API, chưa kiểm tra luồng tải tệp qua HTTP, hàng đợi hay lưu trữ.

## Nhãn chuẩn

Mỗi phần tử trong [labels.json](labels.json) có `id` trùng tên tệp trước phần mở rộng. `profile` theo [CandidateProfile](../../../packages/contracts/src/ai/candidate-profile.ts), `jd` theo [JdSummary](../../../packages/contracts/src/ai/jd-summary.ts). Các đoạn `evidence` trích từ CV. Giá trị không được nêu để `null` hoặc mảng rỗng. Không đưa nhãn vào prompt.

## Kiểm tra dữ liệu tại máy

Từ thư mục gốc chạy lệnh sau. CI cũng chạy các bài này trong `pnpm test`.

```sh
pnpm --filter @mock-interview/api exec vitest run tests/c2
```

Bài kiểm tra đọc tệp thật qua `unpdf` và `mammoth`, kiểm tra chữ ký, kích thước, schema, nội dung và dẫn chứng. Kết quả này chỉ xác nhận chất lượng bộ mẫu.

## Đo độ chính xác của Gemini

Lệnh sau đọc `GEMINI_API_KEY` và `GEMINI_MODEL` từ môi trường hoặc `apps/api/.env`. Chỉ chạy thủ công với CV giả lập. Lệnh gửi văn bản của 10 CV đến Gemini qua adapter của API, có thể tiêu tốn quota. Adapter có thể thử lại một lần cho từng CV. Không cần đăng nhập, kết nối cơ sở dữ liệu hay tải tệp lên Storage.

```sh
pnpm --filter @mock-interview/api exec tsx tests/c2/measure.ts --gemini
```

Lưu các dòng JSON khi đo. Mỗi mẫu có mã, model, phiên bản prompt, số nhóm đúng và danh sách nhóm sai. Dòng tổng kết có thời điểm UTC, `correct`, `total`, `accuracy` và `passed`. Nếu API lỗi giữa chừng, lượt đo chưa hoàn chỉnh và không có dòng tổng kết. Chỉ báo cáo kết quả đủ 10 mẫu. Lệnh trả mã khác 0 khi không đạt hoặc xảy ra lỗi.

### Quy ước chấm cho mục 12.2

Sau khi lọc dẫn chứng bằng `filterCvEvidence` như luồng xử lý CV, mỗi nhóm sau nhận một điểm nếu khớp toàn bộ nhãn của CV.

| Nhóm | Thuộc tính đối chiếu |
| --- | --- |
| Kỹ năng | Danh sách tên kỹ năng |
| Kinh nghiệm | Từng bộ chức danh, tổ chức và thời gian làm việc |
| Dự án | Tên dự án và danh sách công nghệ tương ứng |
| Học vấn | Từng bộ trường, bằng cấp và thời gian học |

Chuẩn hóa Unicode NFC, chữ hoa/thường, khoảng trắng và dấu gạch giữa hai năm. Bỏ qua thứ tự danh sách. Thừa, thiếu, trùng hoặc ghép nhầm thuộc tính làm mất điểm của nhóm đó. Không so khớp nguyên văn phần tóm tắt và nhận xét `gaps` vì có nhiều cách diễn đạt. JD dùng cho phiên phỏng vấn và đối chiếu riêng, không tính vào điểm CV.

Tỷ lệ = số nhóm đúng / 40. Mục tiêu ≥ 90% tương ứng **ít nhất 36/40**. Đây là quy ước chấm theo nhóm cho bộ mẫu này. Kế hoạch chưa quy định trọng số từng trường. Bộ mẫu gồm CV văn bản một trang, chưa đại diện cho bản scan hoặc bố cục phức tạp.
