import { Type, type Static } from "typebox"

const Question = Type.String({ minLength: 1, maxLength: 1000 })

// Đề xuất của model sau mỗi lượt; Orchestrator mới là bên quyết định
export const InterviewerMoveSchema = Type.Object({
  // null ở câu mở đầu vì chưa có câu trả lời
  quickEvaluation: Type.Union([
    Type.Object({ sufficientEvidence: Type.Boolean(), note: Type.String({ minLength: 1 }) }),
    Type.Null()
  ]),
  followUpQuestion: Type.Union([Question, Type.Null()]),
  nextQuestion: Question,
  topic: Type.String({ minLength: 1 })
})
export type InterviewerMove = Static<typeof InterviewerMoveSchema>
