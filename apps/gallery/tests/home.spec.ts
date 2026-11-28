import { expect, type Page, test } from "@playwright/test";

let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    // The blocked editor download is the one failure these tests cause.
    if (message.location().url.startsWith("https://esm.sh/")) return;
    if (message.type() === "error") problems.push(message.text());
  });
  await page.route("https://esm.sh/**", (route) => route.abort());
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

async function open(page: Page, stored: Record<string, string> = {}) {
  await page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values))
      sessionStorage.setItem(key, value);
  }, stored);
  await page.goto("/?shell=1&design=new");
  const view = page.locator(".ax-embedded-main");
  await view.locator(".hm-card").first().waitFor();
  return view;
}

for (const width of [1440, 760])
  test(`home does not scroll sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const view = await open(page);
    expect(
      await view.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
    await expect(page.locator(".home-dashboard")).toBeHidden();
  });

test("every connection has a card without its address", async ({ page }) => {
  const view = await open(page);
  await expect(view.locator(".hm-card")).toHaveCount(9);
  await expect(view.getByText("fixture://")).toHaveCount(0);
});

test("the whole card opens its connection", async ({ page }) => {
  const view = await open(page);
  const card = view.getByRole("article", { name: "Airflow" });
  const box = await card.boundingBox();
  await card.click({
    position: { x: (box?.width ?? 0) - 12, y: (box?.height ?? 0) - 8 },
  });
  await expect(page).toHaveURL(/\/services\/airflow$/);
});

test("cards keep one height and show no error text", async ({ page }) => {
  const view = await open(page, { "dsui-gallery-unreachable": "s3" });
  const first = view.locator(".hm-card").first();
  await expect(first).toHaveAttribute("aria-label", "S3");
  await expect(first).toContainText("Unavailable");
  await expect(view.getByText("ETIMEDOUT")).toHaveCount(0);
  const heights = await view
    .locator(".hm-card")
    .evaluateAll((cards) =>
      cards.map((card) => card.getBoundingClientRect().height),
    );
  expect(new Set(heights).size).toBe(1);
});

test("the sidebar's artwork loads", async ({ page }) => {
  await open(page);
  const marks = page.locator("img.navigation-mark");
  await expect(marks).toHaveCount(3);
  for (const mark of await marks.all())
    await expect
      .poll(() => mark.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
});

test("removing a connection is confirmed first", async ({ page }) => {
  const view = await open(page);
  await view.getByRole("button", { name: "Manage Airflow" }).click();
  await page.getByRole("menuitem", { name: "Remove connection" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("remove Airflow?");
  await expect(page).not.toHaveURL(/services/);
});

test("the sidebar shows every connection while there is room", async ({
  page,
}) => {
  await open(page);
  const list = page.getByRole("list", { name: "Connected adapters" });
  await expect(list.getByRole("link")).toHaveCount(10);
  expect(
    await list.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(0);
});
