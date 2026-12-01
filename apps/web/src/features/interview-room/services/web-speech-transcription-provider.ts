import { appendTranscript, type TranscriptionError, type TranscriptionLanguage, type TranscriptionProvider, type TranscriptionProviderCallbacks } from "./transcription-provider";

export type SpeechAlternative = { transcript: string };
export type SpeechResult = ArrayLike<SpeechAlternative> & { isFinal: boolean };
export type SpeechResultEvent = Event & { resultIndex: number; results: ArrayLike<SpeechResult> };
export type SpeechErrorEvent = Event & { error?: string };

export type SpeechRecognitionInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: SpeechErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

export type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
};

type ActiveRecognition = {
  instance: SpeechRecognitionInstance;
  callbacks: TranscriptionProviderCallbacks;
  processedFinalResults: Set<number>;
  failed: boolean;
  stopPromise: Promise<void> | null;
  resolveStop: (() => void) | null;
  stopTimeout: number | null;
};

function browserConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const speechWindow = window as SpeechWindow;
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

function normalizeError(error: string | undefined): TranscriptionError {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
    case "audio-capture":
    case "network":
    case "language-not-supported":
    case "no-speech":
    case "aborted":
      return error;
    default:
      return "unknown";
  }
}

export class WebSpeechTranscriptionProvider implements TranscriptionProvider {
  private active: ActiveRecognition | null = null;
  private startPromise: Promise<void> | null = null;

  constructor(private readonly getConstructor: () => SpeechRecognitionConstructor | null = browserConstructor) {}

  isSupported(): boolean {
    return this.getConstructor() !== null;
  }

  start(language: TranscriptionLanguage, callbacks: TranscriptionProviderCallbacks): Promise<void> {
    if (this.startPromise) return this.startPromise;
    const startTask = this.startRecognition(language, callbacks);
    const wrappedTask = startTask.finally(() => {
      if (this.startPromise === wrappedTask) this.startPromise = null;
    });
    this.startPromise = wrappedTask;
    return wrappedTask;
  }

  private async startRecognition(language: TranscriptionLanguage, callbacks: TranscriptionProviderCallbacks): Promise<void> {
    const Constructor = this.getConstructor();
    if (!Constructor) {
      callbacks.onStatus("unsupported");
      return;
    }

    if (this.active?.failed) await this.stop();
    if (this.active) return;

    const instance = new Constructor();
    const active: ActiveRecognition = {
      instance,
      callbacks,
      processedFinalResults: new Set(),
      failed: false,
      stopPromise: null,
      resolveStop: null,
      stopTimeout: null,
    };
    this.active = active;
    instance.continuous = true;
    instance.interimResults = true;
    instance.maxAlternatives = 1;
    instance.lang = language;

    instance.onstart = () => {
      if (this.active === active) callbacks.onStatus("listening");
    };
    instance.onresult = (event) => {
      if (this.active !== active) return;
      let finalText = "";
      let interimText = "";
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result?.[0]?.transcript ?? "";
        if (result?.isFinal) {
          if (!active.processedFinalResults.has(index)) {
            active.processedFinalResults.add(index);
            finalText = appendTranscript(finalText, text);
          }
        } else {
          interimText = appendTranscript(interimText, text);
        }
      }
      callbacks.onTranscript({ finalText, interimText });
    };
    instance.onerror = (event) => {
      if (this.active !== active) return;
      active.failed = true;
      callbacks.onError(normalizeError(event.error));
    };
    instance.onend = () => this.finish(active);

    callbacks.onStatus("starting");
    try {
      instance.start();
    } catch (error) {
      active.failed = true;
      callbacks.onError(error instanceof DOMException && error.name === "NotAllowedError" ? "not-allowed" : "unknown");
      callbacks.onStatus("error");
      this.finish(active, false);
    }
  }

  stop(): Promise<void> {
    const active = this.active;
    if (!active) return Promise.resolve();
    if (active.stopPromise) return active.stopPromise;
    active.callbacks.onStatus("stopping");
    active.stopPromise = new Promise<void>((resolve) => {
      active.resolveStop = resolve;
      try {
        active.instance.stop();
      } catch {
        this.finish(active);
      }
      if (this.active === active) {
        active.stopTimeout = window.setTimeout(() => {
          try { active.instance.abort(); } catch { /* The browser may have already released recognition. */ }
          this.finish(active);
        }, 1_500);
      }
    });
    return active.stopPromise;
  }

  async dispose(): Promise<void> {
    await this.stop();
  }

  private finish(active: ActiveRecognition, notify = true): void {
    if (this.active !== active) return;
    if (active.stopTimeout !== null) window.clearTimeout(active.stopTimeout);
    active.instance.onstart = null;
    active.instance.onresult = null;
    active.instance.onerror = null;
    active.instance.onend = null;
    this.active = null;
    if (notify) active.callbacks.onStatus("stopped");
    active.resolveStop?.();
    active.resolveStop = null;
  }
}
