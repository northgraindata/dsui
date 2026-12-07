/* The gallery's dbt project: what dbt 1.12 wrote for a small real project. */
import { defineFixtures } from "../../ui-fixtures/src";
import type { ProjectData } from "../src/data";
import { parseDocs } from "../src/docs/model";
import { parseFreshness, parseInvocation, parseProject } from "../src/project";
import { artifactRows } from "../src/views/artifacts";
import { catalogView } from "../src/views/catalog";
import {
  runHeader,
  runResults,
  runTimeline,
  testHeader,
  testHistory,
  testSql,
  testTrouble,
} from "../src/views/details";
import { overview } from "../src/views/home";
import { viewOf } from "../src/views/index";
import { runPage, testPage } from "../src/views/lists";
import { resourceView } from "../src/views/resource";
import catalog from "../test/artifacts/catalog.json";
import manifest from "../test/artifacts/manifest.json";
import results from "../test/artifacts/run_results.json";
import sources from "../test/artifacts/sources.json";

const run = parseInvocation(results);

const data: ProjectData = {
  project: parseProject(manifest, catalog),
  runs: [{ ...run, cause: "Run on the host", jobId: "", detailed: true }],
  freshness: parseFreshness(sources),
};

const view = viewOf(data);
const empty = viewOf({ runs: [], freshness: [] });
const MODEL = "model.shop.fct_orders";
const TEST = "test.shop.assert_amount_not_negative";
const page = { limit: 100, offset: 0, search: "" };
const at = (rows: number) => (rows ? view : empty);

export default defineFixtures({
  params: { key: MODEL, id: run.id, artifactName: "manifest.json" },
  resources: {
    "overview-page": ({ rows }) => [
      overview(at(rows), "local", ["/srv/dbt/shop", "dbt 1.12.7"], new Map()),
    ],
    "catalog-view": ({ rows }) => [catalogView(at(rows), "local")],
    "test-list": ({ rows }) =>
      testPage(at(rows), {
        ...page,
        state: "",
        kind: "",
        severity: "",
        group: "",
      }),
    "run-list": ({ rows }) =>
      runPage(at(rows), {
        ...page,
        state: "",
        job: "",
        command: "",
        target: "",
      }),
    "job-list": () => ({ items: [], total: 0 }),
    "failing-model-count": () => 0,
    "failing-test-count": ({ rows }) => (rows ? 1 : 0),
    "has-jobs": () => false,
    "run-options": () => ({ method: "local", jobs: [], target: "dev" }),
    "run-plan": () => ({ known: true, models: 8, tests: 5 }),
    "test-history": () => testHistory(view, MODEL),
    "test-header": () => [testHeader(view, TEST)],
    "test-trouble": () => testTrouble(view, TEST),
    "test-sql": () => testSql(view, TEST),
    "run-header": () => [runHeader(view, run.id, new Map())],
    "run-node-results": () =>
      runResults(view, {
        id: run.id,
        limit: 25,
        offset: 0,
        search: "",
        state: "",
        order: "",
      }),
    "run-timeline": () => runTimeline(view, run.id),
    "artifact-list": () =>
      artifactRows(
        [
          ["manifest.json", manifest],
          ["catalog.json", catalog],
          ["run_results.json", results],
          ["sources.json", sources],
        ].map(([name, data]) => ({
          name: name as "manifest.json",
          path: `target/${name}`,
          present: true,
          data: data as Record<string, unknown>,
          bytes: JSON.stringify(data).length,
          origin: `target/${name}`,
        })),
      ),
    "artifact-header": () => [
      {
        name: "manifest.json",
        description: "Catalog, lineage, SQL, tests and documentation",
        facts: [{ kind: "state", label: "Current", tone: "healthy" }],
      },
    ],
    "artifact-summary": () => ({ Models: "6", Tests: "5" }),
    "artifact-excerpt": () => [{ json: JSON.stringify(manifest.metadata) }],
    docs: () => parseDocs(parseProject(manifest, catalog), manifest, catalog),
    "docs-sql": () => [{ raw: "select 1", compiled: "select 1" }],
    "run-files": () => [
      { name: "run_results.json", runId: "1", note: "This run's results" },
    ],
    "run-controls": () => ({ controls: [] }),
    "resource-view": ({ rows }) => {
      const view = at(rows);
      return view.byKey.has("model.shop.fct_orders")
        ? [resourceView(view, "model.shop.fct_orders")]
        : [];
    },
    "run-failures": () => [],
    "run-log": () => [{ log: "Done. PASS=8 WARN=0 ERROR=1 SKIP=6 TOTAL=15" }],
  },
});
