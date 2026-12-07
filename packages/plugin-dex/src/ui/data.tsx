/** The raw Dex results: tables, metrics, plans and the diagram source. */
import { z } from "zod";
import type { ViewKind } from "../views";
import { type Client, useResource } from "./client";
import { when } from "./format";
import { ui } from "./host-ui";
import { React } from "./react";

const MAX_ROWS = 200;

const rowsSchema = z.array(
  z.record(z.union([z.string(), z.number(), z.null()])),
);
const statusSchema = z.array(
  z.object({
    status: z.string(),
    message: z.string(),
    checked: z.string(),
    dataFrom: z.string(),
  }),
);
const diagramSchema = z.object({ mermaid: z.string() });

const TABLES = {
  inventory: [
    ["object", "Object"],
    ["type", "Type"],
    ["rows", "Rows (estimate)"],
    ["columns", "Columns"],
  ],
  semantic: [
    ["metric", "Metric"],
    ["type", "Type"],
    ["label", "Label"],
    ["description", "Description"],
    ["dimensions", "Dimensions"],
  ],
  plans: [
    ["plan", "Plan"],
    ["intent", "Intent"],
    ["files", "Files"],
    ["created", "Created"],
    ["state", "State"],
  ],
  coverage: [
    ["model", "Model"],
    ["tested", "Tested"],
    ["tests", "Tests"],
    ["failing", "Failing"],
  ],
  incidents: [
    ["subject", "Subject"],
    ["severity", "Severity"],
    ["state", "State"],
  ],
} as const;

function Freshness({
  client,
  projectId,
  view,
}: {
  client: Client;
  projectId: string;
  view: ViewKind;
}) {
  const { data } = useResource(
    client,
    "view-status",
    { projectId, view },
    statusSchema,
  );
  const status = data?.[0];
  if (!status) return null;
  return (
    <p className="dx-muted">
      {status.dataFrom
        ? `Data from ${when(status.dataFrom)}`
        : "No data yet. Run a check."}
      {status.status !== "ok" && status.message ? ` · ${status.message}` : ""}
    </p>
  );
}

export function DataTable({
  client,
  projectId,
  view,
  open,
}: {
  client: Client;
  projectId: string;
  view: keyof typeof TABLES;
  /** Opens the detail page of a row's object; only tables have one. */
  open?: (object: string) => void;
}) {
  const { Panel, RecordRows, SearchField, Toolbar } = ui;
  const [search, setSearch] = React.useState("");
  const { data, error } = useResource(
    client,
    "view-rows",
    { projectId, view },
    rowsSchema,
  );
  const columns = TABLES[view];
  const term = search.trim().toLowerCase();
  const matches = (data ?? []).filter(
    (row) =>
      !term ||
      Object.values(row).some((value) =>
        String(value ?? "")
          .toLowerCase()
          .includes(term),
      ),
  );
  return (
    <>
      <Toolbar>
        <SearchField label="Search" value={search} onChange={setSearch} />
      </Toolbar>
      <Freshness client={client} projectId={projectId} view={view} />
      {error && (
        <p role="alert" className="dx-error">
          {error}
        </p>
      )}
      <Panel flush={matches.length > 0}>
        {matches.length > 0 ? (
          <RecordRows
            items={matches.slice(0, MAX_ROWS)}
            keyOf={(row) => JSON.stringify(row)}
            onOpen={
              open && (view === "inventory" || view === "semantic")
                ? (row) => {
                    const key = view === "inventory" ? row.object : row.metric;
                    if (typeof key === "string") open(key);
                  }
                : undefined
            }
            minWidth={560}
            columns={columns.map(([id, label]) => ({
              id,
              header: label,
              width: "minmax(100px, 1fr)",
              cell: (row: Record<string, string | number | null>) =>
                row[id] ?? "—",
            }))}
          />
        ) : (
          <p className="dx-muted">{data ? "Nothing to show." : "Loading…"}</p>
        )}
      </Panel>
      {matches.length > MAX_ROWS && (
        <p className="dx-muted">
          Showing {MAX_ROWS} of {matches.length}. Search to narrow the list.
        </p>
      )}
    </>
  );
}

export function Diagram({
  client,
  projectId,
}: {
  client: Client;
  projectId: string;
}) {
  const { Button, Panel } = ui;
  const { data, error } = useResource(
    client,
    "diagram",
    { projectId },
    diagramSchema,
  );
  const [copied, setCopied] = React.useState(false);
  return (
    <>
      <Freshness client={client} projectId={projectId} view="diagram" />
      {error && (
        <p role="alert" className="dx-error">
          {error}
        </p>
      )}
      <Panel
        title="Mermaid ER diagram source"
        aside={
          <Button
            size="small"
            variant="secondary"
            disabled={!data}
            onClick={() => {
              if (data)
                void navigator.clipboard
                  ?.writeText(data.mermaid)
                  .then(() => setCopied(true));
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        }
      >
        <pre className="dx-code">{data?.mermaid ?? "Loading…"}</pre>
      </Panel>
    </>
  );
}
