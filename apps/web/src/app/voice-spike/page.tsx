import { notFound } from "next/navigation"
import { VoiceSpike } from "./voice-spike"

export default function VoiceSpikePage() {
  if (process.env.NODE_ENV !== "development") notFound()
  return <VoiceSpike />
}
