import { test, expect } from "@playwright/test";

// Smoke test for the login form (sign-in / forgot-password)
// and the /reset-password page. Does not attempt real Supabase auth — tests
// UI state, form validation, and mode toggling.

// The browser fetches these without a session. A file missing from the proxy's public list
// redirects to /login, and the installed app silently loses its icon.
test("the web app manifest and its icons load signed out", async ({ request }) => {
  const manifest = await request.get("/manifest.json", { maxRedirects: 0 });
  expect(manifest.status()).toBe(200);
  for (const { src } of (await manifest.json()).icons as { src: string }[]) {
    expect((await request.get(src, { maxRedirects: 0 })).status(), src).toBe(200);
  }
});

test.describe("Login page — mode switching", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
  });

  test("default state shows sign-in form", async ({ page }) => {
    await expect(page.getByText("Personal assistant")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
    // Sign-up is disabled on the auth server.
    await expect(page.getByRole("button", { name: "Create an account" })).toHaveCount(0);
    await expect(page.getByText("Forgot password?")).toBeVisible();
    // The demo account is gone (#718) — sign-in mode is where its button used
    // to render, so this is the assertion that catches it coming back.
    await expect(page.getByRole("button", { name: "Try the demo" })).toHaveCount(0);
    // password field visible
    await expect(page.locator("#password")).toBeVisible();
    // confirm-password field NOT present
    await expect(page.locator("#confirm-password")).not.toBeVisible();
  });

  test("switches to forgot-password mode", async ({ page }) => {
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await expect(page.getByText("Reset your password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible();
    // Password field hidden in forgot mode
    await expect(page.locator("#password")).not.toBeVisible();
    // Back link
    await expect(page.getByRole("button", { name: "Back to sign in" })).toBeVisible();
  });

  test("forgot-password: invalid email disables submit", async ({ page }) => {
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.locator("#email").fill("notanemail");
    await expect(page.getByRole("button", { name: "Send reset link" })).toBeDisabled();
  });

  test("forgot-password: valid email enables submit", async ({ page }) => {
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.locator("#email").fill("user@example.com");
    await expect(page.getByRole("button", { name: "Send reset link" })).toBeEnabled();
  });

  test("back to sign-in from forgot-password mode", async ({ page }) => {
    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.getByRole("button", { name: "Back to sign in" }).click();
    await expect(page.getByText("Personal assistant")).toBeVisible();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("all interactive elements are at least 44px tall", async ({ page }) => {
    const buttons = await page.locator("button").all();
    for (const btn of buttons) {
      const text = (await btn.textContent()) ?? "";
      const ariaLabel = (await btn.getAttribute("aria-label")) ?? "";
      // Next.js injects a dev-tools button in development mode — skip it
      if (text.includes("Next.js") || ariaLabel.includes("Next.js")) continue;
      const box = await btn.boundingBox();
      if (box && box.width > 0) {
        expect(box.height).toBeGreaterThanOrEqual(43); // allow 1px rounding
      }
    }
  });
});

test.describe("/reset-password page", () => {
  test("renders new-password form", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByText("Set new password")).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();
    await expect(page.locator("#confirm-password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Update password" })).toBeVisible();
  });

  test("submit disabled when passwords empty", async ({ page }) => {
    await page.goto("/reset-password");
    await expect(page.getByRole("button", { name: "Update password" })).toBeDisabled();
  });

  test("submit disabled when passwords mismatch", async ({ page }) => {
    await page.goto("/reset-password");
    await page.locator("#password").fill("newpass123");
    await page.locator("#confirm-password").fill("different");
    await expect(page.getByRole("button", { name: "Update password" })).toBeDisabled();
  });

  test("submit enabled when passwords match", async ({ page }) => {
    await page.goto("/reset-password");
    await page.locator("#password").fill("newpass123");
    await page.locator("#confirm-password").fill("newpass123");
    await expect(page.getByRole("button", { name: "Update password" })).toBeEnabled();
  });

  test("show/hide password toggle works", async ({ page }) => {
    await page.goto("/reset-password");
    const input = page.locator("#password");
    await expect(input).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(input).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide password" }).click();
    await expect(input).toHaveAttribute("type", "password");
  });
});
