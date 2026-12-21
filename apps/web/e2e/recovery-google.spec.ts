import { expect, test } from "@playwright/test";
import { installOfflineAuth } from "./auth-fixture";

test.beforeEach(async ({ page }) => installOfflineAuth(page));

test("offline recovery: request, reset, reject reused link and sign in with the new password", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("candidate@example.com");
  await page.getByRole("button", { name: "Gửi hướng dẫn khôi phục" }).click();
  await expect(page.getByRole("status")).toContainText("Nếu email này có tài khoản");
  await page.goto("/reset-password?token=offline-reset-fixture");
  await expect(page).toHaveURL(/\/reset-password$/);
  await page.getByLabel("Mật khẩu mới", { exact: true }).fill("new-password123");
  await page.getByLabel("Nhập lại mật khẩu").fill("new-password123");
  await page.getByRole("button", { name: "Lưu mật khẩu mới" }).click();
  await expect(page.getByRole("status")).toContainText("Mật khẩu đã được cập nhật");
  await page.goto("/reset-password?token=offline-reset-fixture");
  await page.getByLabel("Mật khẩu mới", { exact: true }).fill("another-password123");
  await page.getByLabel("Nhập lại mật khẩu").fill("another-password123");
  await page.getByRole("button", { name: "Lưu mật khẩu mới" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Không thể đặt lại mật khẩu" })).toBeVisible();
  await page.getByRole("link", { name: "Đăng nhập", exact: true }).click();
  await page.getByLabel("Email").fill("candidate@example.com");
  await page.locator('input[name="password"]').fill("new-password123");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
});

test("offline Google SDK redirect, verifier exchange, reload and cancelled OAuth", async ({ page }) => {
  await page.goto("/login?from=%2Fapp%2Fhistory");
  await page.getByRole("button", { name: "Tiếp tục với Google" }).click();
  await expect(page).toHaveURL(/\/app\/history$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Lịch sử luyện tập" })).toBeVisible();
  await page.goto("/login?oauthError=1");
  await expect(page.getByRole("alert").filter({ hasText: "Google chưa hoàn tất" })).toBeVisible();
});
