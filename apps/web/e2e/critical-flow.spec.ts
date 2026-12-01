import { expect, test } from "@playwright/test";

test("candidate can sign in, configure and finish an interview", async ({ page }) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Trợ lý phỏng vấn đồng hành/ })).toBeVisible();
  await page.getByRole("link", { name: "Bắt đầu ngay" }).click();
  await page.getByLabel("Email").fill("candidate@example.com");
  await page.locator('input[name="password"]').fill("practice123");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Buổi luyện đầu tiên đang chờ bạn" })).toBeVisible();
  await expect(page.locator("main").getByText(/demo|mô phỏng/i)).toHaveCount(0);
  for (const width of [360, 768, 1023]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Tổng quan", exact: true })).toHaveCount(0);
  }
  await page.setViewportSize({ width: 1024, height: 900 });
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Bắt đầu buổi luyện" }).first().click();

  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const size = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(size.scrollWidth, `setup overflow at ${width}px`).toBeLessThanOrEqual(size.clientWidth);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByLabel("Vị trí ứng tuyển mục tiêu").fill("Product Designer");
  await page.getByLabel("Chọn tệp CV").setInputFiles({ name: "resume.txt", mimeType: "text/plain", buffer: Buffer.from("not a CV") });
  await expect(page.getByRole("alert").filter({ hasText: "Chọn tệp PDF hoặc DOCX nhỏ hơn 10 MB." })).toBeVisible();
  await page.getByLabel("Chọn tệp CV").setInputFiles({ name: "profile.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 demo") });
  await expect(page.getByText("Tệp đã sẵn sàng").first()).toBeVisible();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("button", { name: "Kiểm tra Micro & Loa" }).click();
  await expect(page.getByRole("heading", { name: "Kiểm tra Micro & Loa" })).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Microphone & Speaker Check" })).toBeVisible();
  await page.getByRole("button", { name: "Tiếng Việt" }).click();
  await expect(page.getByRole("heading", { name: "Kiểm tra Micro & Loa" })).toBeVisible();

  await page.getByRole("button", { name: "Kiểm tra micro" }).click();
  await expect(page.getByRole("button", { name: "Hủy" })).toBeVisible({ timeout: 1_500 });
  await expect(page.getByText("Micro hoạt động")).toBeVisible({ timeout: 8_000 });
  await page.getByRole("button", { name: "Phát âm thanh thử" }).click();
  await expect(page.getByText("Âm thanh đã phát")).toBeVisible();
  await page.getByRole("button", { name: "Vào phòng phỏng vấn" }).click();
  await expect(page).toHaveURL(/\/live$/);
  await expect(page.getByText("AI đang nói").first()).toBeVisible();
  await expect(page.getByText("Đến lượt bạn")).toBeVisible({ timeout: 6_000 });
  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const size = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(size.scrollWidth, `interview overflow at ${width}px`).toBeLessThanOrEqual(size.clientWidth);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "test-results/interview-room-desktop.png", fullPage: true });

  await page.getByRole("button", { name: "Bắt đầu trả lời" }).click();
  await page.getByLabel("Câu trả lời của bạn").fill("Tôi làm rõ mục tiêu, phối hợp với nhóm và theo dõi kết quả.");
  await page.getByRole("button", { name: "Hoàn tất câu trả lời" }).first().click();
  await page.getByRole("button", { name: "Bản ghi" }).click();
  await expect(page.getByText("Tôi làm rõ mục tiêu, phối hợp với nhóm và theo dõi kết quả.", {exact:true})).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/interview-transcript-desktop.png", fullPage: true });
  await page.getByRole("button", { name: "Đóng bản ghi" }).click();

  await page.getByRole("button", { name: "Kết thúc buổi luyện" }).click();
  const endDialog = page.getByRole("dialog");
  const continueButton = page.getByRole("button", { name: "Tiếp tục buổi luyện" });
  await expect(endDialog.getByRole("heading", { name: "Kết thúc buổi luyện?" })).toBeVisible();
  await expect(endDialog.getByText("Kết thúc để xem báo cáo chưa có điểm.")).toBeVisible();
  await expect(endDialog.getByRole("button", { name: "Kết thúc & xem báo cáo" })).toBeVisible();
  await expect(endDialog.getByRole("button", { name: "Lưu và rời phòng" })).toHaveCount(0);
  await expect(endDialog).toHaveCSS("opacity", "1");
  await expect(continueButton).toBeFocused();
  await page.screenshot({ path: "test-results/interview-end-dialog-desktop.png" });
  await page.keyboard.press("Shift+Tab");
  await expect(endDialog.getByRole("button", { name: "Đóng" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(continueButton).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  const dialogBounds = await endDialog.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight };
  });
  expect(dialogBounds.x).toBeGreaterThanOrEqual(0);
  expect(dialogBounds.x + dialogBounds.width).toBeLessThanOrEqual(dialogBounds.viewportWidth);
  expect(dialogBounds.y).toBeGreaterThanOrEqual(0);
  expect(dialogBounds.y + dialogBounds.height).toBeLessThanOrEqual(dialogBounds.viewportHeight);
  const modalSize = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  expect(modalSize.scrollWidth, "exit dialog overflow at 390px").toBeLessThanOrEqual(modalSize.clientWidth);
  await page.screenshot({ path: "test-results/interview-end-dialog-mobile.png" });
  await page.keyboard.press("Escape");
  await expect(endDialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Kết thúc buổi luyện" })).toBeFocused();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Kết thúc buổi luyện" }).click();
  await page.getByRole("button", { name: "Kết thúc & xem báo cáo" }).click();
  await expect(page.getByRole("heading", { name: "Buổi luyện đã kết thúc" })).toBeVisible();
  await page.getByRole("link", { name: "Xem báo cáo" }).click();
  await expect(page.getByText("Chưa đánh giá").first()).toBeVisible();
  await expect(page.getByText("Chưa có kết quả chấm điểm cho buổi luyện này.")).toBeVisible();
  await expect(page.locator("main").getByText(/demo|mô phỏng/i)).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  const reportSize = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  expect(reportSize.scrollWidth, "report overflow at 390px").toBeLessThanOrEqual(reportSize.clientWidth);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/report-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: "test-results/report-desktop.png", fullPage: true });

  await page.getByRole("button", { name: "Luyện thêm một buổi" }).click();
  await page.getByLabel("Vị trí ứng tuyển mục tiêu").fill("Product Designer");
  await page.getByLabel("Chọn tệp CV").setInputFiles({ name: "profile.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 demo") });
  await expect(page.getByText("Tệp đã sẵn sàng").first()).toBeVisible();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("button", { name: "Tiếp tục" }).click();
  await page.getByRole("button", { name: "Kiểm tra Micro & Loa" }).click();
  await expect(page.getByRole("heading", { name: "Kiểm tra Micro & Loa" })).toBeVisible();
  await page.getByRole("button", { name: "Kiểm tra micro" }).click();
  await expect(page.getByRole("button", { name: "Hủy" })).toBeVisible({ timeout: 1_500 });
  await expect(page.getByText("Micro hoạt động")).toBeVisible({ timeout: 8_000 });
  await page.getByRole("button", { name: "Phát âm thanh thử" }).click();
  await expect(page.getByText("Âm thanh đã phát")).toBeVisible();
  await page.getByRole("button", { name: "Vào phòng phỏng vấn" }).click();
  await expect(page.getByText("Đến lượt bạn")).toBeVisible({ timeout: 6_000 });
  await page.getByRole("link", { name: "Tổng quan" }).click();
  const leaveDialog = page.getByRole("dialog");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(leaveDialog.getByRole("heading", { name: "Rời khỏi phòng phỏng vấn?" })).toBeVisible();
  await expect(leaveDialog.getByText(/trạng thái Đã gián đoạn/)).toBeVisible();
  await expect(leaveDialog.getByText(/sẽ mất khi tải lại trang/)).toBeVisible();
  await expect(leaveDialog.getByRole("button", { name: "Ở lại phòng" })).toBeVisible();
  await expect(leaveDialog.getByRole("button", { name: "Lưu và rời phòng" })).toBeVisible();
  await expect(leaveDialog.getByRole("button", { name: "Kết thúc & xem báo cáo" })).toHaveCount(0);
  const leaveDialogBounds = await leaveDialog.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight };
  });
  expect(leaveDialogBounds.x).toBeGreaterThanOrEqual(0);
  expect(leaveDialogBounds.x + leaveDialogBounds.width).toBeLessThanOrEqual(leaveDialogBounds.viewportWidth);
  expect(leaveDialogBounds.y).toBeGreaterThanOrEqual(0);
  expect(leaveDialogBounds.y + leaveDialogBounds.height).toBeLessThanOrEqual(leaveDialogBounds.viewportHeight);
  await expect(leaveDialog).toHaveCSS("opacity", "1");
  await page.screenshot({ path: "test-results/leave-room-dialog-mobile.png" });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await leaveDialog.getByRole("button", { name: "Lưu và rời phòng" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole("link", { name: "Lịch sử", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Lịch sử luyện tập" })).toBeVisible();
  const interruptedSession = page.getByRole("article").filter({ hasText: "Product Designer" }).first();
  await expect(interruptedSession.getByText("Đã gián đoạn")).toBeVisible();
  await interruptedSession.getByRole("link", { name: "Xem báo cáo" }).click();
  await expect(page.getByText(/Hãy giới thiệu ngắn gọn về kinh nghiệm/)).toBeVisible();
  expect(consoleErrors).toEqual([]);
});

test("registration, empty history, profile language, and password recovery work", async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  await page.goto("/register");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await page.getByLabel("Họ và tên").fill("Demo Candidate");
  await page.getByLabel("Email").fill("review@example.com");
  await page.locator('input[name="password"]').fill("practice123");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.getByRole("link", { name: "Lịch sử", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chưa có buổi luyện nào" })).toBeVisible();
  await page.getByRole("link", { name: "Hồ sơ", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hồ sơ & cài đặt" })).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Profile & settings" })).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Tiếng Việt" }).click();

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("review@example.com");
  await page.getByRole("button", { name: "Gửi hướng dẫn khôi phục" }).click();
  await expect(page.getByRole("status")).toContainText("Khôi phục mật khẩu chưa được kết nối");
  expect(consoleErrors).toEqual([]);
});

test("microphone denial explains recovery and blocks entry", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("interviewlab.mock-auth.v1", JSON.stringify({ id: "demo-denied", email: "denied@example.com", displayName: "Demo Candidate" }));
    const mediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { ...mediaDevices, getUserMedia: () => Promise.reject(new DOMException("Microphone permission denied", "NotAllowedError")) },
    });
  });
  await page.goto("/app/interviews/device-check");
  await expect(page.getByRole("heading", { name: "Kiểm tra Micro & Loa" })).toBeVisible();
  await page.getByRole("button", { name: "Kiểm tra micro" }).click();
  await expect(page.getByText("Quyền micro chưa được cấp")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Hãy cho phép micro trong cài đặt trang của trình duyệt" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Vào phòng phỏng vấn" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Thử cấp quyền lại" })).toBeVisible();
});

test("mobile profile page has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("interviewlab.mock-auth.v1", JSON.stringify({ id: "demo-mobile", email: "mobile@example.com", displayName: "Mobile User" }));
  });
  await page.goto("/app/profile");
  await expect(page.getByRole("heading", { name: "Hồ sơ & cài đặt" })).toBeVisible();
  await expect(page.locator("main.page-enter")).toHaveCSS("opacity", "1");
  const dimensions = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);
  await page.screenshot({ path: "test-results/profile-mobile.png", fullPage: true });
});
