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

async function open(page: Page, path: string, mode = "cloud") {
  await page.addInitScript(
    (value) => sessionStorage.setItem("dsui-prototype-dbt-mode", value),
    mode,
  );
  const join = path.includes("?") ? "&" : "?";
  await page.goto(`/services/dbt${path}${join}shell=1&design=new`);
  const view = page.locator(".ax-embedded-main");
  await view.locator("h1").first().waitFor();
  return view;
}

const pages = [
  "",
  "/catalog",
  "/catalog/model.acme.fct_invoices",
  "/catalog/source.acme.hubspot.ad_spend",
  "/catalog/exposure.acme.finance_month_close",
  "/tests",
  "/tests/test.acme.assert_mrr_is_never_negative",
  "/runs",
  "/jobs",
  "/docs",
  "/docs/model.acme.fct_invoices",
  "/docs/macro.cents_to_units",
  "/artifacts",
  "/artifacts/manifest.json",
  "/catalog/metric.acme.arr",
];

/** Nothing in an open dialog may reach past its edge, unless it scrolls. */
async function expectInside(page: Page) {
  expect(
    await page.getByRole("dialog").evaluate((dialog) => {
      const edge = dialog.getBoundingClientRect().right;
      return [...dialog.querySelectorAll("*")]
        .filter((element) => !element.closest("[data-dsui-scroll]"))
        .filter((element) => element.getBoundingClientRect().right > edge + 0.5)
        .map((element) => `${element.tagName}.${element.className}`);
    }),
  ).toEqual([]);
}

async function expectFits(page: Page, name: string) {
  expect
    .soft(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
      name,
    )
    .toBeLessThanOrEqual(0);
}

for (const width of [1280, 760])
  test(`every page fits a ${width} px window`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of pages) {
      await open(page, path);
      await expectFits(page, path || "/");
    }
    // A query in the address is not carried into the prototype, so click.
    const view = await open(page, "/catalog");
    await view.getByRole("button", { name: "Lineage", exact: true }).click();
    await view.locator(".gx-card").first().waitFor();
    await expectFits(page, "lineage");
  });

test("the overview names the failures and why, and a calm day", async ({
  page,
}) => {
  const view = await open(page, "");
  const card = view.getByRole("region", { name: "Failing now" });
  await expect(card.locator("article")).toHaveCount(3);
  await expect(card.locator('[aria-expanded="true"]')).toHaveCount(0);
  await expect(card.locator("article").first()).toContainText(
    "invalid identifier 'COUPON_PERCENT_OFF'",
  );
  await page.evaluate(() =>
    sessionStorage.setItem("dsui-prototype-failing", "none"),
  );
  await page.reload();
  await expect(view.getByText("Nothing is failing")).toBeVisible();
});

test("the catalog's list and lineage share one selection", async ({ page }) => {
  const view = await open(page, "/catalog");
  const query = view.getByLabel("Selection", { exact: true });
  await query.fill("1+fct_revenue_daily");
  await expect(view.locator(".gx-count")).toHaveText("3 of 95 resources");
  await view.getByRole("button", { name: "Lineage", exact: true }).click();
  await expect(query).toHaveValue("1+fct_revenue_daily");
  await expect(view.locator(".gx-node")).toHaveCount(3);
  await view.getByRole("button", { name: /^fct_invoices, Error/ }).click();
  await expect(
    view.getByRole("complementary", { name: "Resource fct_invoices" }),
  ).toContainText("invalid identifier");
  await view.getByRole("button", { name: "List", exact: true }).click();
  await expect(query).toHaveValue("1+fct_revenue_daily");
});

