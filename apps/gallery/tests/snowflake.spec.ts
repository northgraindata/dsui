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

async function open(page: Page, path = "", access = "full") {
  await page.addInitScript((value) => {
    sessionStorage.setItem("dsui-prototype-snowflake-access", value);
  }, access);
  await page.goto(`/services/snowflake${path}?shell=1&design=new`);
  const view = page.locator(".ax-embedded-main");
  await view.locator("h1").first().waitFor();
  return view;
}

const pages = [
  "",
  "/queries",
  "/catalog",
  "/catalog/ANALYTICS.MARTS.FCT_ORDERS",
  "/ingestion",
  "/transformation",
  "/transformation/ANALYTICS.MARTS.REFRESH_REVENUE_TASK",
  "/catalog/RAW.SHOPIFY.LANDING",
  "/governance",
  "/sql",
  "/compute",
  "/compute/BI_WH",
  "/cost",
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

test("a healthy account says so and counts nothing", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("dsui-prototype-failing", "none");
  });
  const view = await open(page);
  await expect(
    view.getByRole("heading", { name: "Nothing is failing" }),
  ).toBeVisible();
  await expect(page.locator(".ax-embedded-nav b")).toHaveCount(0);
});

test("nothing that costs credits is read before it is asked for", async ({
  page,
}) => {
  const view = await open(page, "/catalog/ANALYTICS.MARTS.FCT_ORDERS");
  await expect(view.locator(".rx-examples")).toHaveCount(0);
  await view.getByRole("tab", { name: "Data" }).click();
  await expect(view.locator(".wb-grid")).toHaveCount(0);
  await expect(view.getByText("DEV_WH")).toBeVisible();
  await view.getByRole("button", { name: "Load rows" }).click();
  await expect(view.locator(".wb-grid")).toBeVisible();
});

test("a run's profile shows where the time went, inside its panel", async ({
  page,
}) => {
  const view = await open(page, "/queries");
  await view
    .getByRole("textbox", { name: "Search query text or ID" })
    .fill("SEGMENT.EVENTS WHERE");
  await view
    .locator(".sf-queries .ax-tr")
    .filter({ has: page.getByRole("img", { name: "Succeeded" }) })
    .first()
    .click();
  await expect(
    view.getByRole("heading", { name: "Where the time went" }),
  ).toBeVisible();
  const outer = await view.locator(".pf-profile").boundingBox();
  for (const section of await view
    .locator(".pf-profile-side :is(section, button, dd)")
    .all()) {
    const box = await section.boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
      (outer?.x ?? 0) + (outer?.width ?? 0) + 1,
    );
  }
  const rows = await view
    .locator(".rx-tiles div", { hasText: "Rows" })
    .locator("dd")
    .innerText();
  await expect(view.locator(".pf-edge small").first()).toHaveText(
    `${rows} rows`,
  );
});

test("a plan has no figures", async ({ page }) => {
  const view = await open(page, "/sql");
  await view.getByRole("button", { name: "Explain" }).click();
  await expect(view.locator(".pf-operator").first()).toBeVisible();
  await expect(view.getByText("Where the time went")).toHaveCount(0);
});

test("without account usage the page says what to grant", async ({ page }) => {
  const view = await open(page, "/cost", "no-usage");
  await expect(view.getByText("GRANT IMPORTED PRIVILEGES")).toBeVisible();
});

test("a read-only connection refuses changes and writes", async ({ page }) => {
  const view = await open(page, "/compute", "readonly");
  await expect(
    view.getByRole("button", { name: "Suspend" }).first(),
  ).toHaveAttribute("aria-disabled", "true");
  await page.locator(".ax-embedded-nav button", { hasText: "SQL" }).click();
  await view
    .getByRole("textbox", { name: "SQL statement" })
    .fill("DELETE FROM ANALYTICS.MARTS.FCT_ORDERS");
  await view.getByRole("button", { name: /^Run/ }).click();
  await expect(view.getByRole("alert")).toContainText("read-only");
});

