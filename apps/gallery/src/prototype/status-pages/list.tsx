/* Every status page, and which one has something wrong. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Art } from "../shared/art";
import { Glyph } from "../shared/glyphs";
import { RecordTable } from "../shared/record-table";
import { stamp } from "../shared/time";
import { Header, Panel } from "../shared/ui";
import { active, overall, pagePath, pages } from "./data";
import { PageDialog } from "./dialogs";
import { State } from "./parts";

export function List() {
  const [creating, setCreating] = useState(false);
  const create = (
    <Button onClick={() => setCreating(true)}>
      <Glyph name="plus" />
      New status page
    </Button>
  );
  return (
    <>
      <Header
        art={<Art name="dashboards" size={52} />}
        title="Status pages"
        actions={pages.length ? create : undefined}
      />
      {pages.length ? (
        <Panel flush>
          <RecordTable
            items={pages}
            keyOf={(page) => page.slug}
            to={(page) => pagePath(page.slug)}
            label={(page) => page.name}
            minWidth={760}
            fields={[
              {
                id: "page",
                header: "Page",
                width: "minmax(240px, 1fr)",
                cell: (page) => (
                  <span className="rx-two">
                    <strong>{page.name}</strong>
                    <small>{page.description}</small>
                  </span>
                ),
              },
              {
                id: "status",
                header: "Status",
                width: "200px",
                cell: (page) => <State status={overall(page)} />,
              },
              {
                id: "components",
                header: "Components",
                width: "110px",
                cell: (page) => page.components.length,
              },
              {
                id: "notices",
                header: "Open notices",
                width: "120px",
                cell: (page) => active(page).length || "-",
              },
              {
                id: "updated",
                header: "Updated",
                width: "130px",
                cell: (page) => stamp(page.updatedAt),
              },
            ]}
          />
        </Panel>
      ) : (
        <Panel>
          <div className="stp-none">
            <Art name="dashboards" size={64} />
            <h2>No status page yet</h2>
            <p>
              Give a team one place that says whether what they rely on works.
            </p>
            {create}
          </div>
        </Panel>
      )}
      {creating ? <PageDialog onClose={() => setCreating(false)} /> : null}
    </>
  );
}
