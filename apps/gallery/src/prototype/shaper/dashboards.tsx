/*
 * Dashboards by folder: where each one is and who can see it. Searching or
 * filtering by sharing looks in every folder at once.
 */
import { Button, Menu, Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import {
  Empty,
  Search,
  Segments,
  Toolbar,
  usePages,
  useRemembered,
} from "../shared/list";
import { Row, RowControls } from "../shared/row";
import { stamp } from "../shared/time";
import { go, Panel } from "../shared/ui";
import {
  type Dashboard,
  dashboards,
  folders,
  tasks,
  type Visibility,
} from "./data";
import {
  dashboardPath,
  Field,
  FormDialog,
  folderPath,
  Header,
  Shared,
} from "./parts";

type Sharing = "all" | Visibility;

const parentOf = (path: string) => path.replace(/[^/]+\/$/, "") || "/";

const childFolders = (path: string) =>
  folders
    .filter((folder) => parentOf(folder.path) === path)
    .sort((a, b) => a.name.localeCompare(b.name));

/** What a folder holds, counting its subfolders. */
const contents = (path: string) => ({
  dashboards: dashboards.filter((item) => item.path.startsWith(path)).length,
  tasks: tasks.filter((item) => item.path.startsWith(path)).length,
});

const count = (value: number, noun: string) =>
  `${value} ${noun}${value === 1 ? "" : "s"}`;

/** Shaper's deploy API moves a dashboard and creates a missing folder. */
function MoveDialog({
  item,
  onClose,
}: {
  item: Dashboard;
  onClose: () => void;
}) {
  const [target, setTarget] = useState(item.path);
  return (
    <FormDialog
      title={`Move ${item.name}`}
      confirm="Move"
      done="Dashboard moved"
      ready={Boolean(target.trim()) && target !== item.path}
      onClose={onClose}
    >
      <Field label="Folder" initial={item.path} onValue={setTarget} />
    </FormDialog>
  );
}

function FolderRow({ folder }: { folder: (typeof folders)[number] }) {
  const held = contents(folder.path);
  const what = [
    held.dashboards ? count(held.dashboards, "dashboard") : "",
    held.tasks ? count(held.tasks, "task") : "",
  ]
    .filter(Boolean)
    .join(" and ");
  return (
    <Row to={folderPath(folder.path)} label={`Folder ${folder.name}`}>
      <span className="ax-with-glyph">
        <Glyph name="folder" />
        <span>
          <strong>{folder.name}</strong>
        </span>
      </span>
      <span>{what || "empty"}</span>
      <span />
      <span />
      <span />
    </Row>
  );
}

export function Dashboards({ query }: { query: URLSearchParams }) {
  const at = query.get("folder") ?? "/";
  const [filters, setFilters] = useRemembered("sx:dashboards", {
    sharing: "all" as Sharing,
    text: "",
  });
  const [moving, setMoving] = useState<Dashboard>();
  const everywhere = filters.sharing !== "all" || Boolean(filters.text);
  const rows = dashboards
    .filter(
      (item) =>
        (everywhere ? true : item.path === at) &&
        (filters.sharing === "all" || item.visibility === filters.sharing) &&
        `${item.path}${item.name}`
          .toLowerCase()
          .includes(filters.text.toLowerCase()),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  const { visible, pager } = usePages(
    "sx:dashboards",
    rows,
    JSON.stringify([filters, at]),
  );
  const inside = everywhere ? [] : childFolders(at);
  const trail = at.split("/").filter(Boolean);
  return (
    <>
      <Header
        art="dashboards"
        title="Dashboards"
        actions={
          <Button onClick={() => go("/dashboards/new")}>New dashboard</Button>
        }
      />
      <Toolbar>
        <Search
          label="Search all dashboards"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Segments<Sharing>
          label="Sharing"
          value={filters.sharing}
          onChange={(sharing) => setFilters({ ...filters, sharing })}
          options={(
            [
              ["all", "All"],
              ["public", "Public"],
              ["password-protected", "Password"],
              ["private", "Private"],
            ] as const
          ).map(([value, label]) => ({
            value,
            label,
            count: dashboards.filter(
              (item) => value === "all" || item.visibility === value,
            ).length,
          }))}
        />
      </Toolbar>
      <Panel flush>
        <nav className="sx-path" aria-label="Folder">
          {everywhere ? (
            <span>In all folders</span>
          ) : (
            <>
              <button type="button" onClick={() => go("/dashboards")}>
                <Glyph name="folder" size={13} />
                All folders
              </button>
              {trail.map((name, index) => (
                <button
                  type="button"
                  key={trail.slice(0, index + 1).join("/")}
                  aria-current={index === trail.length - 1}
                  onClick={() =>
                    go(folderPath(`/${trail.slice(0, index + 1).join("/")}/`))
                  }
                >
                  <i aria-hidden="true">/</i>
                  {name}
                </button>
              ))}
            </>
          )}
        </nav>
        <div className="ax-table sx-dashboards" data-dsui-scroll>
          {inside.map((folder) => (
            <FolderRow key={folder.path} folder={folder} />
          ))}
          {visible.map((item) => (
            <Row key={item.id} to={dashboardPath(item.id)}>
              <span className="sx-two">
                <strong>{item.name}</strong>
                {everywhere ? <small>{item.path}</small> : null}
              </span>
              <span>
                {stamp(item.updated)} by {item.updatedBy}
              </span>
              <span />
              <Shared visibility={item.visibility} />
              <RowControls>
                <Menu
                  align="end"
                  trigger={
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Actions for ${item.name}`}
                    >
                      <Glyph name="more" />
                    </Button>
                  }
                  items={[
                    {
                      label: "Edit SQL",
                      icon: <Glyph name="edit" size={14} />,
                      onSelect: () => go(`${dashboardPath(item.id)}?mode=edit`),
                    },
                    {
                      label: "Move to folder",
                      icon: <Glyph name="move" size={14} />,
                      onSelect: () => setMoving(item),
                    },
                  ]}
                />
              </RowControls>
            </Row>
          ))}
        </div>
        {rows.length > 25 ? pager : null}
        {rows.length || inside.length ? null : (
          <Empty
            filtered={everywhere}
            onClear={() => setFilters({ sharing: "all", text: "" })}
          />
        )}
      </Panel>
      {moving ? (
        <MoveDialog item={moving} onClose={() => setMoving(undefined)} />
      ) : null}
    </>
  );
}
