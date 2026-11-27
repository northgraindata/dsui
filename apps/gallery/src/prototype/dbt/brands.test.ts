import { expect, test } from "bun:test";
import { brandOf, brandOfAll } from "./brands";
import { named, resources } from "./project";

test("a logo comes only from what the resource itself names", () => {
  expect(brandOf(named("stripe.charges"))).toBe("stripe");
  expect(brandOf(named("stg_hubspot__deals"))).toBe("hubspot");
  expect(brandOf(named("board_revenue_dashboard"))).toBe("tableau");
  // A model's name is not read: renaming it changes nothing, and one that
  // only reads other models has no logo whatever it is called.
  const renamed = { ...named("stg_stripe__charges"), name: "clean_charges" };
  expect(brandOf(renamed)).toBe("stripe");
  const namedOnly = { ...named("dim_products"), name: "stg_stripe__x" };
  expect(brandOf(namedOnly)).toBeUndefined();
  // The application's own tables, and what mixes several services.
  expect(brandOf(named("app.users"))).toBeUndefined();
  expect(brandOf(named("fct_invoices"))).toBeUndefined();
});

test("a group has a logo only when all of it is one service", () => {
  const keys = (group: string) =>
    resources.filter((item) => item.group === group).map((item) => item.key);
  expect(brandOfAll(keys("sources/stripe"))).toBe("stripe");
  expect(brandOfAll(keys("exposures"))).toBeUndefined();
  expect(brandOfAll(keys("intermediate"))).toBeUndefined();
});

test("every logo kept here is a whole image", async () => {
  const folder = new URL("../shared/brands/", import.meta.url).pathname;
  const files = [...new Bun.Glob("*.{svg,png}").scanSync(folder)];
  expect(files.length).toBeGreaterThan(15);
  for (const file of files) {
    const bytes = await Bun.file(`${folder}${file}`).bytes();
    if (file.endsWith(".png"))
      expect([...bytes.slice(1, 4)]).toEqual([80, 78, 71]);
    else {
      const text = new TextDecoder().decode(bytes);
      expect(text).toContain("</svg>");
      expect(text).not.toMatch(/<script|onload=|href="http/i);
    }
  }
});

test("every service shown has an original logo", async () => {
  const folder = new URL("../shared/brands/", import.meta.url).pathname;
  for (const item of resources) {
    const brand = brandOf(item);
    if (brand)
      expect(
        (await Bun.file(`${folder}${brand}.svg`).exists()) ||
          (await Bun.file(`${folder}${brand}.png`).exists()),
      ).toBe(true);
  }
});
