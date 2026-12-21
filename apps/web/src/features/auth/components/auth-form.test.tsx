import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthError } from "../domain/auth-repository";
import { AuthForm } from "./auth-form";
import { AuthGuard } from "@/features/app-shell/components/auth-guard";
import { useAuthStore } from "../model/auth-store";
import { useAppStore } from "@/features/app-shell/model/app-store";
import AuthCallbackPage from "@/app/auth/callback/page";

const navigation = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation, usePathname: () => "/app/history", useSearchParams: () => new URLSearchParams(window.location.search) }));
vi.mock("@neon/auth/next", () => ({ createAuthClient: vi.fn() }));

const initial = useAuthStore.getState();
const account = { id: "user-1", email: "candidate@example.com", displayName: "Candidate" };

beforeEach(() => {
  navigation.replace.mockReset();
  window.history.replaceState(null, "", "/login");
  useAppStore.setState({ language: "vi" });
  useAuthStore.setState({ ...initial, hydrated: true, pending: false, user: null, error: null, restoreError: null });
});
afterEach(cleanup);

async function fillCredentials() {
  const interaction = userEvent.setup();
  await interaction.type(screen.getByLabelText("Email"), account.email);
  await interaction.type(screen.getByLabelText("Mật khẩu", { exact: true }), "password123");
  return interaction;
}

