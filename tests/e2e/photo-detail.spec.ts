import { expect, test } from "@playwright/test";

test("photo detail page renders mocked EXIF", async ({ page }) => {
  await page.route("**/api/photos/p1", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "p1",
        title: "Golden Hour",
        r2_key: "photos/p1.webp",
        blur_data_url: "data:image/jpeg;base64,abc",
        width: 1200,
        height: 800,
        make: "Sony",
        model: "ILCE-7M4",
        lens: "FE 85mm F1.8",
        focal_length: "85.1mm",
        aperture: "f/1.8",
        shutter_speed: "1/500s",
        location: "Tokyo, JP",
        tags: [{ id: "t1", name: "street", slug: "street" }],
        iso: 3200,
      }),
    });
  });

  await page.goto("/photo/p1");
  await expect(page.getByRole("heading", { name: "Golden Hour" })).toBeVisible();
  await expect(page.getByText("ILCE-7M4")).toBeVisible();
  await expect(page.getByText("f/1.8")).toBeVisible();
  await expect(page.getByText("85mm", { exact: true })).toBeVisible();
  await expect(page.getByText("1/500s")).toBeVisible();
  await expect(page.getByText("Tokyo, JP")).toBeVisible();
  await expect(page.getByRole("link", { name: "#street" })).toHaveAttribute("href", "/?tag=street");
});
