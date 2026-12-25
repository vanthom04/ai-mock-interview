# C1 · Đo giọng nói Việt và Anh

[Issue #4](https://github.com/vanthom04/ai-mock-interview/issues/4) · [Kế hoạch §8.2](plan.md#82-spike-xong-trước-2012) · [ADR-0001](adr/0001-chon-provider-ai.md)

## Quy trình

1. Dùng hai máy khác nhau, gồm máy demo. Mỗi thành viên thực hiện một lượt đầy đủ trên một máy bằng Chrome hoặc Edge desktop. Ghi hệ điều hành, phiên bản trình duyệt, thiết bị âm thanh, mạng và người chấm.
2. Từ thư mục gốc chạy `pnpm --filter @mock-interview/web dev`, mở [trang C1](http://127.0.0.1:5173/voice-spike). Trang chỉ hoạt động ở chế độ phát triển. Đợi danh sách giọng tải xong. Nếu thiếu giọng, kiểm tra lại cài đặt hệ điều hành và trình duyệt, ghi rõ kết quả.
3. Chọn lần lượt vi-VN và en-US. Với mỗi câu, bấm **Đọc**, cấp quyền micro, chờ “Đang nghe”, đọc nguyên văn rồi **Dừng thu**. Dùng lần đọc đầu tiên, chỉ đo lại khi có lỗi kỹ thuật và ghi lý do. Đọc lại thành công sẽ thay kết quả cũ. Không đọc dữ liệu cá nhân vì trình duyệt có thể dùng dịch vụ từ xa.
4. Bấm **Nghe** từng câu và chấm độc lập từ 1 (rất khó nghe) đến 5 (rất dễ nghe). Ghi lại lỗi phát âm, mất tiếng và giọng bị thiếu. Để trống câu chưa nghe được.
5. Đo độ trễ cần [API đang chạy](../apps/api/README.md), đăng nhập trên cùng origin và một phiên thử của tài khoản đó. Dùng [API tạo và bắt đầu phiên](api.md) với CV giả lập, lấy UUID phiên đang chạy. Tải câu hỏi, nhập câu trả lời mẫu và bấm **Gửi và nghe câu kế tiếp**. Thao tác này lưu câu trả lời và có thể tiêu tốn quota Gemini. Dùng phiên riêng cho mỗi ngôn ngữ. Nếu gặp lỗi, tải lại trạng thái trước khi thử tiếp.
6. Sao chép toàn bộ JSON cuối trang trước khi tải lại hoặc rời trang. Giữ riêng kết quả theo máy, ghi tổng hợp vào bảng dưới. Công cụ không lưu file âm thanh. JSON có transcript mẫu, không chứa UUID phiên hay nội dung API.

## Cách tính và quyết định

- WER = tổng số lần thêm, xóa, thay từ tối thiểu chia tổng số từ mẫu. JSON ghi tỷ lệ từ 0 trở lên, nhân 100 để ra %. Chuẩn hóa Unicode NFC, chữ thường, bỏ dấu câu và tách theo khoảng trắng, giữ dấu tiếng Việt. Cụm thuật ngữ thiếu hoặc sai được liệt kê ở `missing`. Kiểm tra lại với transcript. Chỉ kết luận khi đủ 10 câu mỗi ngôn ngữ mỗi máy. Nếu WER vượt 20%, nhóm xem lại cách sửa text hoặc dịch vụ STT.
- Mỗi ngôn ngữ lấy trung bình 10 điểm (5 câu × 2 người). Giữ TTS trình duyệt nếu cả hai máy có giọng vi-VN và cả hai trung bình ≥ 4/5. Khi đó đóng #14 với lý do `not planned`. Nếu xác nhận thiếu vi-VN hoặc điểm dưới ngưỡng, triển khai B7. Thiếu dữ liệu thì giữ trạng thái chờ.
- Độ trễ tính bằng ms từ thao tác gửi đến sự kiện `start` của [Web Speech API](https://webaudio.github.io/web-speech-api/), xấp xỉ lúc nghe thấy âm thanh. Chỉ ghi lượt phát hoàn tất có câu mới. Ghi riêng lần phát lỗi, bị chặn hoặc không nghe thấy. JSON có mẫu thô và p50/p95 theo thứ hạng làm tròn lên cho từng ngôn ngữ. Mục tiêu §12.2 là ≤ 5 giây, cần ít nhất 20 lượt để báo cáo nghiệm thu.

## Kết quả thực tế

| Máy / người / môi trường | Ngôn ngữ | WER | Thuật ngữ sai | Giọng | Điểm /5 | Số lượt và p50/p95 (ms) |
| --- | --- | --- | --- | --- | --- | --- |
| Demo | vi-VN | — | — | — | — | — |
| Demo | en-US | — | — | — | — | — |
| Máy 2 | vi-VN | — | — | — | — | — |
| Máy 2 | en-US | — | — | — | — | — |

Chưa có số đo trên hai máy. Chưa chốt STT hoặc B7.