test("only a suspended task can be resumed, only a root executed", async ({
  page,
}) => {
  const view = await open(page, "/transformation");
  await expect(view.getByRole("button", { name: "Resume task" })).toHaveCount(
    1,
  );
  const child = view
    .locator(".sf-tasks .ax-tr")
    .filter({ hasText: "REFRESH_REVENUE_TASK" })
    .first();
  await expect(child.getByRole("button", { name: "Execute task" })).toHaveCount(
    0,
  );
});

test("a failed task shows its graph and why it no longer runs", async ({
  page,
}) => {
  const view = await open(page);
  await page
    .locator(".ax-embedded-nav button", { hasText: "Transformation" })
    .click();
  await view.locator(".sf-tasks .ax-tr").first().click();
  await expect(view.locator(".gx-node").first()).toBeVisible();
  await expect(view.locator(".gx-node")).toHaveCount(6);
  // The whole chain is in the window, from its first task to its last.
  const window = await view.locator(".gx-canvas").boundingBox();
  for (const node of await view.locator(".gx-node").all()) {
    const box = await node.boundingBox();
    expect(box?.x ?? 0).toBeGreaterThanOrEqual(window?.x ?? 0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
      (window?.x ?? 0) + (window?.width ?? 0),
    );
  }
  await expect(
    view.getByRole("button", { name: "Retry failed" }),
  ).toBeVisible();
});

test("a stalled pipe is found from the overview", async ({ page }) => {
  const view = await open(page);
  await view
    .getByRole("button", { name: /^Pipe stalled/ })
    .first()
    .waitFor();
  await page
    .locator(".ax-embedded-nav button", { hasText: "Ingestion" })
    .click();
  await view.getByRole("tab", { name: "Pipes" }).click();
  await expect(view.locator(".sf-pipes .ax-tr").first()).toContainText(
    "Stalled execution error",
  );
});

test("data is loaded from a stage after a preview", async ({ page }) => {
  const view = await open(page, "/ingestion");
  await view.getByRole("button", { name: "Load data" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("DEV_WH")).toBeVisible();
  await dialog
    .getByRole("button", { name: "ANALYTICS.FINANCE.UPLOADS" })
    .click();
  await expect(
    dialog.getByRole("button", { name: /cost_centres\.xlsx/ }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: /fx_rates\.csv/ }).click();
  await expect(dialog.getByRole("textbox")).toHaveValue(
    "@ANALYTICS.FINANCE.UPLOADS/fx_rates.csv",
  );
  await dialog.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(dialog.getByText("first 50 rows")).toBeVisible();
});

test("a read-only connection cannot load data", async ({ page }) => {
  const view = await open(page, "/ingestion", "readonly");
  await expect(view.getByRole("button", { name: "Load data" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
});

test("objects without rows have no data tabs", async ({ page }) => {
  const view = await open(page, "/catalog/ANALYTICS.STAGING.ORDERS_STREAM");
  await expect(view.getByRole("tab")).toHaveText(["Details", "DDL"]);
  await expect(view.getByRole("alert")).toContainText("Stream is stale");
});

test("every sidebar count is on the overview", async ({ page }) => {
  await open(page);
  const counts = await page.locator(".ax-embedded-nav b").allInnerTexts();
  const total = counts.reduce((sum, value) => sum + Number(value), 0);
  await expect(page.locator(".ax-failures header b")).toHaveText(String(total));
});

test("the queue the overview names is the one the queries show", async ({
  page,
}) => {
  const view = await open(page);
  await expect(view.getByText("23 queries queued on BI_WH")).toBeVisible();
  await page.locator(".ax-embedded-nav button", { hasText: "Queries" }).click();
  await view.getByText(/^Running/).click();
  const waiting = view
    .locator(".sf-queries .ax-tr")
    .filter({ hasText: "Waiting for the warehouse" });
  await view.getByRole("combobox", { name: "Any warehouse" }).click();
  await page.getByRole("option", { name: "BI_WH" }).click();
  await expect(waiting).toHaveCount(23);
});
