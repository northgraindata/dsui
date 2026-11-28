/* One statement from the query history, as a row. */
import { bytes, millis } from "../shared/format";
import { type Field, RecordTable } from "../shared/record-table";
import { Dot, oneLine } from "../shared/records";
import { stampSeconds } from "../shared/time";
import type { Query } from "./data";
import { queryPath } from "./parts";

export const statusOf: Record<Query["status"], [tone: string, label: string]> =
  {
    SUCCESS: ["success", "Succeeded"],
    FAIL: ["failed", "Failed"],
    RUNNING: ["running", "Running"],
    QUEUED: ["up_for_retry", "Queued"],
  };

const fields: Field<Query>[] = [
  {
    id: "status",
    width: "8px",
    cell: (item) => (
      <Dot tone={statusOf[item.status][0]} label={statusOf[item.status][1]} />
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
    width: "minmax(220px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <code>{oneLine(item.sql)}</code>
        {item.error ? <em>{item.error.message.split("\n").pop()}</em> : null}
        {item.status === "QUEUED" ? (
          <small>Waiting for the warehouse</small>
        ) : null}
      </span>
    ),
  },
  {
    id: "user",
    header: "User",
    width: "150px",
    cell: (item) => (
      <span className="rx-two">
        <span>{item.user}</span>
        <small>{item.warehouse}</small>
      </span>
    ),
  },
  {
    id: "duration",
    header: "Duration",
    width: "80px",
    cell: (item) => millis(item.ms),
  },
  {
    id: "bytes",
    header: "Scanned",
    width: "86px",
    cell: (item) => (item.bytes ? bytes(item.bytes) : "-"),
  },
];

export function QueryList({ items }: { items: readonly Query[] }) {
  return (
    <RecordTable
      className="sf-queries"
      items={items}
      fields={fields}
      keyOf={(item) => item.id}
      to={(item) => queryPath(item.id)}
      minWidth={820}
    />
  );
}