test("running a selection says what it will run, per connection", async ({
  page,
}) => {
  const view = await open(page, "/catalog/model.acme.fct_invoices", "local");
  await view.getByRole("button", { name: "Run with downstream" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("status")).toContainText("Runs 3 models");
  await expect(dialog.locator(".db-command")).toHaveText(
    "dbt build --select fct_invoices+ --target dev",
  );
  await dialog.getByLabel("Select").first().fill("nothing_like_this");
  await expect(
    dialog.getByRole("button", { name: "Run", exact: true }),
  ).toBeDisabled();
});

test("a pushed project can be read and not run", async ({ page }) => {
  const view = await open(page, "/catalog/model.acme.fct_invoices", "push");
  await expect(view.getByRole("button", { name: /^Run/ })).toHaveCount(0);
  const nav = page.locator(".ax-embedded-nav");
  await expect(nav.getByRole("button", { name: "Jobs" })).toHaveCount(0);
  await nav.getByRole("button", { name: "Overview" }).click();
  await view.getByRole("button", { name: "CI setup" }).click();
  const dialog = page.getByRole("dialog");
  // Each way of calling the script is a tab, and nothing leaves the dialog.
  for (const [name, text] of [
    ["GitHub Actions", "always()"],
    ["GitLab CI", "after_script"],
    ["Airflow", "BashOperator"],
    ["Any shell", "exit $status"],
  ] as const) {
    await dialog.getByRole("tab", { name }).click();
    await expect(dialog).toContainText(text);
    await expect(dialog).toContainText("/adapters/v1/services/dbt/artifacts/");
    await expectInside(page);
  }
  await page.setViewportSize({ width: 560, height: 800 });
  await expectInside(page);
});

test("a run shows its threads and compares with the run before", async ({
  page,
}) => {
  const view = await open(page, "/runs");
  await view.getByRole("button", { name: /^Failed/ }).click();
  await view
    .getByRole("link", { name: /Error/ })
    .first()
    .locator("strong")
    .first()
    .click();
  await expect(view.getByRole("heading", { name: "8 threads" })).toBeVisible();
  await view.getByRole("button", { name: /^fct_invoices, Error/ }).click();
  await expect(view.locator(".db-picked")).toContainText("on thread");
  await view.getByRole("tab", { name: "Results" }).click();
  await expect(view.locator(".db-compare")).toContainText("Compared with run");
});

test("a test shows the query that finds its failing rows", async ({ page }) => {
  const view = await open(page, "/tests");
  await view.getByRole("button", { name: /^Failed/ }).click();
  await expect(view.locator(".db-test-table .ax-tr")).toHaveCount(2);
  await view
    .getByRole("link", { name: /assert_mrr_is_never_negative/ })
    .locator("strong")
    .click();
  await expect(view.locator(".db-error")).toContainText("3 failing rows");
  await expect(view.locator(".ax-code")).toContainText("where amount");
});

test("the documentation is searched by column and read without run errors", async ({
  page,
}) => {
  const view = await open(page, "/docs");
  await view.getByLabel("Search documentation").fill("fct_invoices");
  await view.getByRole("button", { name: "fct_invoices, Model" }).click();
  const article = view.locator(".db-article");
  await expect(article).toContainText("Do not use it for");
  await expect(article).toContainText("contract enforced");
  await expect(article).not.toContainText("invalid identifier");
  await expect(article.locator(".ax-code")).toHaveCount(0);
  // The gallery's own toolbar floats over the end of the page, so use the keys.
  await article.getByRole("button", { name: "Show compiled" }).press("Enter");
  await expect(article.locator(".ax-code")).toContainText("ANALYTICS.");
  await view.getByLabel("Search documentation").fill("currency");
  await expect(
    view.getByRole("button", { name: /, Column currency$/ }).first(),
  ).toBeVisible();
});

test("sharing outside DSUI asks for a password and says what goes", async ({
  page,
}) => {
  const view = await open(page, "/docs/model.acme.fct_invoices");
  await view.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Copy link" })).toBeEnabled();
  await dialog.getByRole("radio", { name: /and a password/ }).click();
  const create = dialog.getByRole("button", { name: "Create link" });
  await expect(create).toBeDisabled();
  await dialog.getByLabel("Password").fill("long-enough-1");
  await expect(create).toBeEnabled();
  // The riskier extras start off.
  for (const box of await dialog.getByRole("checkbox").all())
    await expect(box).not.toBeChecked();
  await expect(dialog).toContainText("Run results and errors are never");
  await expectInside(page);
});

test("artifacts say which file is old and which is missing", async ({
  page,
}) => {
  const view = await open(page, "/artifacts");
  await expect(
    view.getByRole("link", { name: "catalog.json, Older than the manifest" }),
  ).toBeVisible();
  await expect(view).toContainText("Without it: no graph summary");
  await expect(view.getByRole("link", { name: /graph_summary/ })).toHaveCount(
    0,
  );
  await view
    .getByRole("link", { name: /^manifest.json/ })
    .locator("strong")
    .click();
  await expect(view).toContainText("--defer --state");
});

test("a resource shows its service's logo only when it names one", async ({
  page,
}) => {
  const view = await open(page, "/catalog");
  const query = view.getByLabel("Selection", { exact: true });
  await query.fill("source:stripe.charges app.users board_revenue_dashboard");
  const row = (name: string) =>
    view.getByRole("link", {
      name: new RegExp(`^${name.replace(".", "\\.")},`),
    });
  await expect(
    row("stripe.charges").getByRole("img", { name: "Source, Stripe" }),
  ).toBeVisible();
  await expect(
    row("board_revenue_dashboard").getByRole("img", {
      name: "Exposure, Tableau",
    }),
  ).toBeVisible();
  await expect(
    row("app.users").getByRole("img", { name: "Source", exact: true }),
  ).toBeVisible();
  // With or without a logo, the glyph is centred and so is its tile.
  for (const name of ["stripe.charges", "app.users"]) {
    const off = await row(name).evaluate((element) => {
      const middle = (target: Element | null) => {
        const box = target?.getBoundingClientRect() as DOMRect;
        return [box.x + box.width / 2, box.y + box.height / 2] as const;
      };
      const mark = element.querySelector(".db-mark");
      const [x, y] = middle(mark);
      const [glyphX, glyphY] = middle(
        mark?.querySelector(":scope > svg") ?? null,
      );
      const [, dotY] = middle(element.querySelector(".ax-dot"));
      return [glyphX - x, glyphY - y, y - dotY].map(Math.abs);
    });
    for (const distance of off) expect(distance).toBeLessThanOrEqual(0.5);
  }
});

test("the front page links names and draws only what the project says", async ({
  page,
}) => {
  const view = await open(page, "/docs");
  await expect(
    view.getByRole("heading", { name: "How data flows" }),
  ).toBeVisible();
  const box = await view.locator(".db-hero .db-search").boundingBox();
  expect(box?.width).toBeGreaterThan(600);
  // A name in the project's own overview opens its page.
  await view.locator(".db-prose .db-ref", { hasText: "fct_invoices" }).click();
  await expect(
    view.getByRole("heading", { level: 1, name: "fct_invoices" }),
  ).toBeVisible();
  await expect(
    view.getByRole("group", { name: "Depends on" }).getByRole("button"),
  ).toHaveCount(3);
  await view
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("button", { name: "marts/finance" })
    .click();
  await expect(view.locator(".db-listing button")).toHaveCount(7);
});
