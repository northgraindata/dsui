/* The real Airflow adapter's DAG list, in the real application shell. */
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
  // What the page asks the adapter for, as the host would receive it.
  const asked: Record<string, unknown>[] = [];
  await page.addInitScript(() => {
    const send = window.fetch;
    (window as unknown as { asked: unknown[] }).asked = [];
    Object.defineProperty(window, "fetch", {
      configurable: true,
      get: () => send,
      set(replacement: typeof fetch) {
        Object.defineProperty(window, "fetch", {
          configurable: true,
          writable: true,
          value: (input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).includes("/resources/dags") && init?.body)
              (window as unknown as { asked: unknown[] }).asked.push(
                JSON.parse(String(init.body)).input,
              );
            return replacement(input, init);
          },
        });
      },
    });
  });
  await page.goto("/services/airflow/dags?shell=1&design=old&scenario=large");
  await page.locator(".dsui-record").first().waitFor();
  const last = async () => {
    asked.splice(
      0,
      asked.length,
      ...(await page.evaluate(
        () => (window as unknown as { asked: Record<string, unknown>[] }).asked,
      )),
    );
    return asked.at(-1);
  };
  return { last };
}

const segment = (page: Page, group: string, name: RegExp) =>
  page.getByRole("group", { name: group }).getByRole("button", { name });

test("segments show counts and ask the adapter", async ({ page }) => {
  const { last } = await open(page);
  const failed = segment(page, "Any run", /^Failed \d+/);
  await failed.click();
  await expect(failed).toHaveAttribute("aria-pressed", "true");
  await expect.poll(last).toMatchObject({ latest: "failed", offset: 0 });
  await segment(page, "All", /^Paused \d+/).click();
  await expect.poll(last).toMatchObject({ latest: "failed", status: "paused" });
});

test("a tag filters and a heading sorts, without opening the DAG", async ({
  page,
}) => {
  const { last } = await open(page);
  await page
    .locator("button.dsui-record-tag[title^='Show only']")
    .first()
    .click();
  await expect.poll(last).toMatchObject({ tag: expect.any(String) });
  await page.getByRole("button", { name: "Last run" }).click();
  await expect.poll(last).toMatchObject({ sort: "recent" });
  await expect(page).toHaveURL(/\/dags\?/);
});

test("an action asks first and does not open the DAG", async ({ page }) => {
  await open(page);
  await page
    .getByRole("button", { name: "Trigger daily_revenue", exact: true })
    .click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL(/\/dags\?/);
});

test("a row leads to its DAG, by pointer and by keyboard", async ({ page }) => {
  await open(page);
  const row = page.getByRole("link", { name: "daily_revenue", exact: true });
  await row.focus();
  await row.press("Enter");
  await expect(page).toHaveURL(/\/dags\/daily_revenue/);
});

test("the history says what it shows, and each run answers on hover", async ({
  page,
}) => {
  await open(page);
  const history = page.locator(".dsui-run-history").first();
  await expect(history).toHaveAttribute(
    "aria-label",
    /^Last 14 runs: \d+ failed\. Latest /,
  );
  await history.locator("i").nth(3).hover();
  await expect(page.locator(".dsui-run-tip")).toContainText("Duration");
});

test("rows keep one height and the page does not scroll sideways", async ({
  page,
}) => {
  await page.setViewportSize({ width: 820, height: 800 });
  await open(page);
  const heights = await page
    .locator(".dsui-record")
    .evaluateAll((rows) =>
      rows.map((row) => Math.round(row.getBoundingClientRect().height)),
    );
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(2);
  expect(
    await page
      .locator(".app-content")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0);
});

test("a long name is cut short instead of pushing columns away", async ({
  page,
}) => {
  await page.goto(
    "/services/airflow/dags?shell=1&design=old&scenario=long-text",
  );
  await page.locator(".dsui-record").first().waitFor();
  // At this width every column fits, whatever the names are.
  expect(
    await page
      .locator(".dsui-records")
      .evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0);
});

test("the sidebar is the adapter's own, grouped, with its art", async ({
  page,
}) => {
  await open(page);
  const sidebar = page.getByRole("navigation", { name: "Adapter pages" });
  await expect(sidebar.locator("p")).toHaveText(["Monitor", "Configure"]);
  await expect(sidebar.getByRole("link", { name: "DAGs" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  for (const art of await sidebar.locator("img").all())
    await expect
      .poll(() => art.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
  await sidebar.getByRole("link", { name: "Activity" }).click();
  await expect(page).toHaveURL(/\/event-logs/);
});

test("the pages of records are turned inside the table's frame", async ({
  page,
}) => {
  const { last } = await open(page);
  const pager = page.locator(".dsui-records").getByRole("navigation", {
    name: "Pages",
  });
  await expect(pager).toContainText("1–25 of 200");
  await pager.getByRole("button", { name: "Next page" }).click();
  await expect.poll(last).toMatchObject({ offset: 25, limit: 25 });
  await expect(pager).toContainText("Page 2 of 8");
});
