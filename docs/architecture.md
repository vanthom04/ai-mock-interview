# Kiến trúc

Tài liệu này mô tả cách hệ thống được chia lớp và các quy tắc nghiệp vụ cốt lõi của buổi phỏng vấn. Lý do chọn công nghệ nằm ở [ADR](adr/README.md), thiết kế bảng nằm ở [database-design.md](database-design.md).

## Tổng quan

Backend là một modular monolith: một tiến trình duy nhất, chia module theo nghiệp vụ (auth, CV, JD, interview, evaluation, reporting). Phần điều phối phiên không biết provider AI cụ thể nào. Nó chỉ gọi LLM, STT, TTS qua các port (interface), nên đổi provider hoặc dùng adapter giả khi test đều không đụng vào nghiệp vụ.

```
┌────────────────────┐  REST (CRUD)   ┌─────────────────────────────────────────┐
│  Web client        │ ─────────────► │  Fastify API (Node.js + TypeScript)     │
│  Next.js + React   │                │  ┌─────────────────────────────────┐    │
│  - UI theo state   │  WSS (voice)   │  │ auth │ cv │ jd │ interview │... │    │
│  - Mic / Audio     │ ◄────────────► │  └──────────────┬──────────────────┘    │
└────────────────────┘                │   Interview Orchestrator (state machine)│
                                      │        │ ports: LLM / STT / TTS         │
                                      └────────┼──────────────┬─────────────────┘
                                               │              │
                              ┌────────────────▼───┐   ┌──────▼──────────────┐
                              │ Neon PostgreSQL    │   │ Provider AI ngoài   │
                              │ (nghiệp vụ, JSONB) │   │ LLM · STT · TTS     │
                              ├────────────────────┤   └─────────────────────┘
                              │ Neon Obj. Storage  │   Background job: parse CV,
                              │ (CV, audio opt-in) │   sinh báo cáo (in-process)
                              └────────────────────┘
```

Đây là thiết kế đích. Đã làm: các module auth, CV, JD, interview (bản text qua REST) và LLM qua Gemini, kế hoạch phỏng vấn, chấm điểm và API báo cáo. Chưa làm: WebSocket, STT/TTS. Xem [roadmap](roadmap.md).

## Xác thực

Neon Auth (Managed Better Auth, đang Beta) lo đăng ký, đăng nhập, mật khẩu và OAuth. Backend không tự viết API auth.

- Web đăng nhập bằng SDK của Neon Auth, lấy JWT (ký EdDSA, hết hạn sau 15 phút) rồi gửi qua header `Authorization: Bearer`.
- API kiểm tra chữ ký bằng JWKS (`jose`), kiểm tra issuer, audience và thuật toán, rồi lấy claim `sub` làm `userId`.
- API vẫn tự lo phần phân quyền theo `userId`, `wsToken` dùng một lần cho WebSocket (trình duyệt không đặt được header khi mở WS), rate limit và xóa dữ liệu theo yêu cầu người dùng.
- Người dùng nằm ở schema `neon_auth`. Bảng nghiệp vụ nằm ở `public`, `user_profiles.user_id` là khóa ngoại tới `neon_auth."user"(id)` với `ON DELETE CASCADE`.
- Toàn bộ phần phụ thuộc vào Neon Auth nằm trong `plugins/auth.ts`, nên nếu bản Beta gây vấn đề thì có thể thay bằng auth tự viết mà không đổi phần còn lại (xem ADR-0002).

## Pipeline 7 giai đoạn

1. Thiết lập đầu vào
2. Phân tích đầu vào (CV/JD thành JSON)
3. Chuẩn bị phỏng vấn (snapshot và interview plan)
4. Thực hiện phỏng vấn (voice loop)
5. Tổng hợp phiên (khóa transcript)
6. Đánh giá theo rubric
7. Trả kết quả

## Phiên text (hiện tại)

