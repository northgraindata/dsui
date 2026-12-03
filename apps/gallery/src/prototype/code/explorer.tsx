/* Reading the saved code: files on the left, one file on the right. */
import { useState } from "react";
import { Art } from "../shared/art";
import { Glyph } from "../shared/glyphs";
import { Search } from "../shared/list";
import { highlight } from "../shared/source";
import { go, Header, IconButton, Panel } from "../shared/ui";
import {
  type Connection,
  files,
  filesPath,
  LIST,
  type Service,
  servicePath,
} from "./data";

const folderOf = (path: string) => path.split("/").slice(0, -1).join("/");
const nameOf = (path: string) => path.split("/").at(-1) ?? path;

export function Explorer({
  service,
  connection,
  file,
}: {
  service: Service;
  connection: Connection;
  file: string;
}) {
  const [search, setSearch] = useState("");
  const open = files[file] === undefined ? "models/marts/fct_orders.sql" : file;
  const source = files[open] ?? "";
  const paths = Object.keys(files)
    .filter((path) => path.toLowerCase().includes(search.toLowerCase()))
    .sort();
  const groups = [...new Set(paths.map(folderOf))];
  if (!connection.files)
    return (
      <>
        <Header
          art={<Art name="artifacts" size={52} />}
          title={connection.name}
          crumbs={[
            ["Code repositories", LIST],
            [service.name, servicePath(service.id)],
          ]}
          subtitle={connection.repository}
        />
        <Panel>
          <p className="cd-muted">
            {connection.status === "failed"
              ? connection.error
              : "The first fetch is running. Files appear here when it finishes."}
          </p>
        </Panel>
      </>
    );
  return (
    <>
      <Header
        art={<Art name="artifacts" size={52} />}
        title={connection.name}
        crumbs={[
          ["Code repositories", LIST],
          [service.name, servicePath(service.id)],
        ]}
        subtitle={`${connection.repository}${connection.branch ? ` · ${connection.branch}` : ""} · ${connection.version}`}
      />
      <div className="cd-explorer">
        <Panel flush>
          <div className="cd-find">
            <Search label="Find a file" value={search} onChange={setSearch} />
          </div>
          <nav className="cd-tree" aria-label="Files">
            {groups.map((group) => (
              <div key={group || "root"}>
                {group ? (
                  <p>
                    <Glyph name="folder" size={13} />
                    {group}
                  </p>
                ) : null}
                {paths
                  .filter((path) => folderOf(path) === group)
                  .map((path) => (
                    <button
                      type="button"
                      key={path}
                      aria-current={path === open ? "page" : undefined}
                      onClick={() =>
                        go(filesPath(service.id, connection.id, path))
                      }
                    >
                      {nameOf(path)}
                    </button>
                  ))}
              </div>
            ))}
            {paths.length ? null : <p>No file matches.</p>}
          </nav>
        </Panel>
        <Panel
          title={<code>{open}</code>}
          aside={
            <IconButton
              icon="copy"
              label="Copy file"
              onClick={() => void navigator.clipboard?.writeText(source)}
            />
          }
          flush
        >
          <pre className="cd-code">
            <code>
              {source
                .replace(/\n$/, "")
                .split("\n")
                .map((line, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: lines are their position
                  <span key={index}>
                    <i>{index + 1}</i>
                    {highlight(line, open)}
                  </span>
                ))}
            </code>
          </pre>
        </Panel>
      </div>
    </>
  );
}
