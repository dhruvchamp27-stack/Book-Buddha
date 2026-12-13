import { expect, test } from "@playwright/test";

// Test-only password for the throwaway story database. Never used anywhere else.
export const STORY_ADMIN_PASSWORD = "Story-Harness-Pass-1!";

test("first run: create admin, reach setup step 1", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Create and sign in" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(STORY_ADMIN_PASSWORD);
  await page.getByLabel("Confirm password").fill(STORY_ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Create and sign in" }).click();
  await page.getByRole("button", { name: "I have written it down" }).click();
  await expect(page.getByRole("textbox", { name: "Company name" })).toBeVisible();
});