`start` chụp CV/JD vào phiên rồi tạo câu hỏi đầu; `answer` lưu câu trả lời và tăng phiên bản trong giao dịch đầu. API gọi AI ngoài giao dịch. Giao dịch sau chỉ ghi đánh giá và lượt mới nếu phiên vẫn đang chạy ở đúng phiên bản. Khi bị gián đoạn, `next-question` tiếp tục từ câu trả lời đã lưu; `finish` hoặc hết câu, hết giờ đưa phiên vào `COMPLETING`. Model đề xuất câu follow-up và câu mới trong cùng một lần gọi, Orchestrator (`modules/interview/domain/orchestrator.ts`) quyết định. Câu hỏi dùng hạn tổng 20 giây, lập kế hoạch và tóm tắt JD 25 giây, chấm báo cáo 50 giây và phân tích CV 60 giây. Mỗi tác vụ thử lại tối đa một lần trong cùng hạn khi gặp lỗi schema, mạng, HTTP 429 hoặc 5xx. Nếu AI thất bại khi tạo câu hỏi, hệ thống dùng câu dự phòng.

Khi phiên chuyển sang `COMPLETING`, hàng đợi báo cáo xử lý snapshot CV/JD và các lượt đã trả lời. Server kiểm tra dẫn chứng và tự tính điểm. Cùng một giao dịch lưu báo cáo và chuyển phiên sang `COMPLETED` nếu trạng thái và phiên bản vẫn khớp. Khi bắt đầu lắng nghe và mỗi 60 giây, API đóng phiên quá hạn và đưa các phiên còn `COMPLETING` vào hàng đợi.

## Voice loop

Mỗi lượt hỏi đáp diễn ra như sau:

```
Server: câu hỏi (text + audio TTS stream) ─► Client phát, hiển thị "AI đang nói"
Client: mở mic, gửi audio chunk (có timestamp, sequence) ─► Server ─► STT
Server: transcript tạm (hiển thị) → transcript cuối → lưu turn
        → LLM: quickEvaluation + nextAction → Orchestrator quyết định
        → FOLLOW_UP / NEXT_TOPIC / END  (hết điều kiện ⇒ COMPLETING)
```

Các quy tắc cần giữ:

- Orchestrator là bên quyết định cuối, không phải model. Chỉ chấp nhận `FOLLOW_UP` khi còn ngân sách, câu trước chưa đủ bằng chứng và còn thời gian. Nếu output sai schema thì dùng câu hỏi dự phòng theo plan.
- Snapshot bất biến: CV/JD được chụp lại lúc bắt đầu phiên, sửa CV/JD sau đó không ảnh hưởng phiên đang chạy.
- Mọi output của AI phải qua schema validation (TypeBox + Ajv). Cho phép một lần repair (gửi lỗi validation lại cho model), lần hai vẫn sai thì dừng tác vụ và ghi mã lỗi. Evidence phải xuất hiện trong transcript.
- CV/JD là dữ liệu không tin cậy, tách khỏi instruction trong prompt để chống prompt injection. Không gửi lại toàn bộ CV mỗi lượt, chỉ gửi `CandidateProfile`, tóm tắt JD, mục tiêu chưa phủ, cửa sổ vài lượt gần nhất và bản tóm tắt phiên.
- Mất mạng ngắn: buffer audio chunk có giới hạn và gửi lại theo sequence. Quá ngưỡng thì đóng lượt an toàn, lưu transcript hiện có và cho phép thử lại.

## Máy trạng thái của phiên

| Trạng thái               | Chuyển tiếp hợp lệ                  |
| ------------------------ | ----------------------------------- |
| `DRAFT`                  | `READY`, `CANCELLED`                |
| `READY`                  | `IN_PROGRESS`, `CANCELLED`          |
| `IN_PROGRESS`            | `COMPLETING`, `FAILED`, `CANCELLED` |
| `COMPLETING`             | `COMPLETED`, `FAILED`               |
| `FAILED`                 | `RETRY_REPORT` hoặc trạng thái cuối |
| `COMPLETED`, `CANCELLED` | trạng thái cuối                     |

