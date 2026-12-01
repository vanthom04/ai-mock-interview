import { describe, expect, it } from "vitest";
import { WebSpeechTranscriptionProvider, type SpeechErrorEvent, type SpeechRecognitionConstructor, type SpeechRecognitionInstance, type SpeechResult, type SpeechResultEvent } from "./web-speech-transcription-provider";
import type { TranscriptionProviderCallbacks } from "./transcription-provider";

class FakeSpeechRecognition implements SpeechRecognitionInstance {
  continuous = false;
  interimResults = false;
  lang = "";
  maxAlternatives = 0;
  onstart: (() => void) | null = null;
  onresult: ((event: SpeechResultEvent) => void) | null = null;
  onerror: ((event: SpeechErrorEvent) => void) | null = null;
  onend: (() => void) | null = null;
  startCount = 0;
  stopCount = 0;
  abortCount = 0;

  start() { this.startCount += 1; this.onstart?.(); }
  stop() { this.stopCount += 1; this.onend?.(); }
  abort() { this.abortCount += 1; this.onend?.(); }

  emit(results: SpeechResult[], resultIndex = 0) {
    this.onresult?.(Object.assign(new Event("result"), { resultIndex, results }) as SpeechResultEvent);
  }

  fail(error: string) {
    this.onerror?.({ error } as SpeechErrorEvent);
  }
}

function constructorFor(instances: FakeSpeechRecognition[]): SpeechRecognitionConstructor {
  return class extends FakeSpeechRecognition {
    constructor() {
      super();
      instances.push(this);
    }
  };
}

function result(transcript: string, isFinal: boolean): SpeechResult {
  return Object.assign([{ transcript }], { isFinal }) as SpeechResult;
}

function callbacks(): TranscriptionProviderCallbacks & {
  statuses: string[];
  transcripts: Array<{ finalText: string; interimText: string }>;
  errors: string[];
} {
  const captured = {
    statuses: [] as string[],
    transcripts: [] as Array<{ finalText: string; interimText: string }>,
    errors: [] as string[],
  };
  return {
    ...captured,
    onStatus: (status) => captured.statuses.push(status),
    onTranscript: (transcript) => captured.transcripts.push(transcript),
    onError: (error) => captured.errors.push(error),
  };
}

describe("Web Speech transcription provider", () => {
  it("reports unsupported browsers without creating a recognition instance", async () => {
    const provider = new WebSpeechTranscriptionProvider(() => null);
    const events = callbacks();

    expect(provider.isSupported()).toBe(false);
    await provider.start("vi-VN", events);

    expect(events.statuses).toContain("unsupported");
  });

  it("uses continuous interim recognition and commits each final result only once", async () => {
    const instances: FakeSpeechRecognition[] = [];
    const provider = new WebSpeechTranscriptionProvider(() => constructorFor(instances));
    const events = callbacks();

    await provider.start("vi-VN", events);
    const instance = instances[0]!;
    expect(instance).toMatchObject({ continuous: true, interimResults: true, lang: "vi-VN", maxAlternatives: 1 });

    instance.emit([result("Xin chào", false)]);
    instance.emit([result("Xin chào mọi người", false)]);
    instance.emit([result("Xin chào mọi người.", true)]);
    instance.emit([result("Xin chào mọi người.", true)]);

    expect(events.transcripts).toEqual([
      { finalText: "", interimText: "Xin chào" },
      { finalText: "", interimText: "Xin chào mọi người" },
      { finalText: "Xin chào mọi người.", interimText: "" },
      { finalText: "", interimText: "" },
    ]);
    expect(instance.startCount).toBe(1);
  });

  it("serializes duplicate starts, stops cleanly, and can start again", async () => {
    const instances: FakeSpeechRecognition[] = [];
    const provider = new WebSpeechTranscriptionProvider(() => constructorFor(instances));
    const events = callbacks();

    await Promise.all([provider.start("en-US", events), provider.start("en-US", events)]);
    expect(instances).toHaveLength(1);
    expect(instances[0]?.lang).toBe("en-US");
    await provider.stop();
    expect(instances[0]?.stopCount).toBe(1);
    expect(events.statuses).toContain("stopped");

    await provider.start("en-US", events);
    expect(instances).toHaveLength(2);
    await provider.dispose();
  });

  it("reports unexpected termination without silently restarting", async () => {
    const instances: FakeSpeechRecognition[] = [];
    const provider = new WebSpeechTranscriptionProvider(() => constructorFor(instances));
    const events = callbacks();

    await provider.start("vi-VN", events);
    instances[0]?.onend?.();

    expect(events.statuses.at(-1)).toBe("stopped");
    expect(instances).toHaveLength(1);
  });

  it("normalizes provider recognition errors", async () => {
    const instances: FakeSpeechRecognition[] = [];
    const provider = new WebSpeechTranscriptionProvider(() => constructorFor(instances));
    const events = callbacks();

    await provider.start("en-US", events);
    const instance = instances[0]!;
    instance.fail("network");

    expect(events.errors).toEqual(["network"]);
    await provider.stop();
  });
});
