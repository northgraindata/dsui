/*
 * Loads a file into a table: choose it, look at it, then say where it goes.
 * Where files live and what reads them belong to the tool.
 */
import { Button, Modal, notify } from "@northgraindata/dsui-ui";
import { useMemo, useState } from "react";
import { type FileEntry, FilePicker } from "./file-picker";
import { Glyph } from "./glyphs";
import { sampleRows } from "./sample";
import { ResultGrid } from "./workbench";
import "./load-data.css";

export interface LoadSource {
  files: readonly FileEntry[];
  root: string;
  rootLabel?: string;
  placeholder?: string;
  accepts: (path: string) => boolean;
  /** The columns the tool finds in a file. */
  describe: (path: string) => { name: string; type: string }[];
  /** Whether a typed path leads to something. */
  exists: (path: string) => boolean;
  /** What the tool says when it does not. */
  missing: (path: string) => string;
}

const nameFrom = (path: string) =>
  (path.split("/").pop() ?? "").replace(/\..*$/, "").replace(/\W+/g, "_");

function Preview({
  path,
  describe,
}: {
  path: string;
  describe: LoadSource["describe"];
}) {
  const data = useMemo(() => {
    const columns = describe(path);
    return {
      columns: columns.map((column) => column.name),
      types: columns.map((column) => column.type),
      rows: sampleRows(columns, 50),
    };
  }, [path, describe]);
  return (
    <>
      <p className="ld-chosen">
        <code title={path}>{path}</code>
        <small>{data.columns.length} columns · first 50 rows</small>
      </p>
      <div className="rx-preview ld-preview">
        <ResultGrid {...data} />
      </div>
    </>
  );
}

export function LoadData({
  source,
  schemas,
  initialSchema,
  qualify,
  cost,
  onClose,
}: {
  source: LoadSource;
  schemas: readonly string[];
  initialSchema: string;
  /** The new table's full name. */
  qualify: (schema: string, table: string) => string;
  /** What reading and loading the file uses up, where it costs something. */
  cost?: string;
  onClose: () => void;
}) {
  const [path, setPath] = useState("");
  const [shown, setShown] = useState("");
  const [name, setName] = useState("");
  const [schema, setSchema] = useState(initialSchema);
  const [error, setError] = useState("");
  const choose = (next: string) => {
    setPath(next);
    setError("");
  };
  const open = (next: string) => {
    const wanted = next.trim();
    if (!(source.accepts(wanted) && source.exists(wanted))) {
      setError(source.missing(wanted));
      return;
    }
    setError("");
    setPath(wanted);
    setName(nameFrom(wanted));
    setShown(wanted);
  };
  const ready = shown ? Boolean(name.trim()) : Boolean(path.trim());
  return (
    <Modal
      open
      onOpenChange={(next) => (next ? undefined : onClose())}
      title="Load data"
    >
      <form
        className="ax-app ax-modal ax-form rx-form ld-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          if (!shown) return open(path);
          notify.success(`${qualify(schema, name)} created (prototype)`);
          onClose();
        }}
      >
        <ol className="ld-steps">
          <li aria-current={shown ? undefined : "step"}>Choose a file</li>
          <li aria-current={shown ? "step" : undefined}>Preview and load</li>
        </ol>
        {shown ? (
          <>
            <Preview path={shown} describe={source.describe} />
            <div className="ld-pair">
              <label className="ax-field">
                <span>Schema</span>
                <select
                  value={schema}
                  onChange={(event) => setSchema(event.target.value)}
                >
                  {schemas.map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <label className="ax-field">
                <span>New table</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  spellCheck={false}
                />
              </label>
            </div>
          </>
        ) : (
          <FilePicker
            files={source.files}
            root={source.root}
            rootLabel={source.rootLabel}
            placeholder={source.placeholder}
            accepts={source.accepts}
            value={path}
            onChange={choose}
            onOpen={open}
          />
        )}
        {error ? (
          <pre className="rx-error" role="alert">
            {error}
          </pre>
        ) : null}
        {cost ? <small className="ld-cost">{cost}</small> : null}
        <footer>
          {shown ? (
            <Button type="button" variant="ghost" onClick={() => setShown("")}>
              <Glyph name="left" size={13} />
              Back
            </Button>
          ) : (
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button type="submit" disabled={!ready}>
            {shown ? "Load data" : "Preview"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}
