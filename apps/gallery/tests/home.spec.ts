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

async function open(page: Page, stored: Record<string, string> = {}) {
  await page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values))
      sessionStorage.setItem(key, value);
  }, stored);
  await page.goto("/?shell=1&design=new");
  const view = page.locator(".ax-embedded-main");
  await view.locator(".hm-card").first().waitFor();
  return view;
}

for (const width of [1440, 760])
  test(`home does not scroll sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const view = await open(page);
    expect(
      await view.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
    await expect(page.locator(".home-dashboard")).toBeHidden();
  });

test("every connection has a card without its address", async ({ page }) => {
  const view = await open(page);
  await expect(view.locator(".hm-card")).toHaveCount(12);
  await expect(view.getByText("fixture://")).toHaveCount(0);
});

test("the whole card opens its connection", async ({ page }) => {
  const view = await open(page);
  const card = view.getByRole("article", { name: "Airflow" });
  const box = await card.boundingBox();
  await card.click({
    position: { x: (box?.width ?? 0) - 12, y: (box?.height ?? 0) - 8 },
  });
  await expect(page).toHaveURL(/\/services\/airflow$/);
});

test("cards keep one height and show no error text", async ({ page }) => {
  const view = await open(page, { "dsui-gallery-unreachable": "s3" });
  const first = view.locator(".hm-card").first();
  await expect(first).toHaveAttribute("aria-label", "S3");
  await expect(first).toContainText("Unavailable");
  await expect(view.getByText("ETIMEDOUT")).toHaveCount(0);
  const heights = await view
    .locator(".hm-card")
    .evaluateAll((cards) =>
      cards.map((card) => card.getBoundingClientRect().height),
    );
  expect(new Set(heights).size).toBe(1);
});

test("the sidebar's artwork loads", async ({ page }) => {
  await open(page);
  const marks = page.locator("img.navigation-mark");
  await expect(marks).toHaveCount(3);
  for (const mark of await marks.all())
    await expect
      .poll(() => mark.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
});

test("removing a connection is confirmed first", async ({ page }) => {
  const view = await open(page);
  await view.getByRole("button", { name: "Manage Airflow" }).click();
  await page.getByRole("menuitem", { name: "Remove connection" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("remove Airflow?");
  await expect(page).not.toHaveURL(/services/);
});

test("the sidebar shows every connection while there is room", async ({
  page,
}) => {
  await open(page);
  const list = page.getByRole("list", { name: "Connected adapters" });
  // "Connect new" is also a link in the list; count only the connections.
  await expect(list.getByRole("link", { name: /Status:/ })).toHaveCount(12);
  expect(
    await list.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(0);
});

/** The application's own home, as built from the prototype above. */
async function openBuilt(page: Page, stored: Record<string, string> = {}) {
  await page.addInitScript((values) => {
    for (const [key, value] of Object.entries(values))
      sessionStorage.setItem(key, value);
  }, stored);
  await page.goto("/?shell=1&design=old");
  const view = page.locator(".home-dashboard");
  await view.locator(".home-card").first().waitFor();
  return view;
}

for (const width of [1440, 760, 390])
  test(`the built home does not scroll sideways at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const view = await openBuilt(page);
    expect(
      await view.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);
  });

test("the built home leads with what is down, at one height", async ({
  page,
}) => {
  const view = await openBuilt(page, { "dsui-gallery-unreachable": "s3" });
  const first = view.locator(".home-card").first();
  await expect(first).toHaveAttribute("aria-label", "S3");
  await expect(first).toContainText("Unavailable");
  await expect(view.getByText("fixture://")).toHaveCount(0);
  await expect(view.getByRole("link", { name: "Connect adapter" })).toHaveCount(
    0,
  );
  const heights = await view
    .locator(".home-card")
    .evaluateAll((cards) =>
      cards.map((card) => card.getBoundingClientRect().height),
    );
  expect(new Set(heights).size).toBe(1);
});

test("the built home offers the last page opened", async ({ page }) => {
  const view = await openBuilt(page, {
    "dsui.recent-adapter-page": JSON.stringify({
      serviceId: "airflow",
      path: "/dags",
      href: "/services/airflow/dags",
    }),
  });
  await view.getByRole("link", { name: /Continue where you left off/ }).click();
  await expect(page).toHaveURL(/\/services\/airflow\/dags/);
});

