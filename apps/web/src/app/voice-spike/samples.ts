export const SAMPLES = {
  "vi-VN": {
    answers: [
      "Tôi dùng [Git] để quản lý mã nguồn.",
      "Nhóm tôi chạy [Docker] trên máy phát triển.",
      "Tôi kiểm tra quyền trước khi gọi [API].",
      "Tôi dùng [SQL] để tìm đơn hàng bị trùng.",
      "Ứng dụng lưu kết quả trong [Redis] để giảm độ trễ.",
      "Tôi viết [unit test] cho từng trường hợp lỗi.",
      "Máy chủ kiểm tra [JWT] trước khi trả dữ liệu.",
      "Tôi dùng [React] để xây dựng giao diện.",
      "Tôi tách [middleware] xác thực khỏi logic nghiệp vụ.",
      "Nhóm tôi triển khai dịch vụ trên [Kubernetes]."
    ],
    questions: [
      "Bạn sẽ thiết kế API đăng nhập như thế nào?",
      "Vì sao bạn chọn PostgreSQL cho dự án này?",
      "Bạn làm gì khi bộ nhớ đệm trả về dữ liệu cũ?",
      "Bạn đã xử lý xung đột trên Git ra sao?",
      "Hãy mô tả một lần bạn phải khôi phục hệ thống."
    ]
  },
  "en-US": {
    answers: [
      "I use [Git] to review changes before each release.",
      "We run the service in a [Docker] container.",
      "I added pagination to our [REST API].",
      "I used [SQL] to find duplicate orders.",
      "We store session data in [Redis].",
      "I wrote a [unit test] for the timeout.",
      "The server checks the [JWT] before granting access.",
      "I built a reusable form with [React].",
      "Our [middleware] logs the duration of each request.",
      "We deploy the application to [Kubernetes]."
    ],
    questions: [
      "How would you secure a public API?",
      "When would you add an index in PostgreSQL?",
      "How do you handle stale data in a cache?",
      "Can you describe a merge conflict you resolved?",
      "What did you learn from your last production incident?"
    ]
  }
} as const

export type Locale = keyof typeof SAMPLES
