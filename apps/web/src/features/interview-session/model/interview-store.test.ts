import { beforeEach, describe, expect, it } from "vitest";
import { defaultInterviewConfig } from "../domain/models";
import { useInterviewStore } from "./interview-store";

describe("interview session state machine", () => {
  beforeEach(() => useInterviewStore.getState().clear());

  it("starts with a private, non-capturing microphone state", () => {
    useInterviewStore.getState().start({ ...defaultInterviewConfig, role: "Product Designer" }, "session-1");
    const session = useInterviewStore.getState().session;
    expect(session?.phase).toBe("aiSpeaking");
    expect(session?.micEnabled).toBe(false);
    expect(session?.turns[0]?.speaker).toBe("ai");
  });

  it("accepts an answer only in the user's turn and advances the question", () => {
    useInterviewStore.getState().start({ ...defaultInterviewConfig, role: "Product Designer" }, "session-2");
    expect(useInterviewStore.getState().commitAnswer("early answer")).toBe(false);
    useInterviewStore.getState().setPhase("userSpeaking");
    expect(useInterviewStore.getState().commitAnswer("I aligned the team around a measurable goal.")).toBe(true);
    expect(useInterviewStore.getState().session?.turns.at(-1)?.text).toContain("measurable goal");
    useInterviewStore.getState().setTranscriptOpen(true);
    useInterviewStore.getState().advanceQuestion();
    expect(useInterviewStore.getState().session?.questionIndex).toBe(1);
    expect(useInterviewStore.getState().session?.transcriptOpen).toBe(true);
    expect(useInterviewStore.getState().session?.phase).toBe("aiSpeaking");
  });

  it("keeps a committed transcript answer when the transcript panel is toggled", () => {
    useInterviewStore.getState().start({ ...defaultInterviewConfig, role: "Marketing Specialist" }, "session-transcript");
    useInterviewStore.getState().setPhase("userSpeaking");
    const answer = "I tested two campaign messages and adjusted the budget based on conversion data.";
    expect(useInterviewStore.getState().commitAnswer(answer)).toBe(true);

    useInterviewStore.getState().setTranscriptOpen(true);
    useInterviewStore.getState().setTranscriptOpen(false);
    useInterviewStore.getState().setTranscriptOpen(true);

    expect(useInterviewStore.getState().session?.turns.at(-1)).toMatchObject({ speaker: "user", text: answer });
    expect(useInterviewStore.getState().session?.transcriptOpen).toBe(true);
  });

  it("creates an unscored session summary when the interview ends", () => {
    useInterviewStore.getState().start({ ...defaultInterviewConfig, role: "Analyst" }, "session-3");
    useInterviewStore.getState().tick();
    const summary = useInterviewStore.getState().finish("interrupted");
    expect(summary).toMatchObject({ id: "session-3", role: "Analyst", status: "interrupted", mock: true });
    expect(useInterviewStore.getState().session?.phase).toBe("ended");
  });
});
