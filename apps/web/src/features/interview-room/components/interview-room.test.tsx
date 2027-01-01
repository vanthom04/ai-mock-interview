import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { InterviewState } from "@mock-interview/contracts";
import { InterviewRoom } from "./interview-room";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useInterviewStore } from "@/features/interview-session/model/interview-store";
import { defaultInterviewConfig } from "@/features/interview-session/domain/models";
import { ApiError } from "@/shared/api/api-client";

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const api = vi.hoisted(() => ({
  restoreInterview: vi.fn(),
  startInterview: vi.fn(),
  answerTurn: vi.fn(),
  finishInterview: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  useParams: () => ({ id: interviewId }),
  usePathname: () => `/app/interviews/${interviewId}/live`,
}));
vi.mock("@neon/auth/next", () => ({ createAuthClient: vi.fn() }));
vi.mock("@/features/interview-session/services/interview-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/interview-session/services/interview-api")>();
  return { ...actual, ...api };
});

const interviewId = "33333333-3333-4333-8333-333333333333";

const makeInterview = (overrides: Partial<InterviewState> = {}): InterviewState => {
  const now = Date.now();
  return {
    id: interviewId,
    status: "IN_PROGRESS",
    role: "BACKEND",
    level: "JUNIOR",
    interviewType: "MIXED",
    durationMinutes: 30,
    maxQuestions: 8,
    language: "vi",
    startedAt: new Date(now - 60_000).toISOString(),
    endsAt: new Date(now + 29 * 60_000).toISOString(),
    endedAt: null,
    endReason: null,
    turns: [
      {
        id: "turn-1",
        sequenceNo: 1,
        mainQuestionNo: 1,
        kind: "MAIN",
        status: "AWAITING_ANSWER",
        questionText: "Hãy mô tả kiến trúc API bạn từng xây dựng.",
        answerText: null,
        askedAt: new Date(now - 59_000).toISOString(),
        answeredAt: null,
      },
    ],
    ...overrides,
  };
};

beforeEach(() => {
  vi.resetAllMocks();
  useAppStore.setState({ language: "vi", config: defaultInterviewConfig, sessions: [] });
  useAuthStore.setState({
    user: { id: "user-1", email: "candidate@example.com", displayName: "Candidate", emailVerified: true },
    hydrated: true,
  });
  useInterviewStore.getState().clear();
});

afterEach(() => {
  cleanup();
});

