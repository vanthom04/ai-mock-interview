import type { InterviewLanguage } from "@/features/interview-session/domain/models";
import { appendTranscript, combineTranscript, type TranscriptionError, type TranscriptionLanguage, type TranscriptionProvider, type TranscriptionStatus } from "../services/transcription-provider";

export type TranscriptionSnapshot = {
  status: TranscriptionStatus;
  finalTranscript: string;
  interimTranscript: string;
  error: TranscriptionError | null;
};

export const initialTranscriptionSnapshot: TranscriptionSnapshot = {
  status: "idle",
  finalTranscript: "",
  interimTranscript: "",
  error: null,
};

const speechLanguage: Record<InterviewLanguage, TranscriptionLanguage> = {
  vi: "vi-VN",
  en: "en-US",
};

function normalizeStartError(error: unknown): TranscriptionError {
  if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError")) return "not-allowed";
  if (error instanceof DOMException && error.name === "NotFoundError") return "audio-capture";
  return "unknown";
}

export class TranscriptionController {
  private snapshot = initialTranscriptionSnapshot;
  private listeners = new Set<() => void>();
  private generation = 0;
  private startTask: Promise<void> | null = null;
  private stopTask: Promise<void> | null = null;
  private disposed = false;

  constructor(private readonly provider: TranscriptionProvider) {}

  getSnapshot = (): TranscriptionSnapshot => this.snapshot;

  getServerSnapshot = (): TranscriptionSnapshot => initialTranscriptionSnapshot;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  getTranscript = (): string => combineTranscript(this.snapshot.finalTranscript, this.snapshot.interimTranscript);

  start(language: InterviewLanguage): Promise<void> {
    if (this.startTask) return this.startTask;
    if (this.snapshot.status === "listening" || this.snapshot.status === "starting") return Promise.resolve();
    const task = this.startRecognition(language);
    this.startTask = task.finally(() => {
      if (this.startTask === wrappedTask) this.startTask = null;
    });
    const wrappedTask = this.startTask;
    return wrappedTask;
  }

  private async startRecognition(language: InterviewLanguage): Promise<void> {
    if (this.stopTask) await this.stopTask;
    this.disposed = false;
    if (!this.provider.isSupported()) {
      this.publish({ ...this.snapshot, status: "unsupported", error: null });
      return;
    }

    const generation = ++this.generation;
    this.publish({ ...this.snapshot, status: "starting", error: null });
    try {
      await this.provider.start(speechLanguage[language], {
        onStatus: (status) => {
          if (!this.isCurrent(generation)) return;
          const nextStatus = status === "stopped" && this.snapshot.error ? "error" : status;
          this.publish({ ...this.snapshot, status: nextStatus });
        },
        onTranscript: ({ finalText, interimText }) => {
          if (!this.isCurrent(generation)) return;
          this.publish({
            ...this.snapshot,
            finalTranscript: appendTranscript(this.snapshot.finalTranscript, finalText),
            interimTranscript: interimText,
          });
        },
        onError: (error) => {
          if (!this.isCurrent(generation)) return;
          this.publish({ ...this.snapshot, status: "error", error });
        },
      });
    } catch (error) {
      if (this.isCurrent(generation)) this.publish({ ...this.snapshot, status: "error", error: normalizeStartError(error) });
    }
  }

  stop(): Promise<void> {
    if (this.stopTask) return this.stopTask;
    if (["idle", "stopped", "unsupported"].includes(this.snapshot.status)) return Promise.resolve();
    const generation = this.generation;
    this.publish({ ...this.snapshot, status: "stopping" });
    const task = this.provider.stop().finally(() => {
      if (this.isCurrent(generation)) {
        this.publish({ ...this.snapshot, status: this.snapshot.error ? "error" : "stopped" });
      }
      if (this.stopTask === wrappedTask) this.stopTask = null;
    });
    this.stopTask = task;
    const wrappedTask = task;
    return wrappedTask;
  }

  resetTranscript(): void {
    this.publish({ ...this.snapshot, finalTranscript: "", interimTranscript: "", error: null });
  }

  replaceTranscript(text: string): void {
    this.publish({ ...this.snapshot, finalTranscript: text, interimTranscript: "" });
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.generation += 1;
    await this.provider.dispose();
    this.publish({ ...initialTranscriptionSnapshot, finalTranscript: this.snapshot.finalTranscript });
  }

  private isCurrent(generation: number): boolean {
    return !this.disposed && this.generation === generation;
  }

  private publish(next: TranscriptionSnapshot): void {
    if (next.status === this.snapshot.status
      && next.finalTranscript === this.snapshot.finalTranscript
      && next.interimTranscript === this.snapshot.interimTranscript
      && next.error === this.snapshot.error) return;
    this.snapshot = next;
    this.listeners.forEach((listener) => listener());
  }
}
