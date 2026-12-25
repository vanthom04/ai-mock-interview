function words(text: string) {
  return (
    text
      .normalize("NFC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  )
}

export function measure(reference: string, transcript: string) {
  const expected = words(reference)
  const actual = words(transcript)
  let row = Array.from({ length: actual.length + 1 }, (_, i) => i)
  for (const token of expected) {
    const next = [row[0] + 1]
    actual.forEach((word, i) => {
      next.push(Math.min(row[i] + Number(word !== token), row[i + 1] + 1, next[i] + 1))
    })
    row = next
  }
  const missing = Array.from(reference.matchAll(/\[([^\]]+)\]/g), (match) => match[1]).filter(
    (term) => !(" " + actual.join(" ") + " ").includes(" " + words(term).join(" ") + " ")
  )
  return { errors: row[actual.length], count: expected.length, missing }
}

export function summarize(answers: readonly string[], transcripts: Record<string, string>) {
  const results = answers
    .filter((text) => Object.hasOwn(transcripts, text))
    .map((text) => measure(text, transcripts[text]))
  const total = results.reduce((sum, item) => sum + item.count, 0)
  const errors = results.reduce((sum, item) => sum + item.errors, 0)
  return {
    samples: results.length,
    wer: total ? errors / total : null,
    missing: results.flatMap((item) => item.missing)
  }
}

export function latencyStats(samples: number[]) {
  if (!samples.length) return null
  const sorted = [...samples].sort((a, b) => a - b)
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1]
  return { p50: percentile(0.5), p95: percentile(0.95) }
}
