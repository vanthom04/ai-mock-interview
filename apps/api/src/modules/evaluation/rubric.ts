import {
  CRITERION_KEYS,
  RUBRIC_V1,
  type InterviewType,
  type ReportDraft,
  type EvaluationReport
} from "@mock-interview/contracts"
import type { ReportContext } from "@/ai/ports/llm-port"

export const rubricFor = (type: InterviewType) =>
  CRITERION_KEYS.filter((key) => type !== "BEHAVIORAL" || key !== "TECHNICAL_KNOWLEDGE").map(
    (key) => ({ key, weight: RUBRIC_V1[key] })
  )

type Evidence = ReportDraft["criteria"][number]["evidence"][number]
const normalize = (text: string) => text.normalize("NFC").replace(/\s+/gu, " ").trim()

export const reviewDraft = (draft: ReportDraft, { transcript, rubric }: ReportContext) => {
  const byKey = new Set(draft.criteria.map((item) => item.key))
  if (draft.criteria.length !== rubric.length || !rubric.every(({ key }) => byKey.has(key)))
    return null
  const answers = new Map(transcript.map((turn) => [turn.turnId, normalize(turn.answer)]))
  let needsRepair = false
  const keep = (items: Evidence[]) => {
    const valid = items.filter(({ turnId, quote }) => {
      const fragment = normalize(quote)
      return fragment.length > 0 && answers.get(turnId)?.includes(fragment)
    })
    if (!valid.length || valid.length !== items.length) needsRepair = true
    return valid
  }
  const remarks = (items: ReportDraft["strengths"]) =>
    items
      .map(({ text, evidence }) => ({ text, evidence: keep(evidence) }))
      .filter((item) => item.evidence.length > 0)
  const criteria = draft.criteria.map(({ key, score, reason, evidence }) => {
    const valid = score === null && !evidence.length ? [] : keep(evidence)
    return { key, score: valid.length ? score : null, reason, evidence: valid }
  })
  const cleaned: ReportDraft = {
    criteria,
    strengths: remarks(draft.strengths),
    improvements: remarks(draft.improvements),
    summary: draft.summary,
    actionPlan: draft.actionPlan
  }
  return { cleaned, needsRepair }
}

export const scoreReport = (
  draft: ReportDraft,
  context: ReportContext
): EvaluationReport | null => {
  const reviewed = reviewDraft(draft, context)
  if (!reviewed) throw new Error("Bộ tiêu chí không đúng rubric")
  const { cleaned } = reviewed
  let weighted = 0
  let covered = 0
  for (const { key, score } of cleaned.criteria) {
    if (score === null) continue
    const weight = RUBRIC_V1[key]
    covered += weight
    weighted += score * weight
  }
  const coverage = covered / context.rubric.reduce((total, item) => total + item.weight, 0)
  const count = context.transcript.length
  if (count < 2 || coverage < 0.5) return null
  return {
    ...cleaned,
    rubricVersion: "v1",
    overallScore: Math.round((weighted * 10) / covered) / 10,
    coverage,
    confidence: Math.round(coverage * Math.min(1, count / 6) * 100) / 100
  }
}
