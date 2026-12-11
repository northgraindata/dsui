import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import type { ColumnsPanelProps } from "../primitives/columns-panel";
import { type ComponentProps, componentProps } from "../runtime";
import { WorkbenchIcon } from "./icons";
import { parseQueryResult } from "./query-editor/query-result";
import { actionId } from "./row-action";
import { Segments } from "./segments";
import { useData } from "./use-data";

interface Column {
  name: string;
  type: string;
  badges?: string[];
  examples?: string;
  compression?: string;
}
export default function ColumnsPanelView({ client, node }: ComponentProps) {
  const props = componentProps<ColumnsPanelProps>(node);
  const { data, error } = useData<Column[]>(client, props?.source);
  const { data: indexes } = useData<{ name: string }[]>(client, props?.indexes);
  const [view, setView] = useState("storage");
  const [summary, setSummary] = useState<Record<string, unknown>[]>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  if (!props) return null;
  const parentOf = (name: string) =>
    props.nested ? name.slice(0, Math.max(0, name.lastIndexOf("."))) : "";
  const parents = new Set(data?.map((column) => parentOf(column.name)));
  const visible = (name: string): boolean => {
    const parent = parentOf(name);
    return !parent || (open.has(parent) && visible(parent));
  };
  const toggle = (name: string) => {
    const next = new Set(open);
    if (!next.delete(name)) next.add(name);
    setOpen(next);
  };
  const showStorage = props.storage && view === "storage";
  const run = async () => {
    if (!props.summarize) return;
    setBusy(true);
    setFailure("");
    try {
      const response = await client.executeAction({
        actionId: actionId(props.summarize),
        input: props.input,
      });
      if (response.status !== "success")
        throw new Error(response.message ?? "Could not summarize values");
      setSummary(parseQueryResult(response.data).rows);
    } catch (cause) {
      setFailure(
        cause instanceof Error ? cause.message : "Could not summarize values",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="dsui-columns-panel">
      {indexes?.length ? (
        <div className="dsui-columns-indexes">
          {indexes.map((index) => (
            <span key={index.name}>
              Index&nbsp; <code>{index.name}</code>
            </span>
          ))}
        </div>
      ) : null}
      <div className="dsui-columns-toolbar">
        {props.storage ? (
          <Segments
            label="Show"
            value={view}
            onChange={setView}
            options={[
              { value: "storage", label: "Storage" },
              { value: "values", label: "Values" },
            ]}
          />
        ) : null}
        {props.summarize && !showStorage && !summary ? (
          <>
            <Button
              variant="secondary"
              size="small"
              disabled={busy}
              onClick={() => void run()}
            >
              <WorkbenchIcon name="bolt" size={13} />
              {busy ? "Summarizing…" : "Summarize values"}
            </Button>
            <small>{props.summarizeNote ?? "Reads all rows"}</small>
          </>
        ) : null}
      </div>
      {error || failure ? <p role="alert">{error ?? failure}</p> : null}
      {!data ? (
        <p aria-busy="true">Loading columns…</p>
      ) : (
        <div className="dsui-columns-scroll">
          <table>
            <thead>
              <tr>
                <th>Column</th>
                <th>Type</th>
                <th>Examples</th>
                {showStorage ? (
                  <th>Compression</th>
                ) : summary ? (
                  <>
                    <th>Min</th>
                    <th>Max</th>
                    <th>Distinct ≈</th>
                    <th>Null</th>
                  </>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {data
                .filter((column) => visible(column.name))
                .map((column) => {
                  const stats = summary?.find(
                    (row) => row.column_name === column.name,
                  );
                  return (
                    <tr key={column.name}>
                      <td>
                        {props.nested ? (
                          <span
                            className="dsui-columns-name"
                            style={{
                              paddingLeft: `${(column.name.split(".").length - 1) * 18}px`,
                            }}
                          >
                            {parents.has(column.name) ? (
                              <button
                                type="button"
                                aria-expanded={open.has(column.name)}
                                aria-label={`Fields of ${column.name}`}
                                onClick={() => toggle(column.name)}
                              >
                                <WorkbenchIcon
                                  name={
                                    open.has(column.name)
                                      ? "chevron-down"
                                      : "chevron-right"
                                  }
                                  size={12}
                                />
                              </button>
                            ) : null}
                            <code>{column.name.split(".").at(-1)}</code>
                          </span>
                        ) : (
                          <code>{column.name}</code>
                        )}{" "}
                        {column.badges?.map((badge) => (
                          <span className="dsui-record-tag" key={badge}>
                            {badge}
                          </span>
                        ))}
                      </td>
                      <td>
                        <code>{column.type}</code>
                      </td>
                      <td>
                        {column.examples
                          ? [...new Set(column.examples.split(" · "))].map(
                              (example) => (
                                <code
                                  className="dsui-columns-example"
                                  key={example}
                                >
                                  {example}
                                </code>
                              ),
                            )
                          : "-"}
                      </td>
                      {showStorage ? (
                        <td>{column.compression || "-"}</td>
                      ) : summary ? (
                        <>
                          <td>{String(stats?.min ?? "-")}</td>
                          <td>{String(stats?.max ?? "-")}</td>
                          <td>{String(stats?.approx_unique ?? "-")}</td>
                          <td>
                            {stats?.null_percentage == null
                              ? "-"
                              : `${String(stats.null_percentage)}%`}
                          </td>
                        </>
                      ) : null}
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
