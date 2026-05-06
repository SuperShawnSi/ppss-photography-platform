import { expect, test } from "@playwright/test";

test("redirects unauthenticated admin access to login", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin/);
  await expect(page.getByRole("heading", { name: "Admin Login" })).toBeVisible();
});
