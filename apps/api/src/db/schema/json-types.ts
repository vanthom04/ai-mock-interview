// Kiểu tạm cho các cột JSONB. Thay bằng Static<typeof ...Schema> khi các schema AI
// (QuickEvaluation, FinalReport...) được định nghĩa ở contracts.
export type JsonObject = Record<string, unknown>
