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
  // Monaco is fetched while the page runs. Without it the SDK shows its own
  // highlighted input, which behaves the same offline and on every machine.
  await page.route("https://esm.sh/**", (route) => route.abort());
});
test.afterEach(() => {
  expect(problems).toEqual([]);
});

async function open(page: Page, path: string, access = "both") {
  await page.addInitScript(
    (value) => sessionStorage.setItem("dsui-prototype-shaper-access", value),
    access,
  );
  await page.goto(`/services/shaper${path}?shell=1&design=new`);
  const view = page.locator(".ax-embedded-main");
  await view.locator("h1").first().waitFor();
  return view;
}

const pages = [
  "",
  "/dashboards",
  "/dashboards/orders",
  "/dashboards/new",
  "/tasks",
  "/tasks/sync-ad-spend",
  "/tasks/new",
  "/query",
  "/users",
  "/keys",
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

test("a filter changes what the widgets show", async ({ page }) => {
  const view = await open(page, "/dashboards/orders");
  const total = view.getByRole("region", { name: "Total" }).locator("strong");
  const before = await total.textContent();
  await view.getByRole("button", { name: "web", exact: true }).click();
  await expect(total).not.toHaveText(before ?? "");
  await view.getByRole("button", { name: "Reset" }).click();
  await expect(total).toHaveText(before ?? "");
});

test("the preview follows the SQL and keeps the last good one", async ({
  page,
}) => {
  const view = await open(page, "/dashboards/orders");
  await view.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = view.getByRole("textbox", { name: "Dashboard SQL" });
  await editor.fill("SELECT 'Total'::LABEL;\nSELECT 1;");
  await editor.press("ControlOrMeta+Enter");
  await expect(view.getByRole("region", { name: "Total" })).toBeVisible();
  await expect(view.getByRole("region", { name: "Per day" })).toHaveCount(0);
  await editor.fill("SELECT * FROM missing_sales;");
  await editor.press("ControlOrMeta+Enter");
  await expect(view.getByRole("alert")).toContainText("missing_sales");
  await expect(view.getByRole("region", { name: "Total" })).toBeVisible();
  await expect(view.getByRole("button", { name: "Save" })).toBeDisabled();
});

test("Run now confirms and shows where the task stops", async ({ page }) => {
  const view = await open(page, "/tasks/sync-ad-spend");
  await view.getByRole("button", { name: "Run now" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Changes they make to data stay");
  await dialog.getByRole("button", { name: "Run now" }).click();
  await expect(dialog.getByRole("status")).toHaveText(
    "Failed at statement 1 of 3",
  );
  await expect(dialog).toContainText("2 later statements were not run.");
});

test("deleting a folder with content needs its name", async ({ page }) => {
  const view = await open(page, "/dashboards");
  await view
    .getByRole("link", { name: "Folder Sales" })
    .getByRole("button", { name: "Delete folder" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("12 dashboards and 11 tasks");
  const confirm = dialog.getByRole("button", { name: "Delete folder" });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("textbox").fill("Sales");
  await expect(confirm).toBeEnabled();
});

test("an API key alone cannot do what needs a user", async ({ page }) => {
  const view = await open(page, "/tasks/sync-ad-spend", "key");
  await expect(view.getByRole("button", { name: "Run now" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await expect(view.getByRole("note")).toContainText("needs a Shaper user");
  await expect(page.getByRole("button", { name: "API keys" })).toHaveCount(0);
});

test("a user alone cannot run single statements", async ({ page }) => {
  const view = await open(page, "/query", "user");
  await expect(
    view.getByRole("heading", { name: "SQL needs an API key" }),
  ).toBeVisible();
});

test("a SQL result can be saved as a dashboard", async ({ page }) => {
  const view = await open(page, "/query");
  await view.getByRole("button", { name: "Run", exact: false }).first().click();
  await expect(view.getByText("100 rows", { exact: true })).toBeVisible();
  await view.getByRole("button", { name: "Save as dashboard" }).click();
  await expect(
    view.getByRole("heading", { name: "New dashboard" }),
  ).toBeVisible();
  await expect(
    view.getByRole("textbox", { name: "Dashboard SQL" }),
  ).toHaveValue(/FROM orders/);
});

test("the SQL page highlights, inserts columns and runs without a cap", async ({
  page,
}) => {
  const view = await open(page, "/query");
  await expect(
    view.locator(".dsui-sql-token-keyword", { hasText: "SELECT" }),
  ).toBeVisible();
  const editor = view.getByRole("textbox", { name: "SQL statement" });
  await editor.fill("SELECT * FROM orders ORDER BY ");
  await view.getByRole("button", { name: "amount DOUBLE" }).click();
  await expect(editor).toHaveValue(/ORDER BY amount$/);
  await editor.press("ControlOrMeta+Enter");
  await expect(view.getByText("2400 rows")).toBeVisible();
});

test("a new key is shown with its warning", async ({ page }) => {
  const view = await open(page, "/keys");
  await view.getByRole("button", { name: "New key" }).click();
  const dialog = page.getByRole("dialog");
  const create = dialog.getByRole("button", { name: "Create key" });
  await expect(create).toBeDisabled();
  await dialog.getByRole("textbox", { name: "Name" }).fill("Reports");
  await dialog.getByRole("checkbox", { name: /deploy:dry-run/ }).check();
  await create.click();
  await expect(dialog).toContainText("It cannot be shown again.");
  await expect(dialog.locator("code")).toContainText("shaperkey.");
});
