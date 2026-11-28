/* One statement DSUI ran, as a row. */
import { millis } from "../shared/format";
import { type Field, RecordTable } from "../shared/record-table";
import { Dot, oneLine } from "../shared/records";
import { stampSeconds } from "../shared/time";
import type { Run } from "./activity";
import { runPath } from "./parts";

const fields: Field<Run>[] = [
  {
    id: "state",
    width: "8px",
    cell: (item) => (
      <Dot
        tone={item.error ? "failed" : "success"}
        label={item.error ? item.error.kind : "Succeeded"}
      />
    ),
  },
  {
    id: "started",
    header: "Started",
    width: "130px",
    cell: (item) => <span className="rx-time">{stampSeconds(item.at)}</span>,
  },
  {
    id: "query",
    header: "Query",
    width: "minmax(240px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <code>{oneLine(item.sql)}</code>
        {item.error ? <em>{item.error.kind}</em> : null}
      </span>
    ),
  },
  {
    id: "duration",
    header: "Duration",
    width: "90px",
    cell: (item) => millis(item.ms),
  },
  {
    id: "rows",
    header: "Rows",
    width: "80px",
    cell: (item) => (item.error ? "-" : item.rows.toLocaleString("en")),
  },
];

export function RunList({ items }: { items: readonly Run[] }) {
  return (
    <RecordTable
      className="dk-runs"
      items={items}
      fields={fields}
      keyOf={(item) => item.id}
      to={(item) => runPath(item.id)}
      minWidth={700}
    />
  );
}
