import { expect, test } from "@playwright/test";

test("public gallery home renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Portfolio" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Archive", exact: true })).toBeVisible();
});

test("category route redirects to URL-driven query contract", async ({ page }) => {
  await page.goto("/category/tokyo");
  await expect(page).toHaveURL(/\/\?category=tokyo$/);
});

test("filter query is reproducible from URL", async ({ page }) => {
  await page.goto("/?q=night&tag=street&sort=oldest");
  await expect(page.getByText(/Active Filter/i)).toBeVisible();
  await expect(page.getByText(/Sort: Oldest/i)).toBeVisible();
});
