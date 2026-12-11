/* What belongs to the project: its slots, its bill and the connection. */
import { bytes, count } from "../shared/format";
import { Plot } from "../shared/plot";
import { Gauges } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { Bar, Tiles } from "../shared/records";
import { stamp } from "../shared/time";
import { Panel } from "../shared/ui";
import { access, onDemand, readOnly } from "./access";
import { datasetStorage } from "./catalog-data";
import { days, jobs, LOCATION, PROJECT, shortUser } from "./data";
import { dollars, queryCost, storageCost } from "./money";
import { Header } from "./parts";

/**
 * Each person's share of the jobs listed here, applied to the month's total so
 * that the table adds up to the figure above it.
 */
const spenders = (billedMonth: number, slotMsMonth: number) => {
  const users = new Map<string, { billed: number; slotMs: number }>();
  for (const job of jobs) {
    const spent = users.get(job.user) ?? { billed: 0, slotMs: 0 };
    spent.billed += job.billed;
    spent.slotMs += job.slotMs;
    users.set(job.user, spent);
  }
  const all = [...users.values()];
  const billed = all.reduce((sum, item) => sum + item.billed, 0) || 1;
  const slotMs = all.reduce((sum, item) => sum + item.slotMs, 0) || 1;
  return [...users]
    .map(([user, spent]) => ({
      user,
      billed: (spent.billed / billed) * billedMonth,
      slotMs: (spent.slotMs / slotMs) * slotMsMonth,
    }))
    .sort((a, b) => (onDemand ? b.billed - a.billed : b.slotMs - a.slotMs));
};

type Dataset = (typeof datasetStorage)[number];

const storageFields: Field<Dataset>[] = [
  {
    id: "dataset",
    header: "Dataset",
    width: "minmax(170px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.dataset}</strong>
        <small>{item.project}</small>
      </span>
    ),
  },
  {
    id: "logical",
    header: "Logical",
    width: "100px",
    cell: (item) => bytes(item.logical),
  },
  {
    id: "physical",
    header: "Physical",
    width: "100px",
    cell: (item) => bytes(item.physical),
  },
  {
    id: "cost",
    header: "A month",
    width: "100px",
    cell: (item) => dollars(storageCost(item.stored).logical),
  },
  {
    id: "saving",
    header: "With physical billing",
    width: "190px",
    cell: (item) => {
      const cost = storageCost(item.stored);
      const saved = cost.logical - cost.physical;
      return saved > 0.5 ? (
        <span className="bq-saving">
          {dollars(cost.physical)}, saves {dollars(saved)}
        </span>
      ) : (
        <span>No saving</span>
      );
    },
  },
];

export function Cost() {
  const month = days.slice(-27);
  const billed = month.reduce((sum, day) => sum + day.billed, 0);
  const hours = month.reduce((sum, day) => sum + day.slotHours, 0);
  const storage = datasetStorage.reduce(
    (sum, item) => sum + storageCost(item.stored).logical,
    0,
  );
  const users = spenders(billed, hours * 3_600_000);
  const most = Math.max(
    1,
    ...users.map((u) => (onDemand ? u.billed : u.slotMs)),
  );
  return (
    <>
      <Header art="partitions" title="Cost & usage" />
      <Gauges
        items={[
          onDemand
            ? {
                label: "Queries this month",
                value: dollars(queryCost(billed)),
                note: `${bytes(billed)} billed`,
                path: "/queries?view=grouped",
              }
            : {
                label: "Slot hours this month",
                value: count(hours),
                note: "on reserved and autoscaled slots",
                path: "/queries?view=slots",
              },
          {
            label: "Storage a month",
            value: dollars(storage),
            note: bytes(
              datasetStorage.reduce((sum, item) => sum + item.logical, 0),
            ),
            path: "/catalog",
          },
        ]}
      />
      <Plot
        title={
          onDemand ? "Bytes billed, last 30 days" : "Slot hours, last 30 days"
        }
        fill
        series={[
          onDemand
            ? { id: "value", label: "Billed", show: bytes }
            : { id: "value", label: "Slot hours", show: count },
        ]}
        points={days.map((day) => ({
          id: String(day.day.getTime()),
          at: day.day,
          values: { value: onDemand ? day.billed : day.slotHours },
          to: "/queries",
          note: onDemand ? dollars(queryCost(day.billed)) : stamp(day.day),
        }))}
      />
      <Panel
        title={
          access === "own-jobs" ? "Your usage" : "Usage by user this month"
        }
        flush
      >
        <RecordTable
          items={users}
          fields={[
            {
              id: "user",
              header: "User",
              width: "minmax(220px, 1fr)",
              cell: (item) => (
                <span title={item.user}>{shortUser(item.user)}</span>
              ),
            },
            {
              id: "spent",
              header: onDemand ? "Billed" : "Slot time",
              width: "220px",
              cell: (item) => (
                <span className="rx-share">
                  <Bar
                    share={(onDemand ? item.billed : item.slotMs) / most}
                    label="Share of the largest"
                  />
                  <small>
                    {onDemand
                      ? dollars(queryCost(item.billed))
                      : `${count(Math.round(item.slotMs / 3_600_000))} h`}
                  </small>
                </span>
              ),
            },
          ]}
          keyOf={(item) => item.user}
          minWidth={460}
        />
      </Panel>
      <Panel title="Storage by dataset" flush>
        <RecordTable
          items={datasetStorage}
          fields={storageFields}
          keyOf={(item) => `${item.project}.${item.dataset}`}
          to={(item) =>
            `/catalog?project=${item.project}&dataset=${item.dataset}`
          }
          minWidth={720}
        />
      </Panel>
    </>
  );
}

export function Settings() {
  return (
    <>
      <Header art="deployment" title="Settings" />
      <Tiles
        items={[
          { label: "Project", value: PROJECT },
          { label: "Location", value: LOCATION },
          { label: "Signed in with", value: "Service account" },
          { label: "Maximum bytes billed", value: "1 TiB", note: "Per query" },
          {
            label: "Connection",
            value: readOnly ? "Read-only" : "Read-write",
          },
        ]}
      />
    </>
  );
}
