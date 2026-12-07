/*
 * Folders and files to choose one from, with a field that also takes a typed
 * path or URL.
 */
import { useState } from "react";
import { bytes } from "./format";
import { Glyph } from "./glyphs";
import { stamp } from "./time";
import "./file-picker.css";

export interface FileEntry {
  path: string;
  size: number;
  modified: Date;
}

const isRemote = (path: string) => /^[a-z][a-z\d+.-]*:\/\//i.test(path);

/** What is directly inside a folder, folders first. */
function listing(files: readonly FileEntry[], folder: string) {
  const prefix = folder ? `${folder}/` : "";
  const inside = files.filter((file) => file.path.startsWith(prefix));
  const folders = new Set<string>();
  const own: FileEntry[] = [];
  for (const file of inside) {
    const [name = "", ...deeper] = file.path.slice(prefix.length).split("/");
    if (deeper.length) folders.add(name);
    else own.push(file);
  }
  return {
    folders: [...folders].sort(),
    own: own.sort((a, b) => Number(b.modified) - Number(a.modified)),
  };
}

const nameOf = (path: string) => path.split("/").pop() ?? path;

export function FilePicker({
  files,
  root,
  accepts,
  value,
  onChange,
  onOpen,
  rootLabel,
  placeholder = "Choose below, or type a path or s3:// URL",
}: {
  /** What the first folder is called, where its path is not a name. */
  rootLabel?: string;
  placeholder?: string;
  files: readonly FileEntry[];
  /** The folder browsing starts in and cannot leave. */
  root: string;
  accepts: (path: string) => boolean;
  value: string;
  onChange: (path: string) => void;
  /** A file taken straight on, by double click or Enter. */
  onOpen: (path: string) => void;
}) {
  const [folder, setFolder] = useState(() => {
    const parent = value.slice(0, value.lastIndexOf("/"));
    return parent.startsWith(root) ? parent : root;
  });
  const { folders, own } = listing(files, folder);
  const parts = folder.slice(root.length).split("/").filter(Boolean);
  const crumbs = [
    [rootLabel ?? nameOf(root), root],
    ...parts.map((part, at) => [
      part,
      [root, ...parts.slice(0, at + 1)].filter(Boolean).join("/"),
    ]),
  ];
  return (
    <div className="fp">
      <label className="ax-field">
        <span>File</span>
        <input
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            const typed = value.trim();
            if (files.some((file) => file.path.startsWith(`${typed}/`)))
              setFolder(typed.replace(/\/$/, ""));
            else if (typed) onOpen(typed);
          }}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <div className="fp-browser">
        <nav aria-label="Folder">
          {crumbs.map(([label, path], at) => (
            <button
              type="button"
              key={path}
              aria-current={at === crumbs.length - 1}
              onClick={() => setFolder(path as string)}
            >
              {at ? <Glyph name="right" size={11} /> : null}
              {label}
            </button>
          ))}
        </nav>
        <ul data-dsui-scroll>
          {folders.map((name) => (
            <li key={name}>
              <button
                type="button"
                onClick={() => setFolder(folder ? `${folder}/${name}` : name)}
              >
                <Glyph name="folder" size={15} />
                <span>{name}</span>
                <Glyph name="right" size={13} />
              </button>
            </li>
          ))}
          {own.map((file) => {
            const readable = accepts(file.path);
            return (
              <li key={file.path}>
                <button
                  type="button"
                  aria-pressed={!isRemote(value) && value === file.path}
                  disabled={!readable}
                  title={
                    readable ? undefined : "This file type cannot be loaded"
                  }
                  onClick={() => onChange(file.path)}
                  onDoubleClick={() => onOpen(file.path)}
                >
                  <Glyph name="table" size={15} />
                  <span>{nameOf(file.path)}</span>
                  <small>{bytes(file.size)}</small>
                  <small>{stamp(file.modified)}</small>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
