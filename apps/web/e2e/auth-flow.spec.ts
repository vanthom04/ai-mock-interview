import { expect, test } from "@playwright/test";
import { installOfflineAuth } from "./auth-fixture";

test.beforeEach(async ({ page }) => installOfflineAuth(page));

test("offline SDK HTTP: registration, reload, logout, protected redirect and sign-in", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Họ và tên").fill("Candidate");
  await page.getByLabel("Email").fill("candidate@example.com");
  await page.locator('input[name="password"]').fill("password123");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Buổi luyện đầu tiên đang chờ bạn" })).toBeVisible();
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/app/history");
  await expect(page).toHaveURL(/\/login\?from=/);
  await page.reload();
  await page.getByLabel("Email").fill("candidate@example.com");
  await page.locator('input[name="password"]').fill("wrong-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: /Email hoặc mật khẩu không đúng|Invalid (credentials|email or password)/ }),
  ).toBeVisible();
  await page.locator('input[name="password"]').fill("password123");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/history$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Lịch sử luyện tập" })).toBeVisible();
});
