/* One query job, as a row. */
import { bytes, millis } from "../shared/format";
import { type Field, RecordTable } from "../shared/record-table";
import { Dot, oneLine } from "../shared/records";
import { stampSeconds } from "../shared/time";
import { onDemand } from "./access";
import { type Job, shortUser } from "./data";
import { dollars, queryCost } from "./money";
import { queryPath } from "./parts";

export const statusOf: Record<Job["status"], [tone: string, label: string]> = {
  DONE: ["success", "Succeeded"],
  ERROR: ["failed", "Failed"],
  RUNNING: ["running", "Running"],
  PENDING: ["up_for_retry", "Pending"],
};

export const slotTime = (ms: number) => (ms ? millis(ms) : "-");

const fields: Field<Job>[] = [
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
        {item.error ? <em>{item.error.message}</em> : null}
        {item.status === "PENDING" ? <small>Waiting for slots</small> : null}
      </span>
    ),
  },
  {
    id: "user",
    header: "User",
    width: "150px",
    cell: (item) => (
      <span className="rx-two">
        <span title={item.user}>{shortUser(item.user)}</span>
        <small>{item.source}</small>
      </span>
    ),
  },
  {
    id: "duration",
    header: "Duration",
    width: "80px",
    cell: (item) => millis(item.ms),
  },
  onDemand
    ? {
        id: "billed",
        header: "Billed",
        width: "100px",
        cell: (item) =>
          item.cacheHit ? (
            "Cached"
          ) : item.billed ? (
            <span className="rx-two">
              <span>{bytes(item.billed)}</span>
              <small>{dollars(queryCost(item.billed))}</small>
            </span>
          ) : (
            "-"
          ),
      }
    : {
        id: "slots",
        header: "Slot time",
        width: "100px",
        cell: (item) => (item.cacheHit ? "Cached" : slotTime(item.slotMs)),
      },
];

export function QueryList({ items }: { items: readonly Job[] }) {
  return (
    <RecordTable
      items={items}
      fields={fields}
      keyOf={(item) => item.id}
      to={(item) => queryPath(item.id)}
      minWidth={820}
    />
  );
}
