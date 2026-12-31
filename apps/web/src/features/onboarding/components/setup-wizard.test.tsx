import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SetupWizard } from "./setup-wizard";
import { useAppStore } from "@/features/app-shell/model/app-store";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { defaultInterviewConfig } from "@/features/interview-session/domain/models";
import { messages } from "@/shared/i18n/messages";

const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const api = vi.hoisted(() => ({
  getUserProfile: vi.fn(),
  upsertUserProfile: vi.fn(),
  listCvs: vi.fn(),
  uploadCv: vi.fn(),
  getCv: vi.fn(),
  deleteCv: vi.fn(),
  createJobDescription: vi.fn(),
  createInterview: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("@neon/auth/next", () => ({ createAuthClient: vi.fn() }));
vi.mock("../services/setup-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/setup-api")>();
  return { ...actual, ...api };
});

const cvId = "11111111-1111-4111-8111-111111111111";
const jdId = "22222222-2222-4222-8222-222222222222";
const interviewId = "33333333-3333-4333-8333-333333333333";

const profile = {
  fullName: "Candidate",
  targetRole: "BACKEND" as const,
  experienceYears: 2,
  createdAt: "2026-12-26T00:00:00.000Z",
  updatedAt: "2026-12-26T00:00:00.000Z",
};

const readyCv = {
  id: cvId,
  originalFileName: "resume.pdf",
  fileType: "PDF" as const,
  fileSizeBytes: 100_000,
  parseStatus: "READY" as const,
  parseErrorCode: null,
  profile: null,
  createdAt: "2026-12-26T00:00:00.000Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  window.scrollTo = vi.fn();
  useAppStore.setState({ language: "vi", config: defaultInterviewConfig, setupStep: 0 });
  useAuthStore.setState({
    user: { id: "user-1", email: "candidate@example.com", displayName: "Candidate", emailVerified: true },
    hydrated: true,
  });
  api.getUserProfile.mockResolvedValue(profile);
  api.listCvs.mockResolvedValue([]);
});
afterEach(cleanup);

