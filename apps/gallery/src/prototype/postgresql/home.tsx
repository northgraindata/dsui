/* Overview: what is broken, how full the server is and what costs most. */
import { Calm, FailingNow, type Failure } from "../shared/failures";
import { bytes, millis } from "../shared/format";
import { BriefList, Gauges } from "../shared/record-parts";
import { oneLine } from "../shared/records";
import { go, IconButton } from "../shared/ui";
import { access } from "./access";
import { sessions, statements } from "./activity";
import { type Issue, issues } from "./issues";
import { Header, minutesSince, SessionActions, sessionPath } from "./parts";
import { databaseSizes, server } from "./server";

const failureOf = (issue: Issue): Failure => {
  const session = sessions.find((item) => item.pid === issue.pid);
  return {
    id: issue.id,
    title: issue.title,
    streak: 1,
    cause: issue.cause,
    detail: issue.detail,
    strip: null,
    actions: (
      <>
        <IconButton
          icon="external"
          label="Open"
          onClick={() => go(issue.path)}
        />
        {session ? <SessionActions item={session} iconOnly /> : null}
      </>
    ),
    log: [session?.query || issue.cause],
  };
};

const longest = sessions
  .filter((item) => item.state !== "idle")
  .sort((a, b) => Number(a.queryStart) - Number(b.queryStart));

function Figures() {
  const size = databaseSizes.reduce((sum, item) => sum + item.size, 0);
  const [oldest] = sessions
    .filter((item) => item.transactionStart)
    .sort((a, b) => Number(a.transactionStart) - Number(b.transactionStart));
  return (
    <Gauges
      items={[
        {
          label: "Connections",
          value: server.connections,
          note: `of ${server.maxConnections} allowed`,
          share: server.connections / server.maxConnections,
          path: "/queries",
        },
        {
          label: "Cache hit",
          value: `${(server.cacheHit * 100).toFixed(1)}%`,
          note: "of blocks found in memory",
          path: "/queries?show=statements",
        },
        {
          label: "On disk",
          value: bytes(size),
          note: `${databaseSizes.length} databases`,
          path: "/storage",
        },
        {
          label: "Oldest transaction",
          value: oldest?.transactionStart
            ? millis(minutesSince(oldest.transactionStart) * 1000)
            : "None",
          note: oldest ? oldest.application : "",
          path: oldest ? sessionPath(oldest.pid) : "/queries",
        },
      ]}
    />
  );
}

export function Home() {
  const costly = [...statements]
    .sort((a, b) => b.totalMs - a.totalMs)
    .slice(0, 5);
  const most = costly[0]?.totalMs ?? 1;
  return (
    <>
      <Header art="home" title="Overview" />
      {issues.length ? (
        <FailingNow
          total={issues.length}
          failures={issues.slice(0, 3).map(failureOf)}
          all={{ label: "See running queries", path: "/queries" }}
          also={issues
            .slice(3)
            .map((issue) => ({ label: issue.title, path: issue.path }))}
        />
      ) : (
        <Calm
          title="Nothing is failing"
          text="No blocked sessions, inactive slots, failed archiving, lagging replicas, invalid indexes or tables waiting for vacuum."
          action={{ label: "See running queries", path: "/queries" }}
        />
      )}
      <Figures />
      <div className="rx-columns">
        <BriefList
          title="Longest running now"
          all={{ label: "All running", path: "/queries" }}
          items={longest.slice(0, 5).map((item) => ({
            id: String(item.pid),
            path: sessionPath(item.pid),
            code: oneLine(item.query) || "Statement hidden from this role",
            note: `${millis(minutesSince(item.queryStart) * 1000)} · ${item.application} · ${item.user}`,
          }))}
        />
        {access === "monitor" ? (
          <BriefList
            title="Most server time"
            all={{ label: "All statements", path: "/queries?show=statements" }}
            items={costly.map((item) => ({
              id: item.id,
              path: `/queries/statements/${item.id}`,
              code: item.query,
              note: `${item.calls.toLocaleString("en")} calls`,
              figure: {
                text: millis(item.totalMs),
                share: item.totalMs / most,
              },
            }))}
          />
        ) : null}
      </div>
    </>
  );
}