test("a menu on the built home opens no connection", async ({ page }) => {
  const view = await openBuilt(page);
  await view.getByRole("button", { name: "Manage Airflow" }).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page.getByRole("dialog")).toContainText("Airflow settings");
  await page.keyboard.press("Escape");
  await view.getByRole("button", { name: "Manage Airflow" }).click();
  await page.getByRole("menuitem", { name: "Remove connection" }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("remove Airflow?");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(view.getByRole("article", { name: "Airflow" })).toBeVisible();
  await expect(page).not.toHaveURL(/services/);
});

test("with nothing connected the built home offers every tool", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("dsui-gallery-connections", "0"),
  );
  await page.goto("/?shell=1&design=old");
  const view = page.locator(".home-dashboard");
  await expect(
    view.getByRole("heading", { name: "Connect your first tool" }),
  ).toBeVisible();
  await expect(view.locator("button.home-tool")).toHaveCount(11);
  await expect(
    view.getByRole("button", { name: "Check connections again" }),
  ).toHaveCount(0);
  await view.getByRole("button", { name: "Connect Airflow" }).click();
  await expect(page.getByRole("dialog")).toContainText("Airflow");
});

test("with few connections the built home offers the other tools", async ({
  page,
}) => {
  const view = await openBuilt(page, { "dsui-gallery-connections": "3" });
  await expect(view.locator("article.home-card")).toHaveCount(3);
  await expect(
    view.getByRole("heading", { name: "Connect more tools" }),
  ).toBeVisible();
  await expect(view.locator("button.home-tool")).toHaveCount(8);
});

test("with four connections the built home offers no tools", async ({
  page,
}) => {
  const view = await openBuilt(page, { "dsui-gallery-connections": "4" });
  await expect(view.locator("article.home-card")).toHaveCount(4);
  await expect(view.locator(".home-tool")).toHaveCount(0);
});

test("checking again shows skeletons in place of old statuses", async ({
  page,
}) => {
  const view = await openBuilt(page);
  const card = view.getByRole("article", { name: "Airflow" });
  const before = await card.boundingBox();
  await view.getByRole("button", { name: "Check connections again" }).click();
  const bone = card.locator(".home-bone");
  await expect(bone).toBeVisible();
  // A bone is drawn by its own shimmer, not by the status dot's flat colour.
  expect(
    await bone.evaluate((el) => getComputedStyle(el).backgroundImage),
  ).toContain("linear-gradient");
  await expect(card).not.toContainText("Connected");
  expect(await card.boundingBox()).toEqual(before);
  await expect(card).toContainText("Connected");
  await expect(card.locator(".home-bone")).toHaveCount(0);
});

test("with no adapter loaded the built home says how to add one", async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("dsui-gallery-connections", "0");
    sessionStorage.setItem("dsui-gallery-adapters", "0");
  });
  await page.goto("/?shell=1&design=old");
  const view = page.locator(".home-dashboard");
  await expect(view.locator("button.home-tool")).toHaveCount(4);
  await view.getByRole("button", { name: "Add PostgreSQL" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("pre")).toContainText(
    "path: packages/adapter-postgresql",
  );
  // Still not loaded, so the instructions stay, also while it checks. The
  // server rereads its configuration for services, so those are asked first.
  const asked: string[] = [];
  await page.exposeFunction("asked", (path: string) => asked.push(path));
  await page.evaluate(() => {
    const original = window.fetch;
    window.fetch = (input, init) => {
      const url = String(input instanceof Request ? input.url : input);
      if (/\/(services|adapters)(\?|$)/.test(url))
        void (window as never as { asked: (v: string) => void }).asked(url);
      return original(input, init);
    };
  });
  await dialog.getByRole("button", { name: "Check again" }).click();
  await expect(dialog.getByRole("button", { name: "Checking…" })).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Check again" }),
  ).toBeVisible();
  await expect(dialog).toContainText("Add PostgreSQL");
  await expect(dialog.getByRole("alert")).toContainText("is still not loaded");
  const first = (part: string) => asked.findIndex((url) => url.includes(part));
  expect(first("services?refresh=true")).toBeGreaterThanOrEqual(0);
  expect(first("services?refresh=true")).toBeLessThan(first("adapters"));
  await page.evaluate(() => sessionStorage.removeItem("dsui-gallery-adapters"));
  await dialog.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("dialog")).toContainText("Connect PostgreSQL");
});
