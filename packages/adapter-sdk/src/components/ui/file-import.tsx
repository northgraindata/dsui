import { Button, Modal, notify } from "@northgraindata/dsui-ui";
import { useState } from "react";
import type { FileImportProps } from "../primitives/file-import";
import { type ComponentProps, componentProps } from "../runtime";
import { DataTable } from "./data-table";
import { WorkbenchIcon } from "./icons";
import {
  parseQueryResult,
  type QueryResultView,
} from "./query-editor/query-result";
import { actionId } from "./row-action";

export default function FileImportView({ client, node }: ComponentProps) {
  const props = componentProps<FileImportProps>(node);
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("");
  const [format, setFormat] = useState("CSV");
  const [schema, setSchema] = useState("main");
  const [table, setTable] = useState("");
  const [preview, setPreview] = useState<QueryResultView>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [directory, setDirectory] = useState("/");
  const [entries, setEntries] = useState<{
    directories: string[];
    files: string[];
    truncated: boolean;
  }>();
  if (!props) return null;
  const choose = (value: string) => {
    setSource(value);
    if (/\.parquet$/i.test(value)) setFormat("PARQUET");
    else if (/\.(?:ndjson|json)(?:\.gz)?$/i.test(value)) setFormat("JSON");
    else setFormat("CSV");
  };
  const browse = async (path: string) => {
    if (!props.browse) return;
    setBusy(true);
    setError("");
    try {
      const response = await client.executeAction({
        actionId: actionId(props.browse),
        input: { directory: path },
      });
      if (response.status !== "success")
        throw new Error(response.message ?? "Could not list files");
      const value = response.data as {
        directory?: unknown;
        directories?: unknown;
        files?: unknown;
        truncated?: unknown;
      };
      if (
        !Array.isArray(value?.directories) ||
        !value.directories.every((item) => typeof item === "string") ||
        !Array.isArray(value.files) ||
        !value.files.every((item) => typeof item === "string")
      )
        throw new Error("Invalid file list");
      setDirectory(
        typeof value.directory === "string" ? value.directory : path,
      );
      setEntries({
        directories: value.directories,
        files: value.files,
        truncated: value.truncated === true,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not list files");
    } finally {
      setBusy(false);
    }
  };
  const run = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await client.executeAction({
        actionId: actionId(preview ? props.load : props.preview),
        input: preview
          ? { source, format, table: `${schema}.${table}` }
          : { source, format },
      });
      if (response.status !== "success")
        throw new Error(response.message ?? "Could not load file");
      if (preview) {
        setOpen(false);
        setPreview(undefined);
        notify.success("Data loaded");
      } else {
        setPreview(parseQueryResult(response.data));
        setTable(
          (source.split("/").pop() ?? "")
            .replace(/\..*$/, "")
            .replace(/\W+/g, "_") || "new_table",
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load file");
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        onClick={() => {
          setOpen(true);
          if (props.browse && !entries) void browse(directory);
        }}
      >
        <WorkbenchIcon name="plus" size={14} />
        Load data
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Load data"
        closeOnOutsideClick={false}
      >
        <div className="dsui-file-import">
          <ol>
            <li aria-current={!preview ? "step" : undefined}>Choose a file</li>
            <li aria-current={preview ? "step" : undefined}>
              Preview and load
            </li>
          </ol>
          {!preview ? (
            <>
              <label>
                File
                <input
                  value={source}
                  onChange={(event) => choose(event.target.value)}
                  placeholder="Choose below, or type a path or s3:// URL"
                  spellCheck={false}
                />
              </label>
              {props.browse ? (
                <div className="dsui-file-browser">
                  <div className="dsui-file-browser-heading">
                    {directory !== "/" ? (
                      <button
                        type="button"
                        onClick={() =>
                          void browse(
                            directory
                              .replace(/\/+$/, "")
                              .replace(/\/[^/]*$/, "") || "/",
                          )
                        }
                      >
                        ‹
                      </button>
                    ) : null}
                    <strong>{directory}</strong>
                  </div>
                  {entries ? (
                    <>
                      <div className="dsui-file-browser-list">
                        {entries.directories.map((path) => (
                          <button
                            type="button"
                            key={path}
                            onClick={() => void browse(path)}
                          >
                            <WorkbenchIcon name="folder" size={14} />{" "}
                            {path.split("/").pop()}
                          </button>
                        ))}
                        {entries.files.map((path) => (
                          <button
                            type="button"
                            key={path}
                            onClick={() => choose(path)}
                          >
                            <WorkbenchIcon name="table" size={14} />{" "}
                            {path.split("/").pop()}
                          </button>
                        ))}
                        {!entries.directories.length &&
                        !entries.files.length ? (
                          <small>No files found.</small>
                        ) : null}
                      </div>
                      {entries.truncated ? (
                        <small>Only the first 500 files are shown.</small>
                      ) : null}
                    </>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <>
              <p>
                <code>{source}</code>
                <small>{preview.columns.length} columns · first 50 rows</small>
              </p>
              <DataTable
                columns={preview.columns}
                rows={preview.rows}
                className="dsui-file-preview"
              />
              <div className="dsui-file-import-fields">
                <label>
                  Schema
                  <input
                    value={schema}
                    onChange={(event) => setSchema(event.target.value)}
                  />
                </label>
                <label>
                  New table
                  <input
                    value={table}
                    onChange={(event) => setTable(event.target.value)}
                  />
                </label>
              </div>
            </>
          )}
          {error ? <pre role="alert">{error}</pre> : null}
          <footer>
            <Button
              variant="secondary"
              onClick={() => (preview ? setPreview(undefined) : setOpen(false))}
            >
              {preview ? "Back" : "Cancel"}
            </Button>
            <Button
              disabled={
                busy ||
                !source.trim() ||
                Boolean(preview && (!schema.trim() || !table.trim()))
              }
              onClick={() => void run()}
            >
              {busy ? "Loading…" : preview ? "Load data" : "Preview"}
            </Button>
          </footer>
        </div>
      </Modal>
    </>
  );
}