describe("InterviewRoom (F3)", () => {
  it("calls restoreInterview then startInterview when session is READY", async () => {
    const readyState = makeInterview({ status: "READY", startedAt: null, endsAt: null, turns: [] });
    const startedState = makeInterview();
    api.restoreInterview.mockResolvedValueOnce(readyState);
    api.startInterview.mockResolvedValueOnce(startedState);

    render(<InterviewRoom />);

    expect(await screen.findByText("Hãy mô tả kiến trúc API bạn từng xây dựng.")).toBeVisible();
    expect(api.restoreInterview).toHaveBeenCalledWith(interviewId, expect.any(AbortSignal));
    expect(api.startInterview).toHaveBeenCalledWith(interviewId, expect.any(AbortSignal));
  });

  it("restores an IN_PROGRESS session on reload without calling startInterview", async () => {
    const inProgress = makeInterview({
      turns: [
        {
          id: "turn-1",
          sequenceNo: 1,
          mainQuestionNo: 1,
          kind: "MAIN",
          status: "ANSWERED",
          questionText: "Câu hỏi 1",
          answerText: "Câu trả lời đã lưu từ trước",
          askedAt: new Date().toISOString(),
          answeredAt: new Date().toISOString(),
        },
        {
          id: "turn-2",
          sequenceNo: 2,
          mainQuestionNo: 2,
          kind: "MAIN",
          status: "AWAITING_ANSWER",
          questionText: "Câu hỏi số 2 sau khi tải lại trang.",
          answerText: null,
          askedAt: new Date().toISOString(),
          answeredAt: null,
        },
      ],
    });
    api.restoreInterview.mockResolvedValueOnce(inProgress);

    render(<InterviewRoom />);

    expect(await screen.findByText("Câu hỏi số 2 sau khi tải lại trang.")).toBeVisible();
    expect(api.startInterview).not.toHaveBeenCalled();
  });

  it("submits answer via answerTurn and preserves draft on 409 SESSION_INVALID_STATE", async () => {
    const initial = makeInterview();
    api.restoreInterview.mockResolvedValueOnce(initial);
    api.answerTurn.mockRejectedValueOnce(new ApiError(409, "Conflict", "SESSION_INVALID_STATE"));
    api.restoreInterview.mockResolvedValueOnce(initial);

    render(<InterviewRoom />);
    await screen.findByText("Hãy mô tả kiến trúc API bạn từng xây dựng.");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Bắt đầu trả lời" }));
    const textarea = screen.getByLabelText("Câu trả lời của bạn");
    await user.type(textarea, "Tôi dùng Fastify với Drizzle.{Enter}Và Postgres.");
    expect(textarea).toHaveValue("Tôi dùng Fastify với Drizzle.\nVà Postgres.");
    await user.click(screen.getAllByRole("button", { name: "Hoàn tất câu trả lời" })[0]!);

    expect(await screen.findByRole("alert")).toHaveTextContent("Trạng thái phiên phỏng vấn đã thay đổi");
    expect(api.answerTurn).toHaveBeenCalledWith(
      interviewId,
      "turn-1",
      "Tôi dùng Fastify với Drizzle.\nVà Postgres.",
      expect.anything(),
    );
    expect(screen.getByLabelText("Câu trả lời của bạn")).toHaveValue("Tôi dùng Fastify với Drizzle.\nVà Postgres.");
  });

  it("shows missing-question recovery button when IN_PROGRESS has no awaiting turn", async () => {
    const missingNext = makeInterview({
      turns: [
        {
          id: "turn-1",
          sequenceNo: 1,
          mainQuestionNo: 1,
          kind: "MAIN",
          status: "ANSWERED",
          questionText: "Câu hỏi 1",
          answerText: "Đã trả lời",
          askedAt: new Date().toISOString(),
          answeredAt: new Date().toISOString(),
        },
      ],
    });
    const recovered = makeInterview({
      turns: [
        ...missingNext.turns,
        {
          id: "turn-2",
          sequenceNo: 2,
          mainQuestionNo: 2,
          kind: "MAIN",
          status: "AWAITING_ANSWER",
          questionText: "Câu hỏi kế tiếp đã được khôi phục.",
          answerText: null,
          askedAt: new Date().toISOString(),
          answeredAt: null,
        },
      ],
    });
    api.restoreInterview.mockResolvedValueOnce(missingNext).mockResolvedValueOnce(recovered);

    render(<InterviewRoom />);
    const retryBtn = await screen.findByRole("button", { name: "Tải câu hỏi kế tiếp" });
    const user = userEvent.setup();
    await user.click(retryBtn);

    expect(await screen.findByText("Câu hỏi kế tiếp đã được khôi phục.")).toBeVisible();
    expect(api.restoreInterview).toHaveBeenCalledTimes(2);
  });

  it("auto-submits non-empty draft once when endsAt expires without calling finishInterview", async () => {
    const now = Date.now();
    const expiring = makeInterview({
      startedAt: new Date(now - 29 * 60_000).toISOString(),
      endsAt: new Date(now + 400).toISOString(),
    });
    const completed = makeInterview({
      status: "COMPLETING",
      endedAt: new Date(now + 500).toISOString(),
      endReason: "TIME_LIMIT",
    });
    api.restoreInterview.mockResolvedValueOnce(expiring);
    api.answerTurn.mockResolvedValueOnce(completed);

    render(<InterviewRoom />);
    await screen.findByText("Hãy mô tả kiến trúc API bạn từng xây dựng.");

    useInterviewStore.getState().setPartialAnswer("Nội dung đang gõ khi hết giờ");

    await waitFor(
      () => {
        expect(api.answerTurn).toHaveBeenCalledTimes(1);
        expect(api.answerTurn).toHaveBeenCalledWith(
          interviewId,
          "turn-1",
          "Nội dung đang gõ khi hết giờ",
          expect.anything(),
        );
      },
      { timeout: 3000 },
    );
    expect(api.finishInterview).not.toHaveBeenCalled();
    expect(navigation.replace).toHaveBeenCalledWith(`/app/interviews/${interviewId}/completed`);
  });

  it("calls finishInterview only when user confirms ending the session", async () => {
    const active = makeInterview();
    const completed = makeInterview({
      status: "COMPLETING",
      endedAt: new Date().toISOString(),
      endReason: "USER_STOPPED",
    });
    api.restoreInterview.mockResolvedValueOnce(active);
    api.finishInterview.mockResolvedValueOnce(completed);

    render(<InterviewRoom />);
    await screen.findByText("Hãy mô tả kiến trúc API bạn từng xây dựng.");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Kết thúc buổi luyện" }));
    await user.click(screen.getByRole("button", { name: "Kết thúc & xem báo cáo" }));

    await waitFor(() => {
      expect(api.finishInterview).toHaveBeenCalledWith(interviewId, expect.any(AbortSignal));
      expect(navigation.replace).toHaveBeenCalledWith(`/app/interviews/${interviewId}/completed`);
    });
  });

  it("calls finishInterview and navigates to /app when user clicks Save & leave", async () => {
    const active = makeInterview();
    const completed = makeInterview({
      status: "COMPLETING",
      endedAt: new Date().toISOString(),
      endReason: "USER_STOPPED",
    });
    api.restoreInterview.mockResolvedValueOnce(active);
    api.finishInterview.mockResolvedValueOnce(completed);

    render(<InterviewRoom />);
    await screen.findByText("Hãy mô tả kiến trúc API bạn từng xây dựng.");

    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: "Tổng quan" }));
    await user.click(screen.getByRole("button", { name: "Lưu và rời phòng" }));

    await waitFor(() => {
      expect(api.finishInterview).toHaveBeenCalledWith(interviewId, expect.any(AbortSignal));
      expect(navigation.replace).toHaveBeenCalledWith("/app");
    });
  });
});
