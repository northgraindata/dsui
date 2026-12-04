/* Single queries, the latest first, and what one of them did. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { bytes, millis } from "../shared/format";
import {
  Choice,
  Empty,
  Search,
  Segments,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { ProfileView } from "../shared/profile";
import { CodePanel } from "../shared/record-parts";
import { Pill, Tiles } from "../shared/records";
import { stampSeconds } from "../shared/time";
import { go, Panel } from "../shared/ui";
import { type Query, queries } from "./data";
import { Change, Header, sqlPath, warehousePath } from "./parts";
import { profileOf } from "./profile-data";
import { QueryList, statusOf } from "./query-list";

const live = (q: Query) => q.status === "RUNNING" || q.status === "QUEUED";

export function Queries({ query }: { query: URLSearchParams }) {
  const wanted = query.get("show") ?? "";
  const [show, setShow] = useState(
    wanted === "running" || wanted === "failed" ? wanted : "all",
  );
  const [filters, setFilters] = useRemembered("sf:queries", {
    text: "",
    user: "",
    warehouse: "",
  });
  const rows = queries.filter(
    (q) =>
      (show === "all" ||
        (show === "running" ? live(q) : q.status === "FAIL")) &&
      (!filters.user || q.user === filters.user) &&
      (!filters.warehouse || q.warehouse === filters.warehouse) &&
      `${q.id} ${q.sql}`.toLowerCase().includes(filters.text.toLowerCase()),
  );
  const { visible, pager } = usePages(
    "sf:queries",
    rows,
    JSON.stringify([show, filters]),
  );
  const running = queries.filter(live);
  return (
    <>
      <Header art="performance" title="Queries" />
      <Toolbar>
        <Segments
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: "All" },
            {
              value: "running",
              label: "Running",
              tone: running.some((q) => q.status === "QUEUED")
                ? "up_for_retry"
                : "running",
              count: running.length,
            },
            { value: "failed", label: "Failed" },
          ]}
        />
      </Toolbar>
      <Toolbar>
        <Search
          label="Search query text or ID"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Any user"
          value={filters.user}
          options={unique(queries.map((q) => q.user))}
          onChange={(user) => setFilters({ ...filters, user })}
        />
        <Choice
          all="Any warehouse"
          value={filters.warehouse}
          options={unique(queries.map((q) => q.warehouse))}
          onChange={(warehouse) => setFilters({ ...filters, warehouse })}
        />
      </Toolbar>
      <Panel flush>
        <QueryList items={visible} />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ text: "", user: "", warehouse: "" })}
          />
        )}
      </Panel>
    </>
  );
}

export function QueryPage({ item }: { item: Query }) {
  const [tone, label] = statusOf[item.status];
  const profile = item.status === "SUCCESS" ? profileOf(item) : undefined;
  return (
    <>
      <Header
        art="performance"
        title="Query"
        crumbs={[["Queries", "/queries"]]}
        meta={
          <>
            <Pill tone={tone} label={label} />
            <span>{stampSeconds(item.at)}</span>
            <span>{item.user}</span>
            <button
              type="button"
              className="ax-link"
              onClick={() => go(warehousePath(item.warehouse))}
            >
              {item.warehouse}
            </button>
            <code>{item.id}</code>
          </>
        }
        actions={
          live(item) ? (
            <Change
              icon="stop"
              label="Cancel query"
              title="Cancel this query?"
              description="Snowflake is asked to stop it."
            />
          ) : undefined
        }
      />
      {item.error ? (
        <pre className="rx-error" role="alert">
          {item.error.code}: {item.error.message}
        </pre>
      ) : null}
      <Tiles
        items={[
          { label: "Duration", value: millis(item.ms) },
          ...(item.queuedMs
            ? [{ label: "Queued", value: millis(item.queuedMs) }]
            : []),
          ...(item.status === "SUCCESS"
            ? [
                { label: "Scanned", value: bytes(item.bytes) },
                { label: "Rows", value: item.rows.toLocaleString("en") },
              ]
            : []),
        ]}
      />
      <CodePanel title="Query" what="Query" text={item.sql}>
        <Button
          type="button"
          variant="secondary"
          size="small"
          onClick={() => go(sqlPath(item.sql))}
        >
          Open in SQL
        </Button>
      </CodePanel>
      {profile ? (
        <Panel title="Profile">
          <ProfileView profile={profile} timeLabel="Time, from its share" />
        </Panel>
      ) : null}
    </>
  );
}
