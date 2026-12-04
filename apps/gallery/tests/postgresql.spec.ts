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

async function open(page: Page, path = "", access = "monitor") {
  await page.addInitScript((value) => {
    sessionStorage.setItem("dsui-prototype-postgresql-access", value);
  }, access);
  await page.goto(`/services/postgresql${path}?shell=1&design=new`);
  const view = page.locator(".ax-embedded-main");
  await view.locator("h1").first().waitFor();
  return view;
}

const pages = [
  "",
  "/queries",
  "/queries/sessions/4121",
  "/catalog",
  "/catalog/app.sales.orders",
  "/sql",
  "/replication",
  "/storage",
  "/access",
  "/extensions",
  "/settings",
];

for (const width of [1440, 760])
  test(`no page scrolls sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const path of pages) {
      const view = await open(page, path);
      expect(
        await view.evaluate((el) => el.scrollWidth - el.clientWidth),
        path,
      ).toBeLessThanOrEqual(0);
    }
  });

test("a healthy server says so and counts nothing", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("dsui-prototype-failing", "none");
  });
  const view = await open(page);
  await expect(
    view.getByRole("heading", { name: "Nothing is failing" }),
  ).toBeVisible();
  await expect(page.locator(".ax-embedded-nav b")).toHaveCount(0);
});

test("a session idle in a transaction can only be terminated", async ({
  page,
}) => {
  const view = await open(page, "/queries/sessions/4121");
  await expect(
    view.getByRole("button", { name: "Terminate session" }),
  ).toBeVisible();
  await expect(view.getByRole("button", { name: "Cancel query" })).toHaveCount(
    0,
  );
  await expect(view.locator(".pg-chain li")).toHaveCount(7);
});

test("the one who blocks leads the running list", async ({ page }) => {
  const view = await open(page, "/queries");
  const rows = view.locator(".pg-sessions .ax-tr");
  await expect(rows.first()).toContainText("PID 4121");
  await expect(rows.nth(1)).toContainText("PID 4188");
});

test("a limited role is told why statements are missing", async ({ page }) => {
  const view = await open(page, "/queries", "limited");
  await expect(view.locator(".pg-note")).toContainText("pg_monitor");
  await expect(view.getByText("Statement hidden").first()).toBeVisible();
});

test("without pg_stat_statements the page says how to get it", async ({
  page,
}) => {
  const view = await open(page, "/queries", "no-statements");
  await view.getByText("Statements", { exact: true }).click();
  await expect(view.getByText("CREATE EXTENSION")).toBeVisible();
});

test("the catalog is one database at a time, broken objects first", async ({
  page,
}) => {
  const view = await open(page, "/catalog");
  const rows = view.locator(".pg-objects .ax-tr");
  await expect(rows.nth(0).locator("em.rx-bad")).toBeVisible();
  await expect(rows.nth(1).locator("em.rx-bad")).toBeVisible();
  await view.getByRole("combobox", { name: "Database" }).click();
  await expect(page.getByRole("option")).toHaveText([
    "app",
    "analytics",
    "billing_legacy",
  ]);
});

test("an object's problem leads to the tab that shows it", async ({ page }) => {
  const view = await open(page, "/catalog/app.sales.orders");
  await view.getByRole("button", { name: "Open", exact: true }).click();
  await expect(view.locator(".pg-indexes")).toContainText("Invalid");
});

test("only a statement that reads can be analyzed", async ({ page }) => {
  const view = await open(page, "/sql");
  const analyze = view.getByRole("button", { name: "Explain analyze" });
  await analyze.click();
  await expect(view.getByText("Own time")).toBeVisible();
  await view
    .getByRole("textbox", { name: "SQL statement" })
    .fill("DELETE FROM sales.orders");
  await expect(analyze).toBeDisabled();
});

test("maintenance shows beside what runs and leads to its table", async ({
  page,
}) => {
  const view = await open(page, "/queries");
  const work = view.locator(".pg-work .ax-tr");
  await expect(work).toHaveCount(3);
  await work.filter({ hasText: "events_2026_11" }).click();
  await expect(view.locator("h1")).toHaveText("events");
  await expect(view.getByRole("tab", { name: "Partitions" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
