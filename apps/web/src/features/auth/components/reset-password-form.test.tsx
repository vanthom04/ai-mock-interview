import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResetPasswordForm } from "./reset-password-form";
import { useAuthStore } from "../model/auth-store";

vi.mock("@neon/auth/next", () => ({ createAuthClient: vi.fn() }));
const initial = useAuthStore.getState();
beforeEach(() => {
  useAuthStore.setState({ ...initial, pending: false });
  window.history.replaceState(null, "", "/reset-password?token=offline-fixture");
});
afterEach(cleanup);

it("consumes the token once in StrictMode, removes it from the URL and submits matching passwords", async () => {
  const resetPassword = vi.fn().mockResolvedValue(undefined);
  useAuthStore.setState({ resetPassword });
  render(
    <StrictMode>
      <ResetPasswordForm />
    </StrictMode>,
  );
  expect(window.location.search).toBe("");
  await userEvent.type(await screen.findByLabelText("Mật khẩu mới"), "new-password123");
  await userEvent.type(screen.getByLabelText("Nhập lại mật khẩu"), "new-password123");
  await userEvent.click(screen.getByRole("button", { name: "Lưu mật khẩu mới" }));
  await waitFor(() =>
    expect(resetPassword).toHaveBeenCalledWith({ token: "offline-fixture", newPassword: "new-password123" }),
  );
  expect(await screen.findByRole("status")).toHaveTextContent("Mật khẩu đã được cập nhật");
  expect(screen.queryByLabelText("Mật khẩu mới")).not.toBeInTheDocument();
});

it.each(["/reset-password", "/reset-password?error=INVALID_TOKEN&token=offline-fixture"])(
  "blocks invalid reset links: %s",
  async (url) => {
    window.history.replaceState(null, "", url);
    render(<ResetPasswordForm />);
    expect(await screen.findByRole("alert")).toHaveTextContent("không hợp lệ");
    expect(screen.queryByRole("button", { name: "Lưu mật khẩu mới" })).not.toBeInTheDocument();
  },
);

it("blocks mismatched passwords and handles an expired/used link without false success", async () => {
  const resetPassword = vi.fn().mockRejectedValue(new Error("Rejected"));
  useAuthStore.setState({ resetPassword });
  render(<ResetPasswordForm />);
  await userEvent.type(await screen.findByLabelText("Mật khẩu mới"), "new-password123");
  await userEvent.type(screen.getByLabelText("Nhập lại mật khẩu"), "different-password");
  await userEvent.click(screen.getByRole("button", { name: "Lưu mật khẩu mới" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Passwords must match");
  expect(resetPassword).not.toHaveBeenCalled();
  await userEvent.clear(screen.getByLabelText("Nhập lại mật khẩu"));
  await userEvent.type(screen.getByLabelText("Nhập lại mật khẩu"), "new-password123");
  await userEvent.click(screen.getByRole("button", { name: "Lưu mật khẩu mới" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Không thể đặt lại mật khẩu");
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
