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

async function open(page: Page, path = "", stored: [string, string][] = []) {
  await page.addInitScript((entries) => {
    for (const [key, value] of entries) sessionStorage.setItem(key, value);
  }, stored);
  await page.goto(`/services/clickhouse${path}?shell=1&design=new`);
  const view = page.locator(".ax-embedded-main");
  await view.locator("h1").first().waitFor();
  return view;
}

type View = Awaited<ReturnType<typeof open>>;
/** One choice of a segmented control, whose count is part of its name. */
const choose = (view: View, name: string) =>
  view
    .getByText(new RegExp(`^${name}`))
    .first()
    .click();
const run = (view: View) => view.getByRole("button", { name: /^Run/ }).click();
const statement = (view: View) =>
  view.getByRole("textbox", { name: "SQL statement" });

const section = (page: Page, name: string) =>
  page.locator(".ax-embedded-nav button", { hasText: name }).click();

const pages = [
  "",
  "/queries",
  "/catalog",
  "/catalog/events.events",
  "/catalog/raw.clickstream",
  "/operations",
  "/operations/mutations/mutation_0000000219.txt",
  "/cluster",
  "/cluster/replicas/logs.access",
  "/sql",
  "/storage",
  "/access",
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

test("every failure on the overview tops the table list", async ({ page }) => {
  const view = await open(page);
  await view.getByRole("button", { name: "Show all 6 in Catalog" }).click();
  const rows = view.locator(".ck-tables .ax-tr");
  await expect(rows.nth(5).locator(".rx-bad").first()).toBeVisible();
  await expect(rows.nth(6).locator("em.rx-bad")).toHaveCount(0);
  for (let at = 0; at < 6; at += 1)
    await expect(rows.nth(at).locator("em.rx-bad")).toBeVisible();
});

test("a healthy server says so", async ({ page }) => {
  const view = await open(page, "", [["dsui-prototype-failing", "none"]]);
  await expect(
    view.getByRole("heading", { name: "Nothing is failing" }),
  ).toBeVisible();
  await expect(page.locator(".ax-embedded-nav b")).toHaveCount(0);
});

test("an error leads to the queries that failed with it", async ({ page }) => {
  const view = await open(page, "/queries");
  await choose(view, "Failed");
  await choose(view, "Grouped");
  await view.getByRole("link", { name: /MEMORY_LIMIT_EXCEEDED/ }).click();
  const rows = view.locator(".ck-executions .ax-tr");
  await expect(rows.first()).toContainText("MEMORY_LIMIT_EXCEEDED");
  for (const row of await rows.all())
    await expect(row).toContainText("MEMORY_LIMIT_EXCEEDED");
});

test("dropping a partition needs its name", async ({ page }) => {
  const view = await open(page, "/catalog/raw.clickstream");
  await view.getByRole("tab", { name: "Partitions" }).click();
  await view.getByRole("button", { name: "Drop partition" }).first().click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Drop partition" });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("textbox").fill("20261127");
  await expect(confirm).toBeEnabled();
});

test("a read-only connection refuses changes, not cancelling", async ({
  page,
}) => {
  const view = await open(page, "/catalog/raw.clickstream", [
    ["dsui-prototype-clickhouse-writes", "readonly"],
  ]);
  await view.getByRole("tab", { name: "Partitions" }).click();
  await expect(
    view.getByRole("button", { name: "Detach partition" }).first(),
  ).toHaveAttribute("aria-disabled", "true");
  await section(page, "Queries");
  await choose(view, "Running");
  await view.getByRole("button", { name: "Kill query" }).first().click();
  await expect(page.getByRole("alertdialog")).toContainText("Kill this query?");
});

test("queries open on single runs, the latest first", async ({ page }) => {
  const view = await open(page, "/queries");
  const times = await view.locator(".ck-executions .rx-time").allInnerTexts();
  expect(times.length).toBeGreaterThan(1);
  // Every run on the first page is from today, so the clock times order them.
  expect(times).toEqual([...times].sort().reverse());
});

test("a materialized view shows what it reads and writes", async ({ page }) => {
  const view = await open(page, "/catalog/analytics.daily_revenue_mv");
  await view.getByRole("tab", { name: "Lineage" }).click();
  await expect(view.getByRole("heading", { name: "Writes to" })).toBeVisible();
  await expect(view.getByText("41 failed runs")).toBeVisible();
});

test("Explain shows how far the sorting key narrows a read", async ({
  page,
}) => {
  const view = await open(page, "/sql");
  const explain = view.getByRole("button", { name: "Explain" });
  const read = view.getByRole("button", { name: /^Read/ });
  await explain.click();
  await expect(read).toContainText("of 5,102,539 granules");
  await expect(read).not.toContainText("5,102,539 of");
  await statement(view).fill("SELECT url FROM events.events WHERE url = '/'");
  await explain.click();
  await expect(read).toContainText("5,102,539 of 5,102,539");
});

test("a run has a profile that names the costliest operator", async ({
  page,
}) => {
  const view = await open(page, "/sql");
  await statement(view).fill(
    "SELECT e.url, count() FROM events.events e JOIN events.sessions s USING (session_id) GROUP BY e.url ORDER BY 2",
  );
  await run(view);
  await choose(view, "Profile");
  await expect(view.locator(".pf-operator")).toHaveCount(5);
  await expect(view.locator(".pf-costliest").first()).toContainText("%");
  await view.getByRole("button", { name: /^Sort/ }).first().click();
  await expect(
    view.getByRole("heading", { name: "Sort", exact: true }),
  ).toBeVisible();
});

test("a large result draws few rows and no column summaries", async ({
  page,
}) => {
  const view = await open(page, "/sql");
  await run(view);
  await expect(view.locator(".query-column-profile").first()).toBeVisible();
  await statement(view).fill("SELECT * FROM events.events LIMIT 5000");
  await run(view);
  await expect(view.getByText("5000 rows")).toBeVisible();
  await expect(view.locator(".query-column-profile")).toHaveCount(0);
  const rows = view.locator(".wb-grid tbody tr[data-index]");
  expect(await rows.count()).toBeLessThan(100);
  await view.locator(".wb-grid").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(rows.last().locator(".dsui-table-number")).toHaveText("5000");
});

test("a failing mutation and the query that started it link both ways", async ({
  page,
}) => {
  const view = await open(page, "/operations");
  await view.locator(".ck-work .ax-tr").first().click();
  await view.getByRole("button", { name: "Query that started it" }).click();
  await expect(view.locator(".rx-code")).toContainText(
    "ALTER TABLE billing.invoices",
  );
  await view.getByRole("button", { name: "Mutation it started" }).click();
  await expect(view.locator("h1")).toHaveText("Mutation on billing.invoices");
});

test("materialized views and dictionaries show their own columns", async ({
  page,
}) => {
  const view = await open(page, "/catalog");
  await view.getByRole("combobox", { name: "All types" }).click();
  await page.getByRole("option", { name: "Materialized views" }).click();
  await expect(view.getByText("Writes to")).toBeVisible();
  await view.getByRole("combobox", { name: "All types" }).click();
  await page.getByRole("option", { name: "Dictionaries" }).click();
  await expect(view.getByText("Last loaded")).toBeVisible();
  await expect(
    view.getByRole("button", { name: "Reload dictionary" }),
  ).toHaveCount(3);
});

test("each column shows a few of its values", async ({ page }) => {
  const view = await open(page, "/catalog/events.events");
  const rows = view.locator(".rx-table .ax-tr");
  await expect(rows.first()).toBeVisible();
  for (const row of await rows.all())
    await expect(row.locator(".rx-examples code").first()).not.toBeEmpty();
});
