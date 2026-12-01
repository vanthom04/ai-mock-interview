import { describe, expect, it } from "vitest";
import { TranscriptionController } from "./transcription-controller";
import { WebSpeechTranscriptionProvider, type SpeechRecognitionConstructor, type SpeechRecognitionInstance, type SpeechResult, type SpeechResultEvent } from "../services/web-speech-transcription-provider";

class FakeSpeechRecognition implements SpeechRecognitionInstance {
  continuous = false;
  interimResults = false;
  lang = "";
  maxAlternatives = 0;
  onstart: (() => void) | null = null;
  onresult: ((event: SpeechResultEvent) => void) | null = null;
  onerror: ((event: Event & { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  startCount = 0;

  start() { this.startCount += 1; this.onstart?.(); }
  stop() { this.onend?.(); }
  abort() { this.onend?.(); }
  emit(transcript: string, isFinal: boolean) {
    const result = Object.assign([{ transcript }], { isFinal }) as SpeechResult;
    this.onresult?.(Object.assign(new Event("result"), { resultIndex: 0, results: [result] }) as SpeechResultEvent);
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

function makeController() {
  const instances: FakeSpeechRecognition[] = [];
  const provider = new WebSpeechTranscriptionProvider(() => constructorFor(instances));
  return { controller: new TranscriptionController(provider), instances };
}

describe("transcription controller", () => {
  it("keeps finalized text when recognition is stopped and restarted", async () => {
    const { controller, instances } = makeController();
    await controller.start("vi");
    instances[0]?.emit("Tôi phụ trách chiến dịch.", true);
    await controller.stop();

    expect(controller.getSnapshot().finalTranscript).toBe("Tôi phụ trách chiến dịch.");
    await controller.start("vi");
    expect(instances).toHaveLength(2);
    expect(controller.getTranscript()).toBe("Tôi phụ trách chiến dịch.");
    await controller.dispose();
  });

  it("replaces interim text and appends only new finalized text", async () => {
    const { controller, instances } = makeController();
    await controller.start("en");
    const instance = instances[0]!;

    instance.emit("I planned", false);
    expect(controller.getTranscript()).toBe("I planned");
    instance.emit("I planned the launch", false);
    expect(controller.getTranscript()).toBe("I planned the launch");
    instance.emit("I planned the launch.", true);
    expect(controller.getSnapshot()).toMatchObject({ finalTranscript: "I planned the launch.", interimTranscript: "" });

    await controller.dispose();
  });

  it("maps the selected interview language to browser locale", async () => {
    const { controller, instances } = makeController();
    await controller.start("en");
    expect(instances[0]?.lang).toBe("en-US");
    await controller.stop();
    await controller.start("vi");
    expect(instances[1]?.lang).toBe("vi-VN");
    await controller.dispose();
  });

  it("exposes unsupported providers as a recoverable text-entry state", async () => {
    const provider = new WebSpeechTranscriptionProvider(() => null);
    const controller = new TranscriptionController(provider);

    await controller.start("vi");

    expect(controller.getSnapshot()).toMatchObject({ status: "unsupported", error: null });
    controller.replaceTranscript("Có thể nhập câu trả lời.");
    expect(controller.getTranscript()).toBe("Có thể nhập câu trả lời.");
  });

  it("does not restart after an unexpected end or keep stale callbacks after disposal", async () => {
    const { controller, instances } = makeController();
    await controller.start("vi");
    instances[0]?.onend?.();
    expect(controller.getSnapshot().status).toBe("stopped");
    expect(instances[0]?.startCount).toBe(1);

    const staleEnd = instances[0]?.onend;
    await controller.dispose();
    staleEnd?.();
    expect(controller.getSnapshot().status).toBe("idle");
  });

  it("retains the final transcript while replacing it with a manual edit", async () => {
    const { controller, instances } = makeController();
    await controller.start("vi");
    instances[0]?.emit("Xin chào", true);
    controller.replaceTranscript("Xin chào và tôi có năm năm kinh nghiệm.");

    expect(controller.getSnapshot().finalTranscript).toBe("Xin chào và tôi có năm năm kinh nghiệm.");
    expect(controller.getSnapshot().interimTranscript).toBe("");
    await controller.dispose();
  });

  it("preserves recognized text while transcript subscribers close and reopen", async () => {
    const { controller, instances } = makeController();
    const firstSubscription = controller.subscribe(() => undefined);
    await controller.start("vi");
    instances[0]?.emit("Tôi đã điều chỉnh chiến dịch theo dữ liệu.", true);
    firstSubscription();

    const reopenedSubscription = controller.subscribe(() => undefined);
    expect(controller.getTranscript()).toBe("Tôi đã điều chỉnh chiến dịch theo dữ liệu.");
    expect(controller.getSnapshot().finalTranscript).toBe("Tôi đã điều chỉnh chiến dịch theo dữ liệu.");

    reopenedSubscription();
    await controller.dispose();
  });
});
