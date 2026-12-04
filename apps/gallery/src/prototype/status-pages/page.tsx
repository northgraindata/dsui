/* One status page: what works now, what is being done and what happened. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Art } from "../shared/art";
import { Calm } from "../shared/failures";
import { Glyph } from "../shared/glyphs";
import { RecordTable } from "../shared/record-table";
import { stamp } from "../shared/time";
import { Act, Header, Panel } from "../shared/ui";
import {
  active,
  LIST,
  type Notice,
  type StatusPage,
  stageNames,
  statusNames,
} from "./data";
import { NoticeDialog, PageDialog } from "./dialogs";
import { Days, State } from "./parts";

function Open({
  page,
  notice,
  onUpdate,
}: {
  page: StatusPage;
  notice: Notice;
  onUpdate: () => void;
}) {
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
            {statusNames[notice.impact]} ·{" "}
            {notice.components
              .map((id) => page.components.find((item) => item.id === id)?.name)
              .join(", ") || "Whole page"}{" "}
            · since {stamp(notice.createdAt)}
          </small>
        </div>
        <Button variant="secondary" size="small" onClick={onUpdate}>
          Post update
        </Button>
        <Act
          icon="check"
          label="Resolve"
          title={`Resolve “${notice.title}”?`}
          description="The page shows its components by their health again."
        />
      </header>
      <ol>
        {notice.updates.map((update) => (
          <li key={update.id}>
            <strong>{stageNames[update.stage]}</strong>
            <p>{update.message}</p>
            <small>
              {stamp(update.at)} · {update.author}
            </small>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function PageView({ page }: { page: StatusPage }) {
  const [dialog, setDialog] = useState<"edit" | "new" | Notice>();
  const open = active(page);
  const history = page.notices.filter((notice) => notice.stage === "resolved");
  return (
    <>
      <Header
        art={<Art name="dashboards" size={52} />}
        title={page.name}
        crumbs={[["Status pages", LIST]]}
        subtitle={page.description}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDialog("edit")}>
              <Glyph name="edit" />
              Edit
            </Button>
            <Button onClick={() => setDialog("new")}>
              <Glyph name="plus" />
              New notice
            </Button>
          </>
        }
      />
      {open.length ? (
        open.map((notice) => (
          <Open
            key={notice.id}
            page={page}
            notice={notice}
            onUpdate={() => setDialog(notice)}
          />
        ))
      ) : (
        <Calm
          title="All systems operational"
          text={`Updated ${stamp(page.updatedAt)}.`}
          action={{ label: "All status pages", path: LIST }}
        />
      )}
      <Panel title="Components" flush>
        <RecordTable
          items={page.components}
          keyOf={(item) => item.id}
          minWidth={820}
          fields={[
            {
              id: "component",
              header: "Component",
              width: "minmax(200px, 1fr)",
              cell: (item) => (
                <span className="rx-two">
                  <strong>{item.name}</strong>
                  <small>{item.services.join(", ")}</small>
                </span>
              ),
            },
            {
              id: "status",
              header: "Now",
              width: "180px",
              cell: (item) => <State status={item.status} />,
            },
            {
              id: "days",
              header: "Last 90 days",
              width: "minmax(280px, 1.6fr)",
              cell: (item) => <Days component={item} />,
            },
            {
              id: "availability",
              header: "Available",
              width: "90px",
              cell: (item) => `${item.availability}%`,
            },
          ]}
        />
      </Panel>
      <Panel title="History" flush>
        {history.length ? (
          <RecordTable
            items={history}
            keyOf={(notice) => notice.id}
            minWidth={640}
            fields={[
              {
                id: "when",
                header: "Started",
                width: "130px",
                cell: (notice) => stamp(notice.createdAt),
              },
              {
                id: "title",
                header: "Notice",
                width: "minmax(220px, 1fr)",
                cell: (notice) => <strong>{notice.title}</strong>,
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
                cell: (notice) =>
                  notice.resolvedAt ? stamp(notice.resolvedAt) : "-",
              },
            ]}
          />
        ) : (
          <p className="stp-empty">Nothing in the last 90 days.</p>
        )}
      </Panel>
      {dialog === "edit" ? (
        <PageDialog page={page} onClose={() => setDialog(undefined)} />
      ) : null}
      {dialog && dialog !== "edit" ? (
        <NoticeDialog
          page={page}
          {...(dialog === "new" ? {} : { notice: dialog })}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
    </>
  );
}
