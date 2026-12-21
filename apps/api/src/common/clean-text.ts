// Bỏ ký tự điều khiển (Postgres không nhận NUL), giữ xuống dòng và tab
export const cleanText = (value: string): string =>
  value
    .replace(/\r\n?/g, "\n")
    .replace(/[^\P{Cc}\n\t]/gu, "")
    .trim()
