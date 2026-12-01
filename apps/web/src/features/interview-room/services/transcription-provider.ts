export type TranscriptionLanguage = "vi-VN" | "en-US";

export type TranscriptionStatus =
  | "idle"
  | "starting"
  | "listening"
  | "stopping"
  | "stopped"
  | "unsupported"
  | "error";

export type TranscriptionError =
  | "not-allowed"
  | "service-not-allowed"
  | "audio-capture"
  | "network"
  | "language-not-supported"
  | "no-speech"
  | "aborted"
  | "unknown";

export type TranscriptDelta = {
  /** Newly finalized words for this recognition instance. */
  finalText: string;
  /** The current replaceable interim text, never an append-only delta. */
  interimText: string;
};

export type TranscriptionProviderCallbacks = {
  onStatus: (status: TranscriptionStatus) => void;
  onTranscript: (delta: TranscriptDelta) => void;
  onError: (error: TranscriptionError) => void;
};

export interface TranscriptionProvider {
  isSupported(): boolean;
  start(language: TranscriptionLanguage, callbacks: TranscriptionProviderCallbacks): Promise<void>;
  stop(): Promise<void>;
  dispose(): Promise<void>;
}

export function appendTranscript(current: string, addition: string): string {
  const left = current.trimEnd();
  const right = addition.trim();
  if (!left) return right;
  if (!right) return left;
  if (/^[,.;:!?…]/u.test(right)) return `${left}${right}`;
  return `${left} ${right}`;
}

export function combineTranscript(finalText: string, interimText: string): string {
  return appendTranscript(finalText, interimText);
}
