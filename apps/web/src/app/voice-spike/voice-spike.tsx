"use client"

import { useEffect, useRef, useState } from "react"
import { WebSpeechTranscriptionProvider } from "@/features/interview-room/services/web-speech-transcription-provider"
import { appendTranscript } from "@/features/interview-room/services/transcription-provider"
import { Latency } from "./latency"
import { latencyStats, summarize } from "./metrics"
import { SAMPLES, type Locale } from "./samples"

const LOCALES: Locale[] = ["vi-VN", "en-US"]

export function VoiceSpike() {
  const [provider] = useState(() => new WebSpeechTranscriptionProvider())
  const [locale, setLocale] = useState<Locale>("vi-VN")
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [busy, setBusy] = useState("")
  const [message, setMessage] = useState("")
  const [transcripts, setTranscripts] = useState<Record<string, string>>({})
  const [played, setPlayed] = useState<Record<string, string>>({})
  const [scores, setScores] = useState<Record<string, number>>({})
  const [timings, setTimings] = useState<{ locale: Locale; ms: number }[]>([])
  const active = useRef<SpeechSynthesisUtterance | null>(null)
  const { answers, questions } = SAMPLES[locale]
  const voiceFor = (lang: Locale) =>
    voices.find((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase())

  useEffect(() => {
    const synth = window.speechSynthesis
    const refresh = () => setVoices(synth.getVoices())
    if (synth) {
      refresh()
      synth.addEventListener("voiceschanged", refresh)
    }
    return () => {
      synth?.removeEventListener("voiceschanged", refresh)
      if (active.current) {
        active.current = null
        synth?.cancel()
      }
      void provider.dispose()
    }
  }, [provider])

  function record(text: string) {
    let final = ""
    let failed = false
    setBusy(text)
    setMessage("Đang mở micro…")
    void provider.start(locale, {
      onTranscript: (delta) => {
        final = appendTranscript(final, delta.finalText)
        setMessage(appendTranscript(final, delta.interimText) || "Đang nghe…")
      },
      onError: (error) => {
        failed = true
        setMessage("Lỗi STT · " + error)
      },
      onStatus: (status) => {
        if (status === "listening") setMessage("Đang nghe…")
        if (status === "unsupported") {
          setBusy("")
          setMessage("Trình duyệt thiếu STT.")
        }
        if (status === "stopped" || status === "error") {
          setBusy("")
          if (!failed && status === "stopped") {
            setTranscripts((previous) => ({ ...previous, [text]: final }))
            setMessage("Đã ghi nhận kết quả STT.")
          }
        }
      }
    })
  }

  function play(lang: Locale, text: string, sentAt?: number) {
    const voice = voiceFor(lang)
    if (!voice) {
      setBusy("")
      setMessage("Chưa tìm thấy giọng " + lang)
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    active.current = utterance
    utterance.lang = lang
    utterance.voice = voice
    setBusy("tts")
    setMessage("Đang phát · " + voice.name)
    let elapsed: number | undefined
    utterance.onstart = () => {
      if (sentAt !== undefined) elapsed = Math.round(performance.now() - sentAt)
    }
    const finish = (ok: boolean) => {
      if (active.current !== utterance) return
      active.current = null
      setBusy("")
      if (!ok) {
        setMessage("Đã dừng hoặc không phát được âm thanh.")
        return
      }
      if (sentAt === undefined) setPlayed((prev) => ({ ...prev, [text]: voice.name }))
      if (elapsed !== undefined) {
        const ms = elapsed
        setTimings((prev) => [...prev, { locale: lang, ms }])
      }
      setMessage(elapsed !== undefined ? "Độ trễ · " + elapsed + " ms" : "Đã đọc xong.")
    }
    utterance.onend = () => finish(true)
    utterance.onerror = () => finish(false)
    try {
      window.speechSynthesis.speak(utterance)
    } catch {
      finish(false)
    }
  }

  const report = LOCALES.map((lang) => {
    const samples = SAMPLES[lang]
    const stt = summarize(samples.answers, transcripts)
    const rated = samples.questions.filter((q) => scores[q])
    const times = timings.filter((item) => item.locale === lang).map((item) => item.ms)
    return {
      lang,
      voice: voiceFor(lang)?.name ?? null,
      ...stt,
      rated: rated.length,
      mean: rated.length ? rated.reduce((sum, q) => sum + scores[q], 0) / rated.length : null,
      times,
      latency: latencyStats(times)
    }
  })
  const current = report.find((item) => item.lang === locale)
  const disabled = Boolean(busy)

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-5 py-10 text-on-surface [&_button]:rounded-lg [&_button]:bg-primary [&_button]:px-4 [&_button]:py-2 [&_button]:text-white [&_button:disabled]:opacity-40 [&_h2]:text-xl [&_h2]:font-semibold [&_input]:w-full [&_input]:border [&_section]:space-y-3 [&_section]:rounded-2xl [&_section]:bg-white [&_section]:p-6 [&_select]:border [&_textarea]:w-full [&_textarea]:border">
      <h1 className="text-3xl font-bold">InterviewLab · Kiểm tra giọng nói</h1>
      <p>
        Chỉ đọc câu mẫu. Dịch vụ nhận dạng của trình duyệt có thể xử lý âm thanh từ xa. Sao chép kết
        quả trước khi tải lại trang.
      </p>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 bg-surface-container p-3">
        {LOCALES.map((lang) => (
          <button
            key={lang}
            disabled={disabled || lang === locale}
            onClick={() => {
              setLocale(lang)
              setMessage("")
            }}
          >
            {lang}
          </button>
        ))}
        {busy === "tts" && (
          <button
            onClick={() => {
              active.current = null
              window.speechSynthesis.cancel()
              setBusy("")
              setMessage("Đã dừng.")
            }}
          >
            Dừng phát
          </button>
        )}
        <span role="status">{busy === "api" ? "Đang chờ API…" : message}</span>
      </div>
      <section>
        <h2>
          01 · Nhận dạng {locale} · {current?.samples}/10
        </h2>
        <p>
          WER {current?.wer == null ? "—" : (current.wer * 100).toFixed(2) + "%"} · Thuật ngữ thiếu
          hoặc sai {current?.missing.join(", ") || "—"}
        </p>
        {answers.map((text) => (
          <div
            key={text}
            className="flex items-center justify-between gap-3 border-t border-outline-variant pt-3"
          >
            <div>
              {text.replaceAll(/[[\]]/g, "")}
              <p className="text-sm text-secondary">
                {Object.hasOwn(transcripts, text)
                  ? transcripts[text] || "Không nhận được chữ"
                  : "Chưa đo"}
              </p>
            </div>
            {busy === text ? (
              <button onClick={() => provider.stop()}>Dừng thu</button>
            ) : (
              <button disabled={disabled} onClick={() => record(text)}>
                Đọc
              </button>
            )}
          </div>
        ))}
      </section>
      <section>
        <h2>02 · Nghe và chấm · {current?.rated}/5</h2>
        <p>
          {current?.voice ?? "Chưa tìm thấy giọng " + locale} · Điểm trung bình{" "}
          {current?.mean ?? "—"}
        </p>
        {questions.map((q) => (
          <div key={q} className="flex items-center gap-3">
            <span className="flex-1">{q}</span>
            <button disabled={disabled || !current?.voice} onClick={() => play(locale, q)}>
              Nghe
            </button>
            <select
              aria-label={"Điểm " + q}
              disabled={disabled || !played[q]}
              value={scores[q] ?? 0}
              onChange={(e) => setScores({ ...scores, [q]: Number(e.target.value) })}
            >
              <option value={0}>Điểm</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
        ))}
      </section>
      <Latency busy={disabled} setBusy={setBusy} play={play} />
      <section>
        <h2>04 · Kết quả trên máy này</h2>
        <textarea
          aria-label="Kết quả JSON"
          rows={10}
          readOnly
          onFocus={(e) => e.target.select()}
          value={JSON.stringify({ report, transcripts, played, scores }, null, 2)}
        />
      </section>
    </main>
  )
}