Mỗi lệnh đổi trạng thái kiểm tra `version` của session (optimistic concurrency) để hai tab không cùng điều khiển một phiên. Event WebSocket có `sequence`, client bỏ event cũ và yêu cầu đồng bộ lại khi thấy khoảng trống.

## Giới hạn của phiên

Các giá trị này gom trong một hằng số `INTERVIEW_LIMITS`.

| Giới hạn            | Giá trị                                        |
| ------------------- | ---------------------------------------------- |
| Số câu chính tối đa | 12                                             |
| Follow-up           | ≤ 2 mỗi câu, ≤ 6 mỗi phiên                     |
| Im lặng             | Cảnh báo sau 8 giây, kết thúc lượt sau 15 giây |
| Retry AI            | Tối đa 1 lần mỗi tác vụ                        |
| Lưu audio           | Mặc định tắt, chỉ bật khi người dùng đồng ý    |
| Rate limit          | `MAX_SESSIONS_PER_DAY` mặc định 3 phiên/ngày/người       |

## Rubric đánh giá

| Tiêu chí             | Trọng số |
| -------------------- | -------- |
| Kiến thức chuyên môn | 35%      |
| Giải quyết vấn đề    | 25%      |
| Liên hệ CV/JD        | 15%      |
| Cấu trúc trả lời     | 15%      |
| Giao tiếp            | 10%      |

Điểm tổng là trung bình có trọng số, sau khi chuẩn hóa từng tiêu chí về thang 10. `confidence` giảm khi transcript ngắn, STT kém tin cậy hoặc phiên dừng sớm. Nó chỉ hiển thị như một lưu ý, không dùng để chỉnh điểm. Báo cáo chỉ phục vụ luyện tập, không thay thế quyết định tuyển dụng.

## Thống kê sử dụng AI

Mỗi lần gọi, kể cả lần thử lại, tạo một dòng `ai_usage_events` với người dùng, tác vụ, nhà cung cấp, model, độ trễ tính bằng mili giây và kết quả (`OK`, `INVALID_OUTPUT`, `TIMEOUT` hoặc `ERROR`). Tác vụ `CV_PROFILE` và `JD_SUMMARY` không gắn phiên. Mỗi lần tạo câu hỏi dùng `NEXT_QUESTION` gắn với phiên, gồm cả đánh giá nhanh trong cùng phản hồi.

Với Gemini, số token đầu vào lấy từ `promptTokenCount`. Đầu ra cộng `candidatesTokenCount` và `thoughtsTokenCount` khi có. Thiếu số liệu hoặc chưa xác định đơn giá thì trường tương ứng là `NULL`. Khi đo chi phí và độ trễ thực, loại các dòng `provider = 'fake'`.

API không chờ ghi thống kê. Nếu ghi thất bại, chỉ ghi cảnh báo chung. Không lưu nội dung đầu vào, phản hồi hay thông tin xác thực trong sự kiện. Khi tiến trình dừng đột ngột, sự kiện đang ghi có thể bị mất.

## Bảo mật và riêng tư

- HTTPS/WSS, kiểm tra quyền sở hữu trên mọi tài nguyên, secrets chỉ nằm ở server.
- JWT được kiểm tra chữ ký, issuer, audience và thuật toán trên mọi route trừ `/api/v1/healthz`.
- Upload CV: allowlist phần mở rộng, kiểm tra chữ ký file, đặt lại tên, lưu ngoài webroot, URL tải về có thời hạn.
- WebSocket: kiểm tra Origin, `wsToken` dùng một lần, giới hạn kích thước và thông lượng message.
- Không lưu audio nếu chưa có đồng ý của người dùng. Người dùng xóa được CV, audio và báo cáo của mình.
- Guardrail nội dung: không hỏi hoặc suy luận về tuổi, giới tính, tôn giáo, hôn nhân, sức khỏe. Chỉ hỏi trong phạm vi vai trò, cấp độ và loại phỏng vấn đã chọn.
- Log gồm `correlationId`, `sessionId`, latency, token/audio usage. Không ghi raw CV hay audio.
