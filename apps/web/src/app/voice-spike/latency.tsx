import { useRef, useState, useEffect } from "react"
import { ANSWER_MAX_LENGTH, type InterviewState } from "@mock-interview/contracts"
import {
  answerTurn,
  pendingTurn,
  getInterview
} from "@/features/interview-session/services/interview-api"
import type { Locale } from "./samples"

function getTurn(state: InterviewState) {
  const turn = pendingTurn(state)
  if (!turn) throw new Error("Phiên không có câu đang chờ trả lời.")
  return { turn, locale: state.language === "vi" ? ("vi-VN" as const) : ("en-US" as const) }
}

type Props = {
  busy: boolean
  setBusy: (value: string) => void
  play: (locale: Locale, text: string, sentAt: number) => void
}

export function Latency({ busy, setBusy, play }: Props) {
  const [id, setId] = useState("")
  const [answer, setAnswer] = useState("")
  const [current, setCurrent] = useState<ReturnType<typeof getTurn>>()
  const [error, setError] = useState("")
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function run(send: boolean) {
    const sentAt = performance.now()
    const controller = new AbortController()
    request.current = controller
    setError("")
    setBusy("api")
    try {
      const state =
        send && current
          ? await answerTurn(id, current.turn.id, answer, controller.signal)
          : await getInterview(id, controller.signal)
      const next = getTurn(state)
      if (controller.signal.aborted) return
      if (send && next.turn.id === current?.turn.id) throw new Error("Chưa có câu mới.")
      setCurrent(next)
      if (send) {
        setAnswer("")
        play(next.locale, next.turn.questionText, sentAt)
      } else setBusy("")
    } catch (cause) {
      if (controller.signal.aborted) return
      setCurrent(undefined)
      setError(cause instanceof Error ? cause.message : "Không gọi được API.")
      setBusy("")
    }
  }

  return (
    <section>
      <h2>03 · Độ trễ qua API</h2>
      <p>
        Chỉ dùng phiên thử đã bắt đầu. Mỗi lần gửi sẽ lưu câu trả lời thật và có thể phát sinh chi
        phí AI.
      </p>
      <input
        aria-label="ID phiên thử"
        placeholder="UUID phiên thử"
        disabled={busy}
        value={id}
        onChange={(e) => {
          setId(e.target.value.trim())
          setCurrent(undefined)
          setAnswer("")
        }}
      />
      <button disabled={busy || !id} onClick={() => run(false)}>
        Tải câu hỏi
      </button>
      {error && <p role="alert">{error}</p>}
      {current && (
        <>
          <p>{current.turn.questionText}</p>
          <textarea
            aria-label="Câu trả lời thử"
            disabled={busy}
            value={answer}
            maxLength={ANSWER_MAX_LENGTH}
            onChange={(e) => setAnswer(e.target.value)}
          />
          <button disabled={busy || !answer.trim()} onClick={() => run(true)}>
            Gửi và nghe câu kế tiếp
          </button>
        </>
      )}
    </section>
  )
}
