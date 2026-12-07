/* Which services have their code connected, and which fetches fail. */
import type { z } from "zod";
import { route } from "../model";
import { art } from "./art";
import { ui } from "./host-ui";
import { Source, State, stamp } from "./parts";
import { React } from "./react";
import type { Client, overviewSchema } from "./shared";

type Overview = z.infer<typeof overviewSchema>;
type Service = Overview["services"][number];

export function List({ client, data }: { client: Client; data: Overview }) {
  const { Button, Failures, PageHeading, Panel, RecordRows } = ui;
  const open = (id: string) => client.navigate?.(route(id));
  const failing = data.services.flatMap((service) =>
    service.connections
      .filter((item) => item.status === "error")
      .map((item) => ({
        id: item.id,
        title: `${item.name} could not be fetched`,
        cause: item.error ?? "Fetch failed",
        detail: `${service.name} · ${item.repository} · last fetched ${stamp(item.lastFetchedAt)}`,
        actions: (
          <Button
            size="small"
            variant="ghost"
            aria-label={`Open ${service.name}`}
            onClick={() => open(service.id)}
          >
            Open
          </Button>
        ),
      })),
  );
  return (
    <>
      <PageHeading art={art} title="Code repositories" />
      {/* Only a failure earns the card; otherwise the list says enough. */}
      {failing.length > 0 && (
        <Failures title="Fetch problems" items={failing} />
      )}
      <Panel flush>
        {data.services.length ? (
          <RecordRows<Service>
            items={data.services}
            keyOf={(item) => item.id}
            labelOf={(item) => item.name}
            onOpen={(item) => open(item.id)}
            minWidth={680}
            columns={[
              {
                id: "service",
                header: "Service",
                width: "minmax(200px, 1fr)",
                cell: (item) => (
                  <span className="cr-line">
                    {item.iconUrl ? (
                      <img src={item.iconUrl} alt="" width={22} height={22} />
                    ) : null}
                    <span className="dsui-record-two">
                      <span>{item.name}</span>
                      <small>{item.adapter}</small>
                    </span>
                  </span>
                ),
              },
              {
                id: "code",
                header: "Source code",
                width: "minmax(240px, 1.4fr)",
                cell: (item) =>
                  item.connections.length ? (
                    <span className="cr-repos">
                      {item.connections.slice(0, 3).map((connection) => (
                        <span key={connection.id} className="cr-line">
                          <Source provider={connection.provider} size={14} />
                          {connection.repository}
                        </span>
                      ))}
                      {item.connections.length > 3 ? (
                        <small>and {item.connections.length - 3} more</small>
                      ) : null}
                    </span>
                  ) : (
                    <span className="cr-muted">Not connected</span>
                  ),
              },
              {
                id: "state",
                header: "State",
                width: "140px",
                cell: (item) => {
                  if (!item.connections.length) return <span>-</span>;
                  const has = (...wanted: string[]) =>
                    item.connections.some((entry) =>
                      wanted.includes(entry.status),
                    );
                  return has("error") ? (
                    <State tone="unavailable" label="Needs attention" />
                  ) : has("queued", "syncing") ? (
                    <State tone="running" label="Fetching" />
                  ) : has("ready") ? (
                    <State tone="healthy" label="Up to date" />
                  ) : (
                    <State tone="muted" label="Not fetched" />
                  );
                },
              },
            ]}
          />
        ) : (
          <div className="cr-none">
            <h2>No services yet</h2>
            <p>Add a service to connect its source code.</p>
          </div>
        )}
      </Panel>
    </>
  );
}
