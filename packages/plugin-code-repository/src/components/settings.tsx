/* The code behind one service. */
import type { z } from "zod";
import { type Connection, route } from "../model";
import { art } from "./art";
import { ConnectDialog } from "./form";
import { ui } from "./host-ui";
import { providerNames, Source, State, stamp, statuses } from "./parts";
import { React } from "./react";
import { action, type Client, type overviewSchema } from "./shared";

type Overview = z.infer<typeof overviewSchema>;

export function Settings({
  service,
  client,
  providers,
  refresh,
}: {
  service: Overview["services"][number];
  client: Client;
  providers: Overview["providers"];
  refresh: () => void;
}) {
  const [editing, setEditing] = React.useState<Connection | "new">();
  const [asking, setAsking] = React.useState<{
    kind: "refresh" | "remove";
    item: Connection;
  }>();
  const [error, setError] = React.useState<string>();
  const { Button, ConfirmDialog, PageHeading, Panel } = ui;
  const perform = async (id: string, item: Connection) => {
    setError(undefined);
    try {
      await action(client, id, {
        serviceId: service.id,
        connectionId: item.id,
      });
      refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Operation failed");
    }
  };
  const connect = (
    <Button onClick={() => setEditing("new")}>Connect code</Button>
  );
  return (
    <>
      <PageHeading
        art={service.iconUrl ?? art}
        title={service.name}
        subtitle={service.adapter}
        crumbs={[
          {
            label: "Code repositories",
            onOpen: () => client.navigate?.("/overview"),
          },
        ]}
        actions={service.connections.length ? connect : undefined}
      />
      {error && (
        <p role="alert" className="cr-error">
          {error}
        </p>
      )}
      {service.connections.map((item) => (
        <Panel
          key={item.id}
          title={
            <span className="cr-line">
              <Source provider={item.provider} />
              {item.name}
            </span>
          }
          aside={
            <State
              {...(statuses[item.status] ?? {
                tone: "muted",
                label: item.status,
              })}
            />
          }
        >
          <dl className="cr-facts">
            <div>
              <dt>{providerNames[item.provider]}</dt>
              <dd>{item.repository}</dd>
            </div>
            {item.branch ? (
              <div>
                <dt>Branch</dt>
                <dd>{item.branch}</dd>
              </div>
            ) : null}
            <div>
              <dt>Folder</dt>
              <dd>{item.folder || "Whole repository"}</dd>
            </div>
            <div>
              <dt>Version</dt>
              <dd>
                <code>{item.version?.slice(0, 12) ?? "-"}</code>
              </dd>
            </div>
            <div>
              <dt>Last fetched</dt>
              <dd>{stamp(item.lastFetchedAt)}</dd>
            </div>
          </dl>
          {item.error ? <p className="cr-failed">{item.error}</p> : null}
          {item.instructions ? (
            <p className="cr-muted">{item.instructions}</p>
          ) : null}
          <div className="cr-actions">
            <Button
              variant="secondary"
              size="small"
              onClick={() => client.navigate?.(route(service.id, item.id))}
            >
              Browse code
            </Button>
            <Button
              variant="secondary"
              size="small"
              disabled={item.status === "queued" || item.status === "syncing"}
              onClick={() => setAsking({ kind: "refresh", item })}
            >
              Fetch now
            </Button>
            {item.configKey ? (
              <span className="cr-muted">Managed in plugin configuration</span>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="small"
                  aria-label={`Edit ${item.name}`}
                  onClick={() => setEditing(item)}
                >
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="small"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => setAsking({ kind: "remove", item })}
                >
                  Remove
                </Button>
              </>
            )}
          </div>
        </Panel>
      ))}
      {!service.connections.length && (
        <Panel>
          <div className="cr-none">
            <h2>Connect this service to its code</h2>
            <p>
              Choose a repository or local folder to browse the source behind
              this service.
            </p>
            {connect}
          </div>
        </Panel>
      )}
      {editing !== undefined && (
        <ConnectDialog
          serviceId={service.id}
          serviceName={service.name}
          item={editing === "new" ? undefined : editing}
          client={client}
          providers={providers}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            refresh();
          }}
        />
      )}
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(open) => (open ? undefined : setAsking(undefined))}
          title={
            asking.kind === "refresh"
              ? `Fetch ${asking.item.name} now?`
              : `Remove ${asking.item.name}?`
          }
          description={
            asking.kind === "refresh"
              ? "The saved code is replaced with the newest version."
              : "The connection and its saved code are removed. The repository is not touched."
          }
          confirmLabel={asking.kind === "refresh" ? "Fetch now" : "Remove"}
          {...(asking.kind === "remove" ? { tone: "danger" as const } : {})}
          onConfirm={() => perform(asking.kind, asking.item)}
        />
      )}
    </>
  );
}
