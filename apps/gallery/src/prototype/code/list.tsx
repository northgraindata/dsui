/* Which services have their code connected, and which fetches fail. */
import { Art } from "../shared/art";
import { FailingNow, type Failure } from "../shared/failures";
import { RecordTable } from "../shared/record-table";
import { stamp } from "../shared/time";
import { go, Header, IconButton, Panel } from "../shared/ui";
import { LIST, servicePath, services } from "./data";
import { Source } from "./parts";

function Problems() {
  const failures: Failure[] = services.flatMap((service) =>
    service.connections
      .filter((item) => item.status === "failed")
      .map((item) => ({
        id: item.id,
        title: `${item.name} could not be fetched`,
        streak: 0,
        cause: item.error ?? "Fetch failed",
        detail: `${service.name} · ${item.repository} · last fetched ${stamp(item.fetchedAt)}`,
        strip: null,
        actions: (
          <IconButton
            icon="right"
            label={`Open ${service.name}`}
            onClick={() => go(servicePath(service.id))}
          />
        ),
        log: [item.error ?? ""],
      })),
  );
  /* Only a failure earns the card; otherwise the list says enough. */
  return failures.length ? (
    <FailingNow
      title="Fetch problems"
      total={failures.length}
      failures={failures}
      all={{ label: "All services", path: LIST }}
    />
  ) : null;
}

export function List() {
  return (
    <>
      <Header
        art={<Art name="artifacts" size={52} />}
        title="Code repositories"
      />
      <Problems />
      <Panel flush>
        <RecordTable
          items={services}
          keyOf={(item) => item.id}
          to={(item) => servicePath(item.id)}
          label={(item) => item.name}
          minWidth={720}
          fields={[
            {
              id: "service",
              header: "Service",
              width: "minmax(220px, 1fr)",
              cell: (item) => (
                <span className="cd-service">
                  <img src={item.icon} alt="" width={22} height={22} />
                  <span className="rx-two">
                    <strong>{item.name}</strong>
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
                  <span className="cd-repos">
                    {item.connections.slice(0, 3).map((connection) => (
                      <span key={connection.id}>
                        <Source provider={connection.provider} size={14} />
                        {connection.repository}
                      </span>
                    ))}
                    {item.connections.length > 3 ? (
                      <small>and {item.connections.length - 3} more</small>
                    ) : null}
                  </span>
                ) : (
                  <span className="cd-muted">Not connected</span>
                ),
            },
            {
              id: "state",
              header: "State",
              width: "140px",
              cell: (item) => {
                if (!item.connections.length) return "-";
                const failed = item.connections.some(
                  (connection) => connection.status === "failed",
                );
                const busy = item.connections.some(
                  (connection) => connection.status === "syncing",
                );
                return (
                  <span
                    className="cd-state"
                    data-state={
                      failed ? "failed" : busy ? "running" : "success"
                    }
                  >
                    {failed
                      ? "Needs attention"
                      : busy
                        ? "Fetching"
                        : "Up to date"}
                  </span>
                );
              },
            },
          ]}
        />
      </Panel>
    </>
  );
}
