/* The real Airflow adapter's DAG page, in the real application shell. */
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

async function open(page: Page, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/services/airflow/dags/daily_revenue?shell=1&design=old");
  await page.locator(".dsui-rg-grid").waitFor();
}

test("has the reference's header and tabs", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("tab")).toHaveText([
    "Overview",
    "Graph",
    "Code",
    "Activity",
  ]);
  await expect(
    page.getByRole("navigation", { name: "Breadcrumbs" }),
  ).toContainText("DAGs");
  await expect(page.locator(".dsui-header-facts").first()).toContainText(
    "Last run failed",
  );
});

test("the grid shows the newest run chosen, and another on request", async ({
  page,
}) => {
  await open(page);
  const bars = page.locator(".dsui-rg-grid-bar");
  await expect(bars).toHaveCount(52);
  await expect(bars.last()).toHaveAttribute("aria-pressed", "true");
  const title = page.locator(".dsui-rg-panel-head h2").nth(1);
  const before = await title.innerText();
  await bars.nth(40).click();
  await expect(title).not.toHaveText(before);
});

test("a square opens its task's log beside the run", async ({ page }) => {
  await open(page);
  await page.locator(".dsui-rg-gantt button").nth(4).click();
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText("dbt_test");
  await expect(panel.locator(".dsui-rg-log [data-error='true']")).toContainText(
    "FAIL 37",
  );
  await panel.getByRole("button", { name: "Clear task" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "Airflow runs this task again.",
  );
});

test("a task that never ran says so instead of asking for a log", async ({
  page,
}) => {
  await open(page);
  await page.locator(".dsui-rg-gantt button").nth(5).click();
  await expect(page.getByRole("dialog")).toContainText("has no log");
});

test("the graph draws the run chosen in the grid", async ({ page }) => {
  await open(page);
  await page.locator(".dsui-rg-grid-bar").nth(40).click();
  const chosen = (
    await page.locator(".dsui-rg-panel-head h2").nth(1).innerText()
  )
    .replace("Run of ", "")
    .replace(/\s*(Success|Failed)$/, "")
    .trim();
  await page.getByRole("tab", { name: "Graph" }).click();
  await expect(page.locator(".dsui-rg-panel-head h2")).toContainText(chosen);
  await expect(page.locator(".dsui-rg-node")).toHaveCount(6);
});

test("the code is one numbered file with its facts", async ({ page }) => {
  await open(page);
  await page.getByRole("tab", { name: "Code" }).click();
  const file = page.locator(".dsui-file");
  await expect(file).toContainText("analytics/daily_revenue.py");
  await expect(file).toContainText("No import errors");
  await expect(file.locator(".dsui-file-numbers")).toContainText("1");
});

for (const width of [1440, 820])
  test(`fits a ${width}px window, legend included`, async ({ page }) => {
    await open(page, width);
    expect(
      await page
        .locator(".app-content")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
    await expect(page.locator(".dsui-rg-grid-legend")).toBeInViewport();
  });
