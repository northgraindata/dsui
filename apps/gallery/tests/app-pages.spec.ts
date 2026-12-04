/* The application's own pages, in the real application shell. */
import { expect, type Page, test } from "@playwright/test";

let problems: string[] = [];
test.beforeEach(({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

const open = async (page: Page, path: string) => {
  await page.goto(`${path}?shell=1`);
  await page.locator("main h1").first().waitFor();
};

for (const width of [1440, 760])
  test(`no page of the application scrolls sideways at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/services", "/adapters/dbt", "/settings"]) {
      await open(page, path);
      expect(
        await page
          .locator(".app-content")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
        path,
      ).toBeLessThanOrEqual(0);
    }
  });

test("a catalog card leads to its adapter, its button connects", async ({
  page,
}) => {
  await open(page, "/services");
  const card = page.locator(".adapter-catalog-card").first();
  await card.getByRole("button", { name: /^Connect / }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveURL(/\/services(\?|$)/);
  await page.keyboard.press("Escape");
  const box = await card.boundingBox();
  await card.click({ position: { x: 40, y: (box?.height ?? 0) - 14 } });
  await expect(page).toHaveURL(/\/adapters\//);
});

test("an adapter's connection says what its health means", async ({ page }) => {
  await open(page, "/adapters/dbt");
  await expect(page.locator(".adapter-connection-status")).toHaveText(
    "Connected",
  );
});

test("a way to connect is chosen only where there are several", async ({
  page,
}) => {
  await open(page, "/adapters/dbt");
  await page.getByRole("button", { name: "Connect dbt" }).click();
  await expect(
    page.getByRole("group", { name: "Connection type" }),
  ).toBeVisible();
  await expect(page.getByText("Account ID")).toBeVisible();
  await open(page, "/adapters/postgresql");
  await page.getByRole("button", { name: "Connect PostgreSQL" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("group", { name: "Connection type" }),
  ).toHaveCount(0);
});

test("the agents panel keeps its content inside its margins", async ({
  page,
}) => {
  await open(page, "/settings");
  await page.getByRole("link", { name: "Agents" }).click();
  const panel = page.locator(".settings-panel").filter({
    hasText: "DSUI Agents",
  });
  const outer = await panel.boundingBox();
  const field = await panel.getByLabel("New agent").boundingBox();
  expect((field?.x ?? 0) - (outer?.x ?? 0)).toBeGreaterThanOrEqual(16);
  expect(
    (outer?.x ?? 0) +
      (outer?.width ?? 0) -
      ((field?.x ?? 0) + (field?.width ?? 0)),
  ).toBeGreaterThanOrEqual(16);
});

for (const [width, height] of [
  [1920, 1000],
  [1440, 800],
  [1280, 640],
  [1024, 768],
  [820, 600],
  [760, 900],
  [390, 700],
] as const)
  test(`the connection dialog is centred and whole at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await open(page, "/adapters/airflow");
    await page.getByRole("button", { name: "Connect Airflow" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // What the adapter is stays on its page; the dialog only connects it.
    await expect(dialog.getByRole("complementary")).toHaveCount(0);
    const box = (await dialog.boundingBox()) ?? {
      x: -1,
      y: -1,
      width: 0,
      height: 0,
    };
    // Fixed-position content is centred in the layout viewport, whose width
    // excludes a classic scrollbar on Linux but not overlay scrollbars on macOS.
    const viewport = await page.evaluate(() => ({
      width: document.documentElement.clientWidth,
      height: document.documentElement.clientHeight,
    }));
    const left = box.x;
    const right = viewport.width - box.x - box.width;
    const top = box.y;
    const bottom = viewport.height - box.y - box.height;
    expect(Math.min(left, right, top, bottom)).toBeGreaterThanOrEqual(0);
    // The top-layer dialog can be offset by the stable scrollbar gutter on Linux.
    expect(Math.abs(left - right)).toBeLessThanOrEqual(10);
    expect(Math.abs(top - bottom)).toBeLessThanOrEqual(1);
    await expect(
      dialog.getByRole("button", { name: /Test connection/ }),
    ).toBeInViewport({ ratio: 1 });
    // Nothing in it is wider than its room or cut off mid-sentence.
    for (const part of await dialog
      .locator(".connection-main, .connection-method small")
      .all())
      expect(
        await part.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(0);
  });

test("each adapter is filed under what it does", async ({ page }) => {
  await open(page, "/services");
  const category = (name: string) =>
    page
      .locator(".adapter-catalog-card")
      .filter({ has: page.getByRole("heading", { name, exact: true }) })
      .locator(".adapter-category");
  await expect(category("Dagster")).toHaveText("Orchestration");
  await expect(category("Snowflake")).toHaveText("Databases");
  await expect(category("Shaper")).toHaveText("Analytics");
});
