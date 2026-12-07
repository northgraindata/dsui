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

async function open(page: Page, path = "", connection = "file") {
  await page.addInitScript((value) => {
    sessionStorage.setItem("dsui-prototype-duckdb-connection", value);
  }, connection);
  await page.goto(`/services/duckdb${path}?shell=1&design=new`);
  const view = page.locator(".ax-embedded-main");
  await view.locator("h1").first().waitFor();
  return view;
}

const pages = [
  "",
  "/queries",
  "/catalog",
  "/catalog/warehouse.marts.fct_orders",
  "/sql",
  "/storage",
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

test("a healthy instance says so", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("dsui-prototype-failing", "none");
  });
  const view = await open(page);
  await expect(
    view.getByRole("heading", { name: "No query has failed" }),
  ).toBeVisible();
});

test("only a Quack server shows what runs on it", async ({ page }) => {
  const local = await open(page, "/queries");
  await expect(local.getByText("All", { exact: true })).toBeVisible();
  await expect(local.getByText(/^Running/)).toHaveCount(0);
});

test("a Quack server lists running statements and asks before logging", async ({
  page,
}) => {
  const view = await open(page, "/queries", "quack");
  await view.getByText(/^Running/).click();
  await expect(view.locator(".dk-sessions .ax-tr")).toHaveCount(3);
  await view.getByText("All", { exact: true }).click();
  await view.getByText("All clients", { exact: true }).click();
  await view.getByRole("button", { name: "Turn on logging" }).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    "changes the server for everyone",
  );
});

test("a run is profiled locally, and on a server only when asked", async ({
  page,
}) => {
  const view = await open(page, "/sql");
  await view.getByRole("button", { name: /^Run/ }).click();
  await view.getByText("Profile", { exact: true }).click();
  await expect(view.locator(".pf-operator")).toHaveCount(5);
  await expect(
    view.getByRole("button", { name: "Explain analyze" }),
  ).toHaveCount(0);
});

test("a grouped result has one row for each group, in order", async ({
  page,
}) => {
  const view = await open(page, "/sql");
  await view.getByRole("button", { name: /^Run/ }).click();
  const rows = view.locator(".wb-grid tbody tr[data-index]");
  await expect(rows).toHaveCount(4);
  const cells = await rows.locator("td:nth-child(3)").allInnerTexts();
  expect(cells.map(Number)).toEqual(cells.map(Number).sort((a, b) => b - a));
  const plans = await rows.locator("td:nth-child(2)").allInnerTexts();
  expect(new Set(plans).size).toBe(4);
});

test("a server's run has no profile until it is analyzed", async ({ page }) => {
  const view = await open(page, "/sql", "quack");
  await view.getByRole("button", { name: /^Run/ }).click();
  await expect(view.getByText("Profile", { exact: true })).toHaveCount(0);
  await view.getByRole("button", { name: "Explain analyze" }).click();
  await expect(view.getByRole("heading", { name: "Profile" })).toBeVisible();
});

test("loading a file goes through the browser, a preview and a name", async ({
  page,
}) => {
  const view = await open(page, "/catalog");
  await view.getByRole("button", { name: "Load data" }).click();
  const dialog = page.getByRole("dialog");
  const next = dialog.getByRole("button", { name: "Preview", exact: true });
  await expect(next).toBeDisabled();
  await dialog.getByRole("button", { name: /^reference$/ }).click();
  await expect(
    dialog.getByRole("button", { name: /plan_prices\.xlsx/ }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: /fx_rates\.parquet/ }).click();
  await next.click();
  await expect(dialog.getByText("first 50 rows")).toBeVisible();
  await expect(dialog.getByRole("textbox")).toHaveValue("fx_rates");
  expect(
    await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0);
  await dialog.getByRole("button", { name: "Back" }).click();
  await expect(
    dialog.getByRole("button", { name: /fx_rates\.parquet/ }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("a typed path that is not there says so", async ({ page }) => {
  const view = await open(page, "/catalog");
  await view.getByRole("button", { name: "Load data" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("/data/nope.csv");
  await dialog.getByRole("textbox").press("Enter");
  await expect(dialog.getByRole("alert")).toContainText("No files found");
});

for (const [service, path] of [
  ["duckdb", "/catalog/warehouse.marts.fct_orders"],
  ["clickhouse", "/catalog/events.events"],
])
  test(`${service} summarizes values only when asked`, async ({ page }) => {
    await page.goto(`/services/${service}${path}?shell=1&design=new`);
    const view = page.locator(".ax-embedded-main");
    await view.getByText("Values", { exact: true }).click();
    await expect(view.getByText(/^Reads all .* rows$/)).toBeVisible();
    await expect(view.getByText("Distinct ≈")).toHaveCount(0);
    await view.getByRole("button", { name: "Summarize values" }).click();
    await expect(view.getByText("Distinct ≈")).toBeVisible();
  });

test("an extension says why it cannot be unloaded", async ({ page }) => {
  const view = await open(page, "/extensions");
  await view.getByRole("button", { name: /^parquet/ }).click();
  await expect(view.getByText("It is part of DuckDB.")).toBeVisible();
  await expect(view.getByRole("button", { name: "Unload" })).toHaveCount(0);
});

test("a memory database says that nothing is kept", async ({ page }) => {
  const view = await open(page, "/storage", "memory");
  await expect(view.getByText("Nothing is kept")).toBeVisible();
});

test("each column shows a few of its values", async ({ page }) => {
  const view = await open(page, "/catalog/warehouse.marts.fct_orders");
  const rows = view.locator(".rx-table .ax-tr");
  await expect(rows.first()).toBeVisible();
  for (const row of await rows.all())
    await expect(row.locator(".rx-examples code").first()).not.toBeEmpty();
});

test("a definition is colored as SQL", async ({ page }) => {
  const view = await open(page, "/catalog/warehouse.marts.fct_orders");
  await view.getByRole("tab", { name: "DDL" }).click();
  await expect(
    view.locator(".dsui-sql-token-keyword", { hasText: /^CREATE$/ }).first(),
  ).toBeVisible();
});

test("a button inside a form does only its own work", async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    document.addEventListener(
      "submit",
      (event) =>
        seen.push(String((event as SubmitEvent).submitter?.textContent)),
      true,
    );
  });
  await page.goto("/services/duckdb/catalog?shell=1&design=new");
  const view = page.locator(".ax-embedded-main");
  await view.getByRole("button", { name: "Load data" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("/data/exports/revenue.parquet");
  await dialog.getByRole("button", { name: "Preview", exact: true }).click();
  await dialog.getByRole("button", { name: "Back" }).click();
  await expect(
    dialog.getByRole("navigation", { name: "Folder" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { seen: string[] }).seen),
  ).toEqual(["Preview"]);
});
