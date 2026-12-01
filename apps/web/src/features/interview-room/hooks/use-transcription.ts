import { useSyncExternalStore } from "react";
import { type TranscriptionController } from "../model/transcription-controller";

export function useTranscription(controller: TranscriptionController) {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getServerSnapshot);
}
