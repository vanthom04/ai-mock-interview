import "dotenv/config"
import { createGeminiLlm } from "@/ai/adapters/gemini/gemini-llm"
import { filterCvEvidence } from "@/modules/cv/cv-parse-job"
import { readCv, samples } from "./dataset"
import { compareProfile } from "./score"

const apiKey = process.env["GEMINI_API_KEY"]?.trim()
if (!apiKey || !process.argv.includes("--gemini"))
  throw new Error("Cần GEMINI_API_KEY và --gemini để đo C2. Xem docs/datasets/c2/README.md.")
const llm = createGeminiLlm({ apiKey, model: process.env["GEMINI_MODEL"] ?? "gemini-3.6-flash" })
let correct = 0
let total = 0
for (const sample of samples) {
  const rawText = await readCv(sample.cv)
  const { data, modelId, promptVersion } = await llm.analyzeCv(rawText)
  const score = compareProfile(sample.profile, filterCvEvidence(data, rawText))
  correct += score.correct
  total += score.total
  console.info(JSON.stringify({ id: sample.id, modelId, promptVersion, ...score }))
}
const accuracy = correct / total
console.info(
  JSON.stringify({
    date: new Date().toISOString(),
    correct,
    total,
    accuracy,
    passed: accuracy >= 0.9
  })
)
if (accuracy < 0.9) process.exitCode = 1
