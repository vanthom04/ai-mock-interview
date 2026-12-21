import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ProfilePage } from "./profile-page";
import { useAuthStore } from "@/features/auth/model/auth-store";
import { useAppStore } from "@/features/app-shell/model/app-store";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@neon/auth/next", () => ({ createAuthClient: vi.fn() }));

const initial = useAuthStore.getState();
const verifiedUser = { id: "user-1", email: "candidate@example.com", displayName: "Candidate", emailVerified: true };

beforeEach(() => {
  navigation.replace.mockReset();
  window.history.replaceState(null, "", "/app/profile");
  useAppStore.setState({ language: "vi" });
  useAuthStore.setState({
    ...initial,
    hydrated: true,
    pending: false,
    user: verifiedUser,
    error: null,
    restoreError: null,
    listLinkedProviders: vi.fn().mockResolvedValue(["credential"]),
    linkGoogle: vi.fn().mockResolvedValue(undefined),
  });
});
afterEach(cleanup);

describe("ProfilePage Google account linking", () => {
  it("loads linked accounts from backend and triggers linkGoogle for a verified user", async () => {
    const linkGoogle = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ linkGoogle });
    render(<ProfilePage />);
    const button = await screen.findByRole("button", { name: "Liên kết tài khoản Google" });
    await userEvent.click(button);
    await waitFor(() => expect(linkGoogle).toHaveBeenCalledWith("/app/profile"));
  });

  it("shows connected badge when Google is already linked", async () => {
    useAuthStore.setState({ listLinkedProviders: vi.fn().mockResolvedValue(["credential", "google"]) });
    render(<ProfilePage />);
    expect(await screen.findByText("Đã liên kết")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Liên kết tài khoản Google" })).not.toBeInTheDocument();
  });

  it("blocks Google linking when email is not verified", async () => {
    useAuthStore.setState({ user: { ...verifiedUser, emailVerified: false } });
    render(<ProfilePage />);
    expect(await screen.findByText(/Cần xác minh email/)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Liên kết tài khoản Google" })).not.toBeInTheDocument();
  });

  it("maps linkError callback codes and ignores user cancellation", async () => {
    window.history.replaceState(null, "", "/app/profile?linkError=1&error=account_already_linked_to_different_user");
    const { unmount } = render(<ProfilePage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("đã được liên kết với người dùng khác");
    unmount();

    window.history.replaceState(null, "", "/app/profile?linkError=1&error=email_doesn't_match");
    const second = render(<ProfilePage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("không khớp với email tài khoản hiện tại");
    second.unmount();

    window.history.replaceState(null, "", "/app/profile?linkError=1&error=access_denied");
    render(<ProfilePage />);
    await screen.findByRole("button", { name: "Liên kết tài khoản Google" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
