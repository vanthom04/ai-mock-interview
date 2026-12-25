import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { apiFetch } from "@/shared/api/api-client"
import { VoiceSpike } from "./voice-spike"

vi.mock("@/shared/api/api-client", () => ({ apiFetch: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("không tính lỗi quyền micro thành mẫu và đợi giọng tải xong mới cho nghe", () => {
  const synth = Object.assign(new EventTarget(), {
    getVoices: vi.fn((): { lang: string; name: string }[] => []),
    speak: vi.fn(),
    cancel: vi.fn()
  })
  vi.stubGlobal("speechSynthesis", synth)
  vi.stubGlobal(
    "SpeechRecognition",
    class {
      start() {
        throw new DOMException("Từ chối", "NotAllowedError")
      }
    }
  )
  render(<VoiceSpike />)
  fireEvent.click(screen.getAllByText("Đọc")[0])
  expect(screen.getByRole("status")).toHaveTextContent("not-allowed")
  expect(screen.getByText(/Nhận dạng/)).toHaveTextContent("0/10")
  const listen = screen.getAllByText("Nghe")[0]
  expect(listen).toBeDisabled()
  synth.getVoices.mockReturnValue([{ lang: "vi_VN", name: "Giọng thử" }])
  act(() => {
    synth.dispatchEvent(new Event("voiceschanged"))
  })
  expect(listen).toBeEnabled()
})

it("đo từ lúc gửi đến lúc TTS bắt đầu và không xuất dữ liệu phiên", async () => {
  const id = "12345678-1234-4234-8234-123456789abc"
  const turnId = "12345678-1234-4234-8234-123456789abd"
  const response = (turn: string) =>
    Response.json({
      error: null,
      meta: { correlationId: "test" },
      data: {
        id,
        status: "IN_PROGRESS",
        role: "BACKEND",
        level: "JUNIOR",
        interviewType: "TECHNICAL",
        language: "vi",
        durationMinutes: 15,
        maxQuestions: 5,
        startedAt: null,
        endsAt: null,
        endedAt: null,
        endReason: null,
        turns: [
          {
            id: turn,
            sequenceNo: 1,
            mainQuestionNo: 1,
            kind: "MAIN",
            questionText: "Câu hỏi " + turn,
            status: "AWAITING_ANSWER",
            answerText: null,
            askedAt: new Date().toISOString(),
            answeredAt: null
          }
        ]
      }
    })
  vi.mocked(apiFetch).mockResolvedValueOnce(response(turnId)).mockResolvedValueOnce(response(id))
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(public text: string) {}
    }
  )
  const speak = vi.fn<(u: SpeechSynthesisUtterance) => void>()
  vi.stubGlobal(
    "speechSynthesis",
    Object.assign(new EventTarget(), {
      getVoices: () => [{ lang: "vi-VN", name: "Việt" }],
      speak,
      cancel: vi.fn()
    })
  )
  render(<VoiceSpike />)
  fireEvent.change(screen.getByLabelText("ID phiên thử"), { target: { value: id } })
  fireEvent.click(screen.getByText("Tải câu hỏi"))
  fireEvent.change(await screen.findByLabelText("Câu trả lời thử"), {
    target: { value: "Câu trả lời riêng" }
  })
  fireEvent.click(screen.getByText("Gửi và nghe câu kế tiếp"))
  await screen.findByText("Câu hỏi " + id)
  expect(apiFetch).toHaveBeenLastCalledWith(
    "/api/v1/interviews/" + id + "/turns/" + turnId + "/answer",
    expect.objectContaining({ method: "POST" })
  )
  const utterance = speak.mock.calls[0][0]
  expect(utterance.text).toBe("Câu hỏi " + id)
  act(() => {
    const event = new Event("start") as SpeechSynthesisEvent
    utterance.onstart?.(event)
    utterance.onend?.(event)
  })
  const json = screen.getByLabelText<HTMLTextAreaElement>("Kết quả JSON").value
  expect(json).toContain('"p50"')
  expect(json).not.toContain(id)
  expect(json).not.toContain("Câu trả lời riêng")
})
