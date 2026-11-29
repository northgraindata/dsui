/* The real Airflow adapter's other pages, in the real application shell. */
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

async function open(page: Page, route: string, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/services/airflow${route}?shell=1&toolbar=0`);
  await page.locator(".app-content .dsui-page").waitFor();
}

const PAGES = [
  ["", ".dsui-failures"],
  ["/assets", ".dsui-record"],
  ["/assets/1", ".dsui-lineage-line"],
  ["/connections", ".dsui-record"],
  ["/variables", ".dsui-record"],
  ["/pools", ".dsui-capacity-card"],
  ["/event-logs", ".dsui-record-day"],
] as const;

for (const [route, ready] of PAGES)
  for (const width of [1440, 820])
    test(`/airflow${route} fits a ${width}px window`, async ({ page }) => {
      await open(page, route, width);
      await expect(page.locator(ready).first()).toBeVisible();
      expect(
        await page
          .locator(".app-content")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(0);
    });

test("home is headed once, and a failure opens its log", async ({ page }) => {
  await open(page, "");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText([
    "Overview",
  ]);
  const failure = page.locator(".dsui-failure-main").first();
  await failure.click();
  await expect(failure).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.locator(".dsui-failure-log [data-error='true']"),
  ).toContainText("FAIL 37");
});

test("a variable's value appears only on request, and hides again", async ({
  page,
}) => {
  await open(page, "/variables");
  await expect(page.locator(".dsui-record-revealed")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Show the value of environment" })
    .click();
  await expect(page.locator(".dsui-record-revealed")).toContainText("on_call");
  await page
    .getByRole("button", { name: "Hide the value of environment" })
    .click();
  await expect(page.locator(".dsui-record-revealed")).toHaveCount(0);
});

test("editing keeps the ID that names the record", async ({ page }) => {
  await open(page, "/connections");
  await page
    .getByRole("button", { name: /More actions for/ })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(
    page.getByRole("dialog").getByLabel("Connection ID"),
  ).toHaveAttribute("readonly", "");
});

test("Airflow's own pool cannot be deleted", async ({ page }) => {
  await open(page, "/pools");
  await page
    .getByRole("button", { name: "More actions for default_pool" })
    .click();
  await expect(page.getByRole("menuitem")).toHaveText(["Edit"]);
});

test("an activity's event filters the log to it", async ({ page }) => {
  await open(page, "/event-logs");
  await page
    .locator(".dsui-record-dressed", { hasText: "failed" })
    .first()
    .click();
  await expect(
    page.getByRole("combobox", { name: "All events" }),
  ).toContainText("failed");
});
