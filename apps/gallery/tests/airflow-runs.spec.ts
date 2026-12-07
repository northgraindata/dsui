/* The real Airflow adapter's Runs page, in the real application shell. */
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

async function open(page: Page) {
  await page.goto("/services/airflow/runs?shell=1&design=old&scenario=large");
  await page.locator(".dsui-record").first().waitFor();
}

test("several runs of one DAG are separate rows", async ({ page }) => {
  await open(page);
  await expect(page.locator(".dsui-record")).toHaveCount(25);
  await expect(
    page.getByRole("link", { name: "daily_revenue", exact: true }),
  ).not.toHaveCount(1);
});

test("a state is a pill with its dot, and a duration has its bar", async ({
  page,
}) => {
  await open(page);
  const dot = await page.locator(".dsui-record-pill i").first().boundingBox();
  expect(dot?.width).toBe(7);
  const pill = await page.locator(".dsui-record-pill").first().boundingBox();
  // A pill is as wide as its words, not as its column.
  expect(pill?.width ?? 999).toBeLessThan(90);
  const widths = await page
    .locator(".dsui-record-bar i")
    .evaluateAll((bars) =>
      bars.map((bar) => bar.getBoundingClientRect().width),
    );
  expect(Math.max(...widths)).toBeGreaterThan(60);
  expect(new Set(widths.map(Math.round)).size).toBeGreaterThan(3);
});

test("only what applies to a run is offered on it", async ({ page }) => {
  await open(page);
  const rows = page.locator(".dsui-record");
  const of = (state: string) =>
    rows
      .filter({
        has: page.locator(".dsui-record-pill", { hasText: state }),
      })
      .first();
  await expect(of("Success").getByRole("button")).toHaveCount(0);
  await expect(of("Failed").getByRole("button")).toHaveAccessibleName(
    /^Retry /,
  );
  for (const state of ["Running", "Queued"])
    await expect(of(state).getByRole("button")).toHaveAccessibleName(
      /^Terminate /,
    );
  await of("Failed").getByRole("button").click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "Clears only the failed task instances",
  );
});

test("the sidebar has the reference pages with what needs attention", async ({
  page,
}) => {
  await open(page);
  const sidebar = page.getByRole("navigation", { name: "Adapter pages" });
  await expect(sidebar.getByRole("link").locator("span")).toHaveText([
    "Home",
    "DAGs",
    "Runs",
    "Assets",
    "Connections",
    "Variables",
    "Pools",
    "Activity",
  ]);
  await expect(
    sidebar.getByRole("link", { name: "DAGs, 9 need attention" }),
  ).toBeVisible();
  await expect(sidebar.locator(".adapter-page-count[data-alert]")).toHaveText(
    "9",
  );
  await expect(sidebar.getByRole("link", { name: /^Pools, 1/ })).toBeVisible();
});

test("runs are searched by DAG from the reference's place", async ({
  page,
}) => {
  // The width the reference was drawn at, where the toolbar is one line.
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  const toolbar = page.locator(".dsui-paged-toolbar");
  const search = toolbar.getByRole("searchbox", { name: "Search by DAG ID" });
  await expect(search).toBeVisible();
  // After the state segments and before the other filters, as designed.
  const [segments, box, type] = await Promise.all([
    toolbar.locator(".dsui-segments").boundingBox(),
    search.boundingBox(),
    toolbar.getByRole("combobox", { name: "All run types" }).boundingBox(),
  ]);
  expect(segments?.x ?? 0).toBeLessThan(box?.x ?? 0);
  expect(box?.x ?? 0).toBeLessThan(type?.x ?? 0);
});

test("the Users page is gone", async ({ page }) => {
  await open(page);
  await expect(
    page
      .getByRole("navigation", { name: "Adapter pages" })
      .getByRole("link", { name: /Users/ }),
  ).toHaveCount(0);
});
