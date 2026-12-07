/* Every status page, and which one has something wrong. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { art } from "../art";
import { type StatusPageSummary, statusPageListSchema } from "../contract";
import { ui } from "../host-ui";
import { React } from "../react";
import { PageDialog } from "./dialogs";
import { pagePath } from "./format";
import { useResource } from "./hooks";
import { pageStyles, State, stamp } from "./shared";

export function StatusPagesPage({ client }: ComponentProps) {
  const list = useResource(client, "status-pages", {}, statusPageListSchema);
  const [creating, setCreating] = React.useState(false);
  const { Button, PageHeading, Panel, RecordRows } = ui;
  const data = list.data;
  const create = data?.canCreate ? (
    <Button onClick={() => setCreating(true)}>New status page</Button>
  ) : null;
  return (
    <div className="stp-page">
      <style>{pageStyles}</style>
      <PageHeading
        art={art}
        title="Status pages"
        actions={data?.items.length ? create : undefined}
      />
      {(list.error || data?.healthError) && (
        <p className="stp-error" role="alert">
          {list.error ?? data?.healthError}
        </p>
      )}
      {data && !data.healthAvailable && !data.healthError && (
        <p className="stp-quiet">
          Enable Service health for automatic status and uptime. You can publish
          notices without it.
        </p>
      )}
      {!data && !list.error && <p role="status">Loading status pages…</p>}
      {data &&
        (data.items.length ? (
          <Panel flush>
            <RecordRows<StatusPageSummary>
              items={data.items}
              keyOf={(page) => page.slug}
              labelOf={(page) => page.name}
              onOpen={(page) => client.navigate(pagePath.statusPage(page.slug))}
              minWidth={760}
              columns={[
                {
                  id: "page",
                  header: "Page",
                  width: "minmax(220px, 1fr)",
                  cell: (page) => (
                    <span className="dsui-record-two">
                      <span>{page.name}</span>
                      <small>{page.description ?? `/${page.slug}`}</small>
                    </span>
                  ),
                },
                {
                  id: "status",
                  header: "Status",
                  width: "190px",
                  cell: (page) => <State status={page.status} />,
                },
                {
                  id: "components",
                  header: "Components",
                  width: "100px",
                  cell: (page) => <span>{page.components}</span>,
                },
                {
                  id: "notices",
                  header: "Open notices",
                  width: "110px",
                  cell: (page) => <span>{page.activeNotices || "-"}</span>,
                },
                {
                  id: "updated",
                  header: "Updated",
                  width: "130px",
                  cell: (page) => <span>{stamp(page.updatedAt)}</span>,
                },
              ]}
            />
          </Panel>
        ) : (
          <Panel>
            <div className="stp-none">
              <h2>No status page yet</h2>
              <p>
                {data.canCreate
                  ? "Give a team one place that says whether what they rely on works."
                  : "No status pages you can see yet."}
              </p>
              {create}
            </div>
          </Panel>
        ))}
      {creating && (
        <PageDialog
          client={client}
          onClose={() => setCreating(false)}
          onSaved={(slug) => client.navigate(pagePath.statusPage(slug))}
        />
      )}
    </div>
  );
}
