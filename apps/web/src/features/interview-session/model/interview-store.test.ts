import { beforeEach, describe, expect, it } from "vitest";
import type { InterviewState } from "@mock-interview/contracts";
import { computeElapsedSeconds, computeRemainingSeconds, mapServerTurns } from "../domain/models";
import { useInterviewStore } from "./interview-store";

const makeServerState = (overrides: Partial<InterviewState> = {}): InterviewState => ({
  id: "session-1",
  status: "IN_PROGRESS",
  role: "FRONTEND",
  level: "JUNIOR",
  interviewType: "MIXED",
  durationMinutes: 30,
  maxQuestions: 8,
  language: "vi",
  startedAt: "2026-01-01T10:00:00.000Z",
  endsAt: "2026-01-01T10:30:00.000Z",
  endedAt: null,
  endReason: null,
  turns: [
    {
      id: "turn-1",
      sequenceNo: 1,
      mainQuestionNo: 1,
      kind: "MAIN",
      status: "AWAITING_ANSWER",
      questionText: "Hãy mô tả một dự án Frontend gần đây của bạn.",
      answerText: null,
      askedAt: "2026-01-01T10:00:01.000Z",
      answeredAt: null,
    },
  ],
  ...overrides,
});

describe("interview session store", () => {
  beforeEach(() => useInterviewStore.getState().clear());

  it("syncs server state with a private, non-capturing microphone state", () => {
    const serverState = makeServerState();
    useInterviewStore.getState().syncFromServer(serverState);
    const session = useInterviewStore.getState().session;
    expect(session?.phase).toBe("awaitingUser");
    expect(session?.micEnabled).toBe(false);
    expect(session?.activeTurnId).toBe("turn-1");
    expect(session?.turns).toHaveLength(1);
    expect(session?.turns[0]?.speaker).toBe("ai");
    expect(session?.turns[0]?.text).toBe("Hãy mô tả một dự án Frontend gần đây của bạn.");
  });

  it("maps answered and awaiting turns into transcript entries in order", () => {
    const turns = mapServerTurns(
      makeServerState({
        turns: [
          {
            id: "turn-1",
            sequenceNo: 1,
            mainQuestionNo: 1,
            kind: "MAIN",
            status: "ANSWERED",
            questionText: "Câu hỏi 1",
            answerText: "Câu trả lời 1",
            askedAt: "2026-01-01T10:00:01.000Z",
            answeredAt: "2026-01-01T10:02:00.000Z",
          },
          {
            id: "turn-2",
            sequenceNo: 2,
            mainQuestionNo: 2,
            kind: "MAIN",
            status: "AWAITING_ANSWER",
            questionText: "Câu hỏi 2",
            answerText: null,
            askedAt: "2026-01-01T10:02:05.000Z",
            answeredAt: null,
          },
        ],
      }),
    );

    expect(turns).toHaveLength(3);
    expect(turns[0]).toMatchObject({ speaker: "ai", text: "Câu hỏi 1" });
    expect(turns[1]).toMatchObject({ speaker: "user", text: "Câu trả lời 1" });
    expect(turns[2]).toMatchObject({ speaker: "ai", text: "Câu hỏi 2" });
  });

  it("preserves UI preferences and draft when syncing the same turn", () => {
    useInterviewStore.getState().syncFromServer(makeServerState());
    useInterviewStore.getState().setTranscriptOpen(true);
    useInterviewStore.getState().setPartialAnswer("Bản nháp đang gõ");

    useInterviewStore.getState().syncFromServer(makeServerState(), { keepDraft: true });
    expect(useInterviewStore.getState().session?.transcriptOpen).toBe(true);
    expect(useInterviewStore.getState().session?.partialAnswer).toBe("Bản nháp đang gõ");
  });

  it("clears draft when advancing to a new active turn", () => {
    useInterviewStore.getState().syncFromServer(makeServerState());
    useInterviewStore.getState().setPartialAnswer("Câu trả lời 1");

    useInterviewStore.getState().syncFromServer(
      makeServerState({
        turns: [
          {
            id: "turn-1",
            sequenceNo: 1,
            mainQuestionNo: 1,
            kind: "MAIN",
            status: "ANSWERED",
            questionText: "Câu hỏi 1",
            answerText: "Câu trả lời 1",
            askedAt: "2026-01-01T10:00:01.000Z",
            answeredAt: "2026-01-01T10:03:00.000Z",
          },
          {
            id: "turn-2",
            sequenceNo: 2,
            mainQuestionNo: 2,
            kind: "MAIN",
            status: "AWAITING_ANSWER",
            questionText: "Câu hỏi 2",
            answerText: null,
            askedAt: "2026-01-01T10:03:05.000Z",
            answeredAt: null,
          },
        ],
      }),
    );

    expect(useInterviewStore.getState().session?.activeTurnId).toBe("turn-2");
    expect(useInterviewStore.getState().session?.partialAnswer).toBe("");
    expect(useInterviewStore.getState().session?.turns).toHaveLength(3);
  });

  it("computes elapsed and remaining seconds from startedAt and endsAt", () => {
    const now = Date.parse("2026-01-01T10:12:30.000Z");
    expect(computeElapsedSeconds("2026-01-01T10:00:00.000Z", null, now)).toBe(750);
    expect(computeRemainingSeconds("2026-01-01T10:30:00.000Z", 30, now)).toBe(1050);
    expect(computeRemainingSeconds("2026-01-01T10:10:00.000Z", 30, now)).toBe(0);
  });

  it("creates a session summary when requested", () => {
    useInterviewStore.getState().syncFromServer(makeServerState({ id: "session-3", role: "FULLSTACK" }));
    const summary = useInterviewStore.getState().toSummary("interrupted");
    expect(summary).toMatchObject({ id: "session-3", role: "FULLSTACK", status: "interrupted", mock: true });
  });
});
