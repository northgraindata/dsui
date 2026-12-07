/* One status page: what works now, what is being done and what happened. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { art } from "../art";
import {
  type NoticeView,
  type StatusComponentView,
  type StatusPageDetail,
  servicesSchema,
  statusPageDetailSchema,
} from "../contract";
import { ui } from "../host-ui";
import { React } from "../react";
import { NoticeDialog, PageDialog, stageNames } from "./dialogs";
import { pagePath, percent } from "./format";
import { useAction, useResource } from "./hooks";
import { pageStyles, State, stamp, statusNames, tones } from "./shared";

function OpenNotice({
  page,
  notice,
  canPost,
  onUpdate,
  onResolve,
}: {
  page: StatusPageDetail;
  notice: NoticeView;
  canPost: boolean;
  onUpdate: () => void;
  onResolve: () => void;
}) {
  const { Button } = ui;
  const affected = page.components
    .filter((item) => notice.componentIds.includes(item.id))
    .map((item) => item.name)
    .join(", ");
  return (
    <section
      className="stp-notice"
      data-impact={notice.impact}
      aria-label={notice.title}
    >
      <header>
        <div>
          <h2>{notice.title}</h2>
          <small>
            {statusNames[notice.impact]} · {affected || "Whole page"} · since{" "}
            {stamp(notice.createdAt)}
            {notice.source ? ` · via ${notice.source}` : ""}
          </small>
        </div>
        {canPost && (
          <>
            <Button variant="secondary" size="small" onClick={onUpdate}>
              Post update
            </Button>
            <Button variant="secondary" size="small" onClick={onResolve}>
              Resolve
            </Button>
          </>
        )}
      </header>
      <ol>
        {notice.updates.map((update) => (
          <li key={update.id}>
            <strong>{stageNames[update.status]}</strong>
            <p>{update.message}</p>
            <small>
              {stamp(update.time)}
              {update.author && update.author !== "local"
                ? ` · ${update.author}`
                : ""}
            </small>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function StatusPageView({ client, node }: ComponentProps) {
  const props = (node.kind === "custom" ? node.props.props : undefined) as
    | { slug?: string }
    | undefined;
  const slug = props?.slug ?? "";
  const detail = useResource(
    client,
    "status-page",
    { slug },
    statusPageDetailSchema,
  );
  const services = useResource(client, "services", {}, servicesSchema);
  const [dialog, setDialog] = React.useState<"edit" | "new" | NoticeView>();
  const [resolving, setResolving] = React.useState<NoticeView>();
  const action = useAction(client, detail.reload);
  const { Button, Calm, ConfirmDialog, PageHeading, Panel, RecordRows, Strip } =
    ui;
  const data = detail.data;
  const back = {
    label: "Status pages",
    onOpen: () => client.navigate(pagePath.statusPages),
  };
  if (!data)
    return (
      <div className="stp-page">
        <style>{pageStyles}</style>
        <PageHeading art={art} title="Status page" crumbs={[back]} />
        {detail.error ? (
          <p className="stp-error" role="alert">
            {detail.error}
          </p>
        ) : (
          <p role="status">Loading…</p>
        )}
      </div>
    );
  const names = new Map(
    (services.data?.items ?? []).map((item) => [item.id, item.name]),
  );
  return (
    <div className="stp-page">
      <style>{pageStyles}</style>
      <PageHeading
        art={art}
        title={data.page.name}
        crumbs={[back]}
        {...(data.page.description ? { subtitle: data.page.description } : {})}
        actions={
          <>
            {data.can.edit && (
              <Button variant="secondary" onClick={() => setDialog("edit")}>
                Edit
              </Button>
            )}
            {data.can.post && (
              <Button onClick={() => setDialog("new")}>New notice</Button>
            )}
          </>
        }
      />
      {(detail.error || action.error || data.healthError) && (
        <p className="stp-error" role="alert">
          {detail.error ?? action.error ?? data.healthError}
        </p>
      )}
      {!data.healthAvailable && !data.healthError && (
        <p className="stp-quiet">
          Enable Service health for automatic status and uptime. You can publish
          notices without it.
        </p>
      )}
      {data.active.length ? (
        data.active.map((notice) => (
          <OpenNotice
            key={notice.id}
            page={data}
            notice={notice}
            canPost={data.can.post}
            onUpdate={() => setDialog(notice)}
            onResolve={() => setResolving(notice)}
          />
        ))
      ) : data.status === "operational" ? (
        <Calm
          title="All systems operational"
          text={`Updated ${stamp(data.page.updatedAt)}.`}
          action={{ label: "All status pages", onClick: back.onOpen }}
        />
      ) : (
        // Without a notice, a component can still be failing its checks.
        <Panel>
          <State status={data.status} />
        </Panel>
      )}
      <Panel title="Components" flush>
        {data.components.length ? (
          <RecordRows<StatusComponentView>
            items={data.components}
            keyOf={(item) => item.id}
            minWidth={780}
            columns={[
              {
                id: "component",
                header: "Component",
                width: "minmax(180px, 1fr)",
                cell: (item) => (
                  <span className="dsui-record-two">
                    <span>{item.name}</span>
                    <small>
                      {item.serviceIds
                        .map((id) => names.get(id) ?? id)
                        .join(", ")}
                    </small>
                  </span>
                ),
              },
              {
                id: "status",
                header: "Now",
                width: "170px",
                cell: (item) => <State status={item.status} />,
              },
              {
                id: "days",
                header: `Last ${data.components[0]?.days.length ?? 90} days`,
                width: "minmax(260px, 1.6fr)",
                cell: (item) => (
                  <Strip
                    fill
                    summary={`${item.name}, daily status`}
                    marks={item.days.map((day) => ({
                      id: day.time,
                      tone: tones[day.status ?? "unknown"],
                      tip: (
                        <>
                          <strong>
                            {day.status ? statusNames[day.status] : "No data"}
                          </strong>
                          <span>
                            {new Date(day.time).toLocaleDateString("en-US", {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </>
                      ),
                    }))}
                  />
                ),
              },
              {
                id: "availability",
                header: "Available",
                width: "90px",
                cell: (item) => <span>{percent(item.availability)}</span>,
              },
            ]}
          />
        ) : (
          <p className="stp-empty">This page has no components yet.</p>
        )}
      </Panel>
      <Panel title="History" flush>
        {data.history.length ? (
          <RecordRows<NoticeView>
            items={data.history}
            keyOf={(notice) => notice.id}
            minWidth={640}
            columns={[
              {
                id: "when",
                header: "Started",
                width: "130px",
                cell: (notice) => <span>{stamp(notice.createdAt)}</span>,
              },
              {
                id: "title",
                header: "Notice",
                width: "minmax(220px, 1fr)",
                cell: (notice) => <span>{notice.title}</span>,
              },
              {
                id: "impact",
                header: "Impact",
                width: "190px",
                cell: (notice) => <State status={notice.impact} />,
              },
              {
                id: "resolved",
                header: "Resolved",
                width: "130px",
                cell: (notice) => (
                  <span>
                    {notice.resolvedAt ? stamp(notice.resolvedAt) : "-"}
                  </span>
                ),
              },
            ]}
          />
        ) : (
          <p className="stp-empty">Nothing in the last 30 days.</p>
        )}
      </Panel>
      {dialog === "edit" && (
        <PageDialog
          client={client}
          page={data}
          onClose={() => setDialog(undefined)}
          onSaved={() => {
            setDialog(undefined);
            detail.reload();
          }}
          onDeleted={() => client.navigate(pagePath.statusPages)}
        />
      )}
      {dialog && dialog !== "edit" && (
        <NoticeDialog
          client={client}
          page={data}
          {...(dialog === "new" ? {} : { notice: dialog })}
          onClose={() => setDialog(undefined)}
          onDone={() => {
            setDialog(undefined);
            detail.reload();
          }}
        />
      )}
      {resolving && (
        <ConfirmDialog
          open
          onOpenChange={(open) => (open ? undefined : setResolving(undefined))}
          title={`Resolve “${resolving.title}”?`}
          description="The page shows its components by their health again."
          confirmLabel="Resolve"
          onConfirm={() =>
            action.run("resolve-notice", { noticeId: resolving.id })
          }
        />
      )}
    </div>
  );
}