describe("auth form flows (offline)", () => {
  it("offers Google and displays provider errors without a false signed-in redirect", async () => {
    const google = vi.fn().mockRejectedValueOnce(new Error("Unavailable"));
    useAuthStore.setState({ signInWithGoogle: google });
    render(<AuthForm mode="signIn" />);
    await userEvent.click(screen.getByRole("button", { name: "Tiếp tục với Google" }));
    expect(google).toHaveBeenCalledWith("/app");
    expect(await screen.findByRole("alert")).toHaveTextContent("Google chưa hoàn tất");
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("shows a neutral reset-request confirmation only after the service succeeds", async () => {
    const recover = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ recover });
    render(<AuthForm mode="forgot" />);
    await userEvent.type(screen.getByLabelText("Email"), account.email);
    await userEvent.click(screen.getByRole("button", { name: "Gửi hướng dẫn khôi phục" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Nếu email này có tài khoản");
    expect(recover).toHaveBeenCalledWith({ email: account.email });
  });

  it("submits sign-in and navigates back to the protected route", async () => {
    const signIn = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ signIn });
    window.history.replaceState(null, "", "/login?from=%2Fapp%2Fhistory");
    render(<AuthForm mode="signIn" />);
    const interaction = await fillCredentials();
    await interaction.click(screen.getByRole("button", { name: "Đăng nhập" }));
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/app/history"));
    expect(signIn).toHaveBeenCalledWith({ email: account.email, password: "password123" });
  });

  it("localizes INVALID_EMAIL_OR_PASSWORD with a neutral sign-up hint", async () => {
    useAuthStore.setState({
      signIn: vi.fn().mockRejectedValue(new AuthError("Invalid email or password", "INVALID_EMAIL_OR_PASSWORD", 401)),
    });
    render(<AuthForm mode="signIn" />);
    const interaction = await fillCredentials();
    await interaction.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email hoặc mật khẩu không đúng");
  });

  it("shows a failed sign-in and does not navigate", async () => {
    useAuthStore.setState({ signIn: vi.fn().mockRejectedValue(new Error("Invalid credentials")) });
    render(<AuthForm mode="signIn" />);
    const interaction = await fillCredentials();
    await interaction.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid credentials");
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("navigates after registration only when the SDK created a session", async () => {
    const register = vi.fn(async () => {
      useAuthStore.setState({ user: account });
    });
    useAuthStore.setState({ register });
    render(<AuthForm mode="register" />);
    const interaction = await fillCredentials();
    await interaction.type(screen.getByLabelText("Họ và tên"), account.displayName);
    await interaction.click(screen.getByRole("button", { name: "Tạo tài khoản" }));
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/app"));
    expect(register).toHaveBeenCalledWith({ email: account.email, password: "password123", displayName: "Candidate" });
  });

  it("shows the account-created notice without entering the app when there is no session", async () => {
    useAuthStore.setState({ register: vi.fn().mockResolvedValue(undefined) });
    render(<AuthForm mode="register" />);
    const interaction = await fillCredentials();
    await interaction.type(screen.getByLabelText("Họ và tên"), account.displayName);
    await interaction.click(screen.getByRole("button", { name: "Tạo tài khoản" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Tài khoản đã được tạo");
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("shows registration failures without a success notice", async () => {
    useAuthStore.setState({ register: vi.fn().mockRejectedValue(new Error("Email already registered")) });
    render(<AuthForm mode="register" />);
    const interaction = await fillCredentials();
    await interaction.type(screen.getByLabelText("Họ và tên"), account.displayName);
    await interaction.click(screen.getByRole("button", { name: "Tạo tài khoản" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email already registered");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("disables submission during a pending auth request", () => {
    useAuthStore.setState({ pending: true });
    render(<AuthForm mode="signIn" />);
    expect(screen.getByRole("button", { name: "Đăng nhập" })).toBeDisabled();
  });

  it("submits OTP after registration and enters the app when a session is returned", async () => {
    const verifyEmailOtp = vi.fn().mockResolvedValue(account);
    useAuthStore.setState({ register: vi.fn().mockResolvedValue(undefined), verifyEmailOtp });
    render(<AuthForm mode="register" />);
    const interaction = await fillCredentials();
    await interaction.type(screen.getByLabelText("Họ và tên"), account.displayName);
    await interaction.click(screen.getByRole("button", { name: "Tạo tài khoản" }));
    expect(await screen.findByLabelText("Mã xác minh (OTP)")).toBeVisible();
    expect(screen.getByRole("button", { name: /Gửi lại sau 60s/ })).toBeDisabled();
    await interaction.type(screen.getByLabelText("Mã xác minh (OTP)"), "123456");
    await interaction.click(screen.getByRole("button", { name: "Xác minh email" }));
    await waitFor(() => expect(verifyEmailOtp).toHaveBeenCalledWith({ email: account.email, otp: "123456" }));
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/app"));
  });

  it("opens OTP verification from login when sign-in reports EMAIL_NOT_VERIFIED and allows resend", async () => {
    const signIn = vi.fn().mockRejectedValue(new AuthError("Email not verified", "EMAIL_NOT_VERIFIED"));
    const resendVerificationOtp = vi.fn().mockResolvedValue(undefined);
    const verifyEmailOtp = vi.fn().mockResolvedValue(null);
    useAuthStore.setState({ signIn, resendVerificationOtp, verifyEmailOtp });
    render(<AuthForm mode="signIn" />);
    const interaction = await fillCredentials();
    await interaction.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByLabelText("Mã xác minh (OTP)")).toBeVisible();
    await interaction.click(screen.getByRole("button", { name: "Gửi lại mã" }));
    await waitFor(() => expect(resendVerificationOtp).toHaveBeenCalledWith({ email: account.email }));
    await interaction.type(screen.getByLabelText("Mã xác minh (OTP)"), "654321");
    await interaction.click(screen.getByRole("button", { name: "Xác minh email" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Email đã được xác minh");
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("opens OTP verification from login when sign-in reports Email verification required", async () => {
    const signIn = vi.fn().mockRejectedValue(new AuthError("Email verification required", "auth/unknown", 403));
    useAuthStore.setState({ signIn });
    render(<AuthForm mode="signIn" />);
    const interaction = await fillCredentials();
    await interaction.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByLabelText("Mã xác minh (OTP)")).toBeVisible();
    expect(screen.getByRole("button", { name: "Gửi lại mã" })).toBeEnabled();
  });

  it("shows a neutral message for account_not_linked and ignores cancelled OAuth", () => {
    window.history.replaceState(null, "", "/login?oauthError=1&error=account_not_linked");
    const { unmount } = render(<AuthForm mode="signIn" />);
    expect(screen.getByRole("alert")).toHaveTextContent("phương thức đăng nhập khác");
    unmount();

    window.history.replaceState(null, "", "/login?oauthError=1&error=access_denied");
    render(<AuthForm mode="signIn" />);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("session guard (offline)", () => {
  it("routes a restored OAuth account to a safe app path", async () => {
    window.history.replaceState(null, "", "/auth/callback?from=https://outside.invalid");
    useAuthStore.setState({ user: account });
    render(<AuthCallbackPage />);
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/app"));
  });

  it("returns an OAuth callback without a session to the login error state", async () => {
    render(<AuthCallbackPage />);
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/login?oauthError=1"));
  });
  it("waits for SDK restoration before showing protected content", () => {
    useAuthStore.setState({ hydrated: false });
    render(
      <AuthGuard>
        <p>Protected content</p>
      </AuthGuard>,
    );
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it("shows protected content for a restored account", () => {
    useAuthStore.setState({ user: account });
    render(
      <AuthGuard>
        <p>Protected content</p>
      </AuthGuard>,
    );
    expect(screen.getByText("Protected content")).toBeInTheDocument();
  });

  it("redirects signed-out/expired sessions to login with a return path", async () => {
    render(
      <AuthGuard>
        <p>Protected content</p>
      </AuthGuard>,
    );
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/login?from=%2Fapp%2Fhistory"));
    expect(screen.queryByText("Protected content")).not.toBeInTheDocument();
  });

  it("offers retry after a restore outage without an incorrect signed-out redirect", async () => {
    const hydrate = vi.fn().mockResolvedValue(undefined);
    useAuthStore.setState({ restoreError: "Temporary outage", hydrate });
    render(
      <AuthGuard>
        <p>Protected content</p>
      </AuthGuard>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Temporary outage");
    await userEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(hydrate).toHaveBeenCalledOnce();
    expect(navigation.replace).not.toHaveBeenCalled();
  });
});