describe("SetupWizard (F2)", () => {
  it("shows profile form when GET /users/me/profile returns null and continues setup after save", async () => {
    api.getUserProfile.mockResolvedValueOnce(null);
    api.upsertUserProfile.mockResolvedValueOnce({ ...profile, targetRole: "FRONTEND" });
    render(<SetupWizard />);

    expect(await screen.findByRole("heading", { name: "Hoàn thiện hồ sơ ứng viên" })).toBeVisible();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Frontend" }));
    await user.click(screen.getByRole("button", { name: "Lưu hồ sơ & tiếp tục" }));

    await waitFor(() =>
      expect(api.upsertUserProfile).toHaveBeenCalledWith({
        fullName: "Candidate",
        targetRole: "FRONTEND",
        experienceYears: 0,
      }),
    );
    expect(await screen.findByRole("heading", { name: "Hồ sơ & Vị trí ứng tuyển" })).toBeVisible();
    expect(useAppStore.getState().config.role).toBe("FRONTEND");
  });

  it("shows only Backend, Frontend, and Fullstack roles and displays scan error reason for FAILED CV", async () => {
    api.uploadCv.mockResolvedValueOnce({
      ...readyCv,
      parseStatus: "FAILED",
      parseErrorCode: "UNSUPPORTED_SCAN",
    });
    render(<SetupWizard />);
    expect(await screen.findByRole("button", { name: "Backend" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Frontend" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Fullstack" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /Marketing/i })).not.toBeInTheDocument();

    const user = userEvent.setup();
    const file = new File(["%PDF-1.4"], "scan.pdf", { type: "application/pdf" });
    await user.upload(screen.getByLabelText("Chọn tệp CV"), file);

    expect(await screen.findByRole("alert")).toHaveTextContent("PDF dạng ảnh/scan");
  });

  it("displays the no-content reason for a document without CV data", async () => {
    api.uploadCv.mockResolvedValueOnce({
      ...readyCv,
      parseStatus: "FAILED",
      parseErrorCode: "CV_NO_CONTENT",
    });
    render(<SetupWizard />);
    const user = userEvent.setup();
    const file = new File(["%PDF-1.4"], "invoice.pdf", { type: "application/pdf" });
    await user.upload(await screen.findByLabelText("Chọn tệp CV"), file);

    expect(await screen.findByRole("alert")).toHaveTextContent("Không tìm thấy kỹ năng");
  });

  it("uploads CV, sends optional JD, creates real interview session, and stores interviewId", async () => {
    api.uploadCv.mockResolvedValueOnce(readyCv);
    api.createJobDescription.mockResolvedValueOnce({
      id: jdId,
      title: null,
      summary: { title: "Backend", requiredSkills: ["Node.js"], niceToHave: [], responsibilities: [], seniorityHints: [] },
      createdAt: "2026-12-26T00:00:00.000Z",
    });
    api.createInterview.mockResolvedValueOnce({
      id: interviewId,
      status: "READY",
      version: 1,
      cvId,
      jdId,
      role: "BACKEND",
      level: "JUNIOR",
      interviewType: "MIXED",
      durationMinutes: 30,
      language: "vi",
      storeAudio: false,
      createdAt: "2026-12-26T00:00:00.000Z",
    });

    render(<SetupWizard />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Hồ sơ & Vị trí ứng tuyển" });

    await user.upload(screen.getByLabelText("Chọn tệp CV"), new File(["%PDF-1.4"], "resume.pdf", { type: "application/pdf" }));
    expect(await screen.findAllByText("CV đã phân tích xong")).toBeTruthy();

    await user.type(screen.getByPlaceholderText("Dán nội dung mô tả công việc vào đây…"), "Node.js + PostgreSQL");
    await user.click(screen.getByRole("button", { name: "Tiếp tục" }));
    await user.click(screen.getByRole("button", { name: "Tiếp tục" }));
    await user.click(screen.getByRole("button", { name: "Kiểm tra Micro & Loa" }));

    await waitFor(() => expect(api.createJobDescription).toHaveBeenCalledWith({ rawText: "Node.js + PostgreSQL" }));
    await waitFor(() =>
      expect(api.createInterview).toHaveBeenCalledWith({
        cvId,
        jdId,
        role: "BACKEND",
        level: "JUNIOR",
        interviewType: "MIXED",
        durationMinutes: 30,
        language: "vi",
      }),
    );
    expect(useAppStore.getState().config.interviewId).toBe(interviewId);
    expect(navigation.push).toHaveBeenCalledWith(`/app/interviews/device-check?interviewId=${interviewId}`);
  });

  it("polls GET /api/v1/cvs/:cvId when upload returns PROCESSING until READY", async () => {
    api.uploadCv.mockResolvedValueOnce({ ...readyCv, parseStatus: "PROCESSING" });
    api.getCv.mockResolvedValueOnce(readyCv);
    render(<SetupWizard />);
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Hồ sơ & Vị trí ứng tuyển" });

    await user.upload(screen.getByLabelText("Chọn tệp CV"), new File(["%PDF-1.4"], "resume.pdf", { type: "application/pdf" }));
    expect(await screen.findAllByText("Đang phân tích nội dung CV…")).toBeTruthy();

    await waitFor(() => expect(api.getCv).toHaveBeenCalledWith(cvId, expect.any(AbortSignal)), { timeout: 4_000 });
    expect(await screen.findAllByText("CV đã phân tích xong")).toBeTruthy();
  });

  it("persists a valid interviewId in app-store across reload", () => {
    useAppStore.getState().updateConfig({ interviewId });
    useAppStore.setState({ hydrated: false, config: defaultInterviewConfig });
    useAppStore.getState().hydrate();
    expect(useAppStore.getState().config.interviewId).toBe(interviewId);
  });

  it("has no L8 false privacy claims about CV not being uploaded in either language", () => {
    for (const locale of ["vi", "en"] as const) {
      const allText = Object.values(messages[locale]).join("\n");
      expect(allText).not.toMatch(/CV không tải lên máy chủ|Tệp không được tải lên máy chủ|CV giữ trên thiết bị/i);
      expect(allText).not.toMatch(/CVs are not uploaded|Files are not uploaded to a server|CV files stay on this device/i);
      expect(allText).not.toMatch(/10 MB/);
    }
  });
});
