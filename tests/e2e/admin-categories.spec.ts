import { expect, test } from "@playwright/test";

test("admin categories create flow", async ({ page }) => {
  await page.context().addCookies([
    {
      name: "e2e-admin-bypass",
      value: "1",
      domain: "127.0.0.1",
      path: "/",
      httpOnly: false,
      secure: false,
      sameSite: "Lax",
    },
  ]);

  await page.route("**/api/categories", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [] }),
      });
      return;
    }

    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ id: "c1", name: "Street", slug: "street", sort_order: 1 }),
    });
  });

  await page.goto("/admin/categories");
  await expect(page.getByRole("heading", { name: "Manage Collections" })).toBeVisible();
  await page.getByLabel("Collection Name").fill("Street");
  await page.getByRole("button", { name: "Create Collection" }).click();

  await expect(page.getByText("Collection created")).toBeVisible();
});
