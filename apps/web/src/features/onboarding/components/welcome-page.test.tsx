import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { WelcomePage } from "./welcome-page";
import { Brand } from "@/shared/components/brand";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useAppStore } from "@/features/app-shell/model/app-store";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("@neon/auth/next", () => ({ createAuthClient: vi.fn() }));

const account = { id: "user-1", email: "candidate@example.com", displayName: "Candidate", emailVerified: true };

beforeEach(() => {
  navigation.replace.mockReset();
  useAppStore.setState({ language: "vi" });
  useAuthStore.setState({ user: null, hydrated: true });
});
afterEach(cleanup);

describe("WelcomePage and Brand navigation", () => {
  it("links Brand to / when signed out and to /app when signed in", () => {
    const { rerender } = render(<Brand />);
    expect(screen.getByRole("link", { name: "InterviewLab" })).toHaveAttribute("href", "/");

    useAuthStore.setState({ user: account, hydrated: true });
    rerender(<Brand />);
    expect(screen.getByRole("link", { name: "InterviewLab" })).toHaveAttribute("href", "/app");
  });

  it("redirects WelcomePage to /app when already signed in", async () => {
    useAuthStore.setState({ user: account, hydrated: true });
    render(<WelcomePage />);
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/app"));
  });

  it("renders WelcomePage normally when signed out", () => {
    render(<WelcomePage />);
    expect(screen.getByRole("link", { name: "Bắt đầu ngay" })).toHaveAttribute("href", "/login?from=%2Fapp");
    expect(navigation.replace).not.toHaveBeenCalled();
  });
});
