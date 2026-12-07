/*
 * Shapes taken from real artifacts: a dbt 1.12.7 project with domain folders
 * that depend on each other and no `__overview__` of its own.
 */
import { expect, test } from "bun:test";
import { layersOf } from "./layers";
import { readmeOf } from "./readme";

const model = (folder: string, name: string, ...deps: string[]) => ({
  key: name,
  folder,
  deps,
});

test("layers follow the dependencies, whatever the folders are called", () => {
  expect(
    layersOf([
      model("zulu", "a"),
      model("alpha", "b", "a"),
      model("mike", "c", "b"),
      model("kilo", "d", "a"),
    ]),
  ).toEqual({ ordered: true, steps: [["zulu"], ["alpha", "kilo"], ["mike"]] });
});

test("folders that depend on each other get no direction", () => {
  // billing/revenue uses people/contact_list, and people/top_payers uses it.
  const found = layersOf([
    model("billing", "clean_charges"),
    model("billing", "revenue", "clean_charges", "contact_list"),
    model("people", "contact_list"),
    model("people", "top_payers", "revenue"),
    model("", "time_spine"),
  ]);
  expect(found.ordered).toBe(false);
  expect(found.steps).toEqual([["", "billing", "people"]]);
});

test("a project without its own overview is named, not welcomed by dbt", () => {
  expect(readmeOf(undefined, "odd_shop")).toEqual({
    title: "odd_shop",
    lead: "",
    rest: "",
  });
  // Free text is kept as written when it has no title.
  expect(readmeOf("## Setup\n\nRun it.", "odd_shop")).toEqual({
    title: "odd_shop",
    lead: "",
    rest: "## Setup\n\nRun it.",
  });
});
