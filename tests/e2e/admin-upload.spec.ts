import { expect, test, type Page } from "@playwright/test";

async function seedAdminUploadRoutes(
  page: Page,
  options?: {
    onUpload?: () => void;
  },
) {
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

  await page.route("**/api/site-events", async (route) => {
    await route.fulfill({
      status: 204,
      body: "",
    });
  });

  await page.route("**/api/categories", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [{ id: "3f4f93fb-10ce-4e2d-a39f-46f711f1a203", name: "Landscape" }],
      }),
    });
  });

  await page.route("**/api/upload", async (route) => {
    options?.onUpload?.();
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ id: "p1" }),
    });
  });
}

test("admin upload flow submits form", async ({ page }) => {
  await seedAdminUploadRoutes(page);

  await page.goto("/admin/upload");
  await expect(page.getByRole("heading", { name: "Upload Photo" })).toBeVisible();
  await expect(page.getByText("Portfolio control room")).toBeVisible();
  await expect(page.getByRole("link", { name: "Upload" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Select at least one collection")).toHaveCount(0);

  await page.getByLabel("Title").fill("Sunset");
  await page.getByRole("button", { name: "Landscape" }).click();
  await page.locator("#photo-file").setInputFiles("tests/fixtures/tiny.png");

  await page.getByRole("button", { name: "Commit to Archive" }).click();

  await expect(page.getByText("Frame successfully added to the digital archive.")).toBeVisible();
});

test("AI metadata assistant applies suggestions before upload", async ({ page }) => {
  await seedAdminUploadRoutes(page);
  await page.route("**/api/ai/metadata-suggestions", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        suggestions: {
          titleSuggestion: "Rainy Crossing",
          locationSuggestion: "黄金海岸冲浪者天堂，澳洲",
          tagSuggestions: ["黄金海岸", "海滩"],
          descriptionSuggestion: "黄金海岸冲浪者天堂海滩的海浪与天际线。",
          personCandidates: [{ id: "p1", displayName: "Akari Sato", confidence: "medium" }],
          confidence: "medium",
          reasoningSummary: "hidden",
        },
      }),
    });
  });

  await page.goto("/admin/upload");
  await expect(page.getByRole("heading", { name: "Upload Photo" })).toBeVisible();

  await page.getByRole("button", { name: "Landscape" }).click();
  await page.locator("#photo-file").setInputFiles("tests/fixtures/tiny.png");

  await page.getByLabel("Guided").check();
  await page.getByLabel("Analysis Prompt").fill("我在黄金海岸拍了这张照片");
  await page.getByLabel("Output Language").selectOption("zh-CN");
  await page.getByRole("button", { name: "Generate Suggestions" }).click();

  await expect(page.getByText("Suggestions Ready")).toBeVisible();
  await expect(page.getByText("Rainy Crossing")).toBeVisible();
  await expect(page.getByText("Address Suggestion")).toBeVisible();
  await expect(page.getByText("黄金海岸冲浪者天堂，澳洲")).toBeVisible();
  await expect(page.getByText("Akari Sato")).toBeVisible();

  await page.getByRole("button", { name: "Apply All" }).click();

  await expect(page.getByLabel("Title")).toHaveValue("Rainy Crossing");
  await expect(page.getByLabel("Location")).toHaveValue("黄金海岸冲浪者天堂，澳洲");
  await expect(page.getByLabel("Tags (comma separated)")).toHaveValue("黄金海岸, 海滩");
  await expect(page.getByLabel("Description / Story")).toHaveValue("黄金海岸冲浪者天堂海滩的海浪与天际线。");
  await expect(page.getByRole("button", { name: "Applied" }).first()).toBeVisible();
  await expect(page.getByText("hidden")).toHaveCount(0);

  await page.getByRole("button", { name: "Commit to Archive" }).click();

  await expect(page.getByText("Frame successfully added to the digital archive.")).toBeVisible();
});

test("AI metadata assistant failure does not block manual upload", async ({ page }) => {
  await seedAdminUploadRoutes(page);
  await page.route("**/api/ai/metadata-suggestions", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: false,
        suggestions: {
          titleSuggestion: null,
          locationSuggestion: null,
          tagSuggestions: [],
          descriptionSuggestion: null,
          personCandidates: [],
          confidence: "low",
          reasoningSummary: null,
        },
        error: "AI_SUGGESTION_MODEL_FAILED",
      }),
    });
  });

  await page.goto("/admin/upload");
  await expect(page.getByRole("heading", { name: "Upload Photo" })).toBeVisible();

  await page.getByLabel("Title").fill("Manual recovery");
  await page.getByRole("button", { name: "Landscape" }).click();
  await page.locator("#photo-file").setInputFiles("tests/fixtures/tiny.png");

  await page.getByRole("button", { name: "Generate Suggestions" }).click();
  await expect(page.getByText("Suggestions unavailable. Continue with manual upload.")).toBeVisible();

  await page.getByRole("button", { name: "Commit to Archive" }).click();

  await expect(page.getByText("Frame successfully added to the digital archive.")).toBeVisible();
});

test("collections warning only appears after submit is attempted", async ({ page }) => {
  let uploadCount = 0;
  await seedAdminUploadRoutes(page, {
    onUpload: () => {
      uploadCount += 1;
    },
  });

  await page.goto("/admin/upload");
  await expect(page.getByText("Select at least one collection")).toHaveCount(0);

  await page.getByLabel("Title").fill("Need collection");
  await page.locator("#photo-file").setInputFiles("tests/fixtures/tiny.png");
  await page.getByRole("button", { name: "Commit to Archive" }).click();

  await expect(page.getByText("Select at least one collection")).toBeVisible();
  expect(uploadCount).toBe(0);
});
