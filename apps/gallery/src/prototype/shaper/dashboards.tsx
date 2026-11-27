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
import { Act, go, IconButton, Panel } from "../shared/ui";
import { hasUser } from "./access";
import {
  type Dashboard,
  dashboards,
  type Folder,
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
  UserButton,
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

type Dialog =
  | { kind: "new" }
  | { kind: "rename"; folder: Folder }
  | { kind: "move"; item: Dashboard };

function Dialogs({
  dialog,
  at,
  onClose,
}: {
  dialog: Dialog;
  at: string;
  onClose: () => void;
}) {
  const [name, setName] = useState(
    dialog.kind === "rename" ? dialog.folder.name : "",
  );
  const [target, setTarget] = useState(
    dialog.kind === "move" ? dialog.item.path : "/",
  );
  if (dialog.kind === "move")
    return (
      <FormDialog
        title={`Move ${dialog.item.name}`}
        confirm="Move"
        done="Dashboard moved"
        ready={target !== dialog.item.path}
        onClose={onClose}
      >
        <div className="ax-field">
          <span>Folder</span>
          <Select
            ariaLabel="Folder"
            value={target}
            onValueChange={setTarget}
            options={["/", ...folders.map((folder) => folder.path)].map(
              (value) => ({ value, label: value }),
            )}
          />
        </div>
      </FormDialog>
    );
  return (
    <FormDialog
      title={dialog.kind === "new" ? `New folder in ${at}` : "Rename folder"}
      confirm={dialog.kind === "new" ? "Create" : "Rename"}
      done={dialog.kind === "new" ? "Folder created" : "Folder renamed"}
      ready={Boolean(name.trim()) && !name.includes("/")}
      onClose={onClose}
    >
      <Field label="Name" initial={name} onValue={setName} />
    </FormDialog>
  );
}

function FolderRow({
  folder,
  onRename,
}: {
  folder: Folder;
  onRename: () => void;
}) {
  const held = contents(folder.path);
  const [removing, setRemoving] = useState(false);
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
      <RowControls>
        {hasUser ? (
          <>
            <IconButton
              icon="edit"
              label={`Rename ${folder.name}`}
              onClick={onRename}
            />
            {what ? (
              <>
                <IconButton
                  icon="trash"
                  label="Delete folder"
                  onClick={() => setRemoving(true)}
                />
                <DeleteFolder
                  name={folder.name}
                  what={what}
                  open={removing}
                  onClose={() => setRemoving(false)}
                />
              </>
            ) : (
              <Act
                iconOnly
                icon="trash"
                label="Delete folder"
                title={`Delete ${folder.name}?`}
                description="The folder is empty."
              />
            )}
          </>
        ) : null}
      </RowControls>
    </Row>
  );
}

/** Shaper deletes everything inside a folder, so its name is typed first. */
function DeleteFolder({
  name,
  what,
  open,
  onClose,
}: {
  name: string;
  what: string;
  open: boolean;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  if (!open) return null;
  return (
    <FormDialog
      title={`Delete ${name} and everything in it?`}
      confirm="Delete folder"
      done="Folder deleted"
      ready={typed === name}
      onClose={onClose}
    >
      <p className="sx-error">
        Shaper deletes the folder with its {what}, including subfolders. This
        cannot be undone.
      </p>
      <Field label={`Type ${name} to confirm`} onValue={setTyped} />
    </FormDialog>
  );
}

export function Dashboards({ query }: { query: URLSearchParams }) {
  const at = query.get("folder") ?? "/";
  const [filters, setFilters] = useRemembered("sx:dashboards", {
    sharing: "all" as Sharing,
    text: "",
  });
  const [dialog, setDialog] = useState<Dialog>();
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
          <>
            <UserButton
              icon="folderPlus"
              label="New folder"
              onClick={() => setDialog({ kind: "new" })}
            />
            <Button onClick={() => go("/dashboards/new")}>New dashboard</Button>
          </>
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
            <FolderRow
              key={folder.path}
              folder={folder}
              onRename={() => setDialog({ kind: "rename", folder })}
            />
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
                      disabled: !hasUser,
                      onSelect: () => setDialog({ kind: "move", item }),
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
      {dialog ? (
        <Dialogs dialog={dialog} at={at} onClose={() => setDialog(undefined)} />
      ) : null}
    </>
  );
}
