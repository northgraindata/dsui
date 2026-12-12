/* Overview: whether the data is current and whether queries behave. */
import { FailingNow, type Failure } from "../shared/failures";
import { millis } from "../shared/format";
import { BriefList } from "../shared/record-parts";
import { RecordTable } from "../shared/record-table";
import { oneLine } from "../shared/records";
import { Strip } from "../shared/strip";
import { stamp } from "../shared/time";
import { go, IconButton, Panel } from "../shared/ui";
import { stale } from "./catalog-data";
import { jobs, shortUser } from "./data";
import { Header, objectPath, queryPath } from "./parts";
import { issues } from "./pipeline-data";

const failureOf = (issue: (typeof issues)[number]): Failure => ({
  id: issue.id,
  title: issue.title,
  streak: issue.history
    ? issue.history.length - 1 - issue.history.lastIndexOf(true)
    : 1,
  cause: issue.cause,
  detail: issue.where,
  strip: issue.history ? (
    <Strip
      summary={`Last ${issue.history.length} runs`}
      marks={issue.history.map((ok, at) => ({
        id: at,
        tone: ok ? "success" : "failed",
        tip: <strong>{ok ? "Succeeded" : "Failed"}</strong>,
      }))}
    />
  ) : null,
  actions: (
    <IconButton icon="external" label="Open" onClick={() => go(issue.path)} />
  ),
  log: [issue.cause],
});

function Stale() {
  const tables = stale();
  if (!tables.length) return null;
  return (
    <Panel title="Tables that are behind" flush>
      <RecordTable
        items={tables}
        fields={[
          {
            id: "name",
            header: "Table",
            width: "minmax(220px, 1fr)",
            cell: (item) => (
              <span className="rx-two">
                <strong>{item.name}</strong>
                <small>{item.dataset}</small>
              </span>
            ),
          },
          {
            id: "last",
            header: "Last changed",
            width: "160px",
            cell: (item) => stamp(item.altered),
          },
          {
            id: "usual",
            header: "Usually",
            width: "130px",
            cell: (item) => `Every ${item.every} h`,
          },
        ]}
        keyOf={(item) => item.key}
        to={(item) => objectPath(item.key)}
        minWidth={540}
      />
    </Panel>
  );
}

export function Home() {
  const slow = jobs.filter((job) => job.insights);
  const live = jobs.filter(
    (job) => job.status === "RUNNING" || job.status === "PENDING",
  );
  return (
    <>
      <Header art="home" title="Overview" />
      {issues.length ? (
        <FailingNow
          total={issues.length}
          failures={issues.slice(0, 3).map(failureOf)}
          all={{ label: "See pipelines", path: "/pipelines" }}
        />
      ) : null}
      <Stale />
      <div className="rx-columns">
        {slow.length ? (
          <BriefList
            title="Slower than usual"
            all={{ label: "All queries", path: "/queries" }}
            items={slow.map((job) => ({
              id: job.id,
              path: queryPath(job.id),
              code: oneLine(job.sql),
              note: `${millis(job.ms)} · ${job.insights?.[0]}`,
            }))}
          />
        ) : null}
        <BriefList
          title="Running and pending"
          all={{ label: "All running", path: "/queries?show=running" }}
          items={live.map((job) => ({
            id: job.id,
            path: queryPath(job.id),
            code: oneLine(job.sql),
            note: `${job.status === "PENDING" ? "Pending" : "Running"} ${millis(job.ms)} · ${shortUser(job.user)}`,
          }))}
        />
      </div>
    </>
  );
}
