import { expect, test } from "bun:test";
import { dagListPage } from "../src/pages/dag-list";
import { runListPage } from "../src/pages/run-list";

/** The table of a page rendered for an address with this query. */
function pagedOf(page: typeof runListPage, query: string) {
  const nodes = page.render({
    params: {},
    query: new URLSearchParams(query),
    stores: {} as never,
  }) as unknown as {
    props: { component?: string; props?: { paged?: { initial?: unknown } } };
  }[];
  return nodes.find((node) => node.props.component === "table")?.props.props
    ?.paged;
}

test("a link opens a list with the filter it asks for", () => {
  expect(pagedOf(runListPage, "state=failed")?.initial).toEqual({
    state: "failed",
  });
  expect(pagedOf(dagListPage, "latest=failed")?.initial).toEqual({
    latest: "failed",
  });
});

test("a value the list does not offer is ignored", () => {
  expect(pagedOf(runListPage, "state=exploded&other=1")?.initial).toEqual({});
});
