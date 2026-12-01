import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { Button, ConfirmDialog, Menu, notify } from "@northgraindata/dsui-ui";
import {
  type DragEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type {
  ObjectPage,
  ObjectVersion,
  Preview as PreviewData,
  S3Bucket,
  S3Object,
  S3ObjectDetails,
} from "../context";
import { FileIcon, fileType } from "./filetypes";
import {
  bytes,
  copyText,
  exact,
  folderPath,
  nameOf,
  parentOf,
  stamp,
} from "./format";
import { Glyph } from "./icons";
import { PathBar } from "./path-bar";
import {
  MoveDialog,
  NewFolder,
  ShareDialog,
  type TransferMode,
} from "./s3-dialogs";
import { Inspector } from "./s3-inspector";

type Client = ComponentProps["client"];
type Sort = "name" | "size" | "modified";

const sorters: Record<Sort, (a: S3Object, b: S3Object) => number> = {
  name: (a, b) => (a.key < b.key ? -1 : 1),
  size: (a, b) => (b.size ?? -1) - (a.size ?? -1),
  modified: (a, b) =>
    (b.lastModified ? Date.parse(b.lastModified) : -1) -
    (a.lastModified ? Date.parse(a.lastModified) : -1),
};

const isFolder = (entry: S3Object) =>
  entry.type === "folder" || entry.key.endsWith("/");

const typingElsewhere = (target: EventTarget | null) =>
  target instanceof Element &&
  Boolean(
    target.closest(
      "input, textarea, [contenteditable], [role=dialog], [role=alertdialog], [role=menu], [role=listbox]",
    ),
  );

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function saveBase64File(filename: string, base64: string) {
  const binary = atob(base64);
  const bytesArr = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytesArr[i] = binary.charCodeAt(i);
  const blob = new Blob([bytesArr], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function S3Browser({
  client,
  node,
  bucket: propBucket,
  prefix: propPrefix,
  openKey: propOpenKey,
}: ComponentProps & {
  bucket?: string;
  prefix?: string;
  openKey?: string;
}) {
  const rawProps = (
    node as
      | {
          props?: { props?: Record<string, unknown> } & Record<string, unknown>;
        }
      | undefined
  )?.props;
  const nodeProps = (rawProps?.props ?? rawProps ?? {}) as {
    bucket?: string;
    prefix?: string;
    openKey?: string;
  };
  const bucket = nodeProps.bucket ?? propBucket ?? "";
  const prefix = nodeProps.prefix ?? propPrefix ?? "";
  const openKey = nodeProps.openKey ?? propOpenKey;
  const [buckets, setBuckets] = useState<S3Bucket[]>([]);
  const [page, setPage] = useState<ObjectPage>({ rows: [] });
  const [tokens, setTokens] = useState<(string | undefined)[]>([undefined]);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [focus, setFocus] = useState(0);
  const [open, setOpen] = useState<string | undefined>(openKey);
  const [tab, setTab] = useState("Preview");
  const [expanded, setExpanded] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [dialog, setDialog] = useState<
    | { kind: "folder" }
    | { kind: TransferMode; entries: S3Object[] }
    | { kind: "share" | "delete"; entries: S3Object[] }
  >();

  const [previewData, setPreviewData] = useState<PreviewData>();
  const [previewLoading, setPreviewLoading] = useState(false);
  const [details, setDetails] = useState<S3ObjectDetails>();
  const [versions, setVersions] = useState<ObjectVersion[]>([]);

  const anchor = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  const reload = useCallback(() => setRevision((r) => r + 1), []);

  useEffect(() => {
    setOpen(openKey);
    setSelected(new Set());
    setFocus(0);
    setTokens([undefined]);
    setPageIndex(0);
    setFilter("");
  }, [openKey]);

  useEffect(() => {
    let active = true;
    client
      .executeResource({ resourceId: "s3-buckets" })
      .then((value) => {
        if (active && Array.isArray(value)) setBuckets(value as S3Bucket[]);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [client]);

  const currentToken = tokens[pageIndex];
  useEffect(() => {
    void revision;
    if (!bucket) return;
    let active = true;
    setLoading(true);
    setError("");
    client
      .executeResource({
        resourceId: "s3-objects",
        input: {
          bucket,
          prefix,
          search: Boolean(filter),
          token: currentToken,
        },
      })
      .then((value) => {
        if (!active) return;
        const result = value as ObjectPage;
        setPage(result ?? { rows: [] });
      })
      .catch((cause) => {
        if (active)
          setError(cause instanceof Error ? cause.message : String(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bucket, prefix, filter, currentToken, client, revision]);

  const filteredRows = filter
    ? page.rows.filter((row) =>
        nameOf(row.key).toLowerCase().startsWith(filter.toLowerCase()),
      )
    : page.rows;
  const rows = [...filteredRows].sort(sorters[sort]);
  const chosen = rows.filter((entry) => selected.has(entry.key));
  const opened = open
    ? (rows.find((entry) => entry.key === open) ??
      page.rows.find((entry) => entry.key === open))
    : undefined;
  const paged = Boolean(page.nextToken) || pageIndex > 0;

  const openedKey = opened && !isFolder(opened) ? opened.key : undefined;

  useEffect(() => {
    if (!openedKey) {
      setPreviewData(undefined);
      setDetails(undefined);
      setVersions([]);
      return;
    }
    let active = true;
    setPreviewLoading(true);
    setPreviewData(undefined);
    setDetails(undefined);
    setVersions([]);

    client
      .executeResource({
        resourceId: "s3-preview",
        input: { bucket, key: openedKey },
      })
      .then((res) => {
        if (active) setPreviewData(res as PreviewData);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setPreviewLoading(false);
      });

    client
      .executeResource({
        resourceId: "s3-object-details",
        input: { bucket, key: openedKey },
      })
      .then((res) => {
        if (active) setDetails(res as S3ObjectDetails);
      })
      .catch(() => undefined);

    client
      .executeResource({
        resourceId: "s3-versions",
        input: { bucket, key: openedKey },
      })
      .then((res) => {
        if (!active) return;
        const data = res as { rows?: ObjectVersion[] };
        setVersions(data?.rows ?? []);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [client, bucket, openedKey]);

  const resetSelection = (change: () => void) => {
    change();
    setSelected(new Set());
    setFocus(0);
  };

  const activate = (entry: S3Object) => {
    if (isFolder(entry)) client.navigate(folderPath(bucket, entry.key));
    else setOpen(entry.key);
  };

  const toggle = (index: number, range: boolean) => {
    const entry = rows[index];
    if (!entry) return;
    const next = new Set(selected);
    if (range) {
      const [from, to] = [
        Math.min(anchor.current, index),
        Math.max(anchor.current, index),
      ];
      for (const item of rows.slice(from, to + 1)) next.add(item.key);
    } else {
      anchor.current = index;
      if (next.has(entry.key)) next.delete(entry.key);
      else next.add(entry.key);
    }
    setSelected(next);
  };

  const clickRow = (event: MouseEvent, index: number) => {
    const entry = rows[index];
    if (!entry) return;
    setFocus(index);
    if (event.shiftKey || event.metaKey || event.ctrlKey)
      return toggle(index, event.shiftKey);
    activate(entry);
  };

  const moveFocus = (step: number) => {
    const next = Math.max(0, Math.min(rows.length - 1, focus + step));
    setFocus(next);
    const entry = rows[next];
    if (open && entry && !isFolder(entry)) setOpen(entry.key);
    root.current
      ?.querySelector(`[data-index="${next}"]`)
      ?.scrollIntoView({ block: "nearest" });
  };

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (typingElsewhere(event.target) || event.metaKey || event.ctrlKey)
        return;
      const entry = rows[focus];
      const actions = new Map<string, () => void>([
        ["ArrowDown", () => moveFocus(1)],
        ["j", () => moveFocus(1)],
        ["ArrowUp", () => moveFocus(-1)],
        ["k", () => moveFocus(-1)],
        ["Enter", () => entry && activate(entry)],
        [
          " ",
          () =>
            entry &&
            !isFolder(entry) &&
            setOpen(open === entry.key ? undefined : entry.key),
        ],
        ["x", () => toggle(focus, event.shiftKey)],
        [
          "Backspace",
          () =>
            client.navigate(
              prefix ? folderPath(bucket, parentOf(prefix)) : "/",
            ),
        ],
        [
          "/",
          () =>
            root.current
              ?.querySelector<HTMLInputElement>(".s3-toolbar input")
              ?.focus(),
        ],
        [
          "g",
          () =>
            root.current
              ?.querySelector<HTMLButtonElement>(".s3-path-space")
              ?.click(),
        ],
        ["Escape", () => (open ? setOpen(undefined) : setSelected(new Set()))],
      ]);
      const action = actions.get(event.key);
      if (
        !action ||
        (event.target instanceof HTMLButtonElement &&
          (event.key === "Enter" || event.key === " "))
      )
        return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });

  const uploadFiles = async (files: File[]) => {
    if (!files.length) return;
    setUploadingCount((c) => c + files.length);
    try {
      for (const file of files) {
        const base64 = await fileToBase64(file);
        const res = await client.executeAction({
          actionId: "s3-upload",
          input: {
            bucket,
            key: `${prefix}${file.name}`,
            base64,
            contentType: file.type || "application/octet-stream",
          },
        });
        if (res.status !== "success") {
          notify.error(res.message ?? `Upload failed for ${file.name}`);
        }
      }
      notify.success(
        `Uploaded ${files.length} file${files.length === 1 ? "" : "s"}`,
      );
      reload();
    } finally {
      setUploadingCount((c) => Math.max(0, c - files.length));
    }
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setDropping(false);
    void uploadFiles([...event.dataTransfer.files]);
  };

  const downloadObject = async (entry: S3Object) => {
    const res = await client.executeAction({
      actionId: "s3-presign-get",
      input: { bucket, key: entry.key, expiresIn: 300 },
    });
    if (res.status !== "success") {
      notify.error(res.message ?? "Could not start download");
      return;
    }
    const url = String((res.data as { url?: string }).url ?? "");
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  };

  const downloadZip = async (folderPrefix: string) => {
    const res = await client.executeAction({
      actionId: "s3-download-folder-zip",
      input: { bucket, prefix: folderPrefix },
    });
    if (res.status !== "success") {
      notify.error(res.message ?? "Could not prepare ZIP");
      return;
    }
    const data = res.data as { base64?: string; filename?: string };
    if (data.base64) saveBase64File(data.filename ?? "folder.zip", data.base64);
  };

  const rowMenu = (entry: S3Object) => [
    {
      label: "Copy S3 URI",
      icon: <Glyph name="copy" />,
      onSelect: () => copyText(`s3://${bucket}/${entry.key}`, "S3 URI"),
    },
    ...(isFolder(entry)
      ? [
          {
            label: "Download as ZIP",
            icon: <Glyph name="download" />,
            onSelect: () => void downloadZip(entry.key),
          },
        ]
      : [
          {
            label: "Share temporary link",
            icon: <Glyph name="link" />,
            onSelect: () => setDialog({ kind: "share", entries: [entry] }),
          },
          {
            label: "Rename",
            icon: <Glyph name="edit" />,
            onSelect: () => setDialog({ kind: "rename", entries: [entry] }),
          },
        ]),
    {
      label: "Copy to…",
      icon: <Glyph name="copy" />,
      onSelect: () => setDialog({ kind: "copy", entries: [entry] }),
    },
    {
      label: "Move to…",
      icon: <Glyph name="move" />,
      onSelect: () => setDialog({ kind: "move", entries: [entry] }),
    },
    {
      label: "Delete",
      icon: <Glyph name="trash" />,
      tone: "danger" as const,
      onSelect: () => setDialog({ kind: "delete", entries: [entry] }),
    },
  ];

  const head = (key: Sort, label: string) => (
    <button
      type="button"
      aria-pressed={sort === key}
      onClick={() => setSort(key)}
    >
      {label}
      {sort === key ? " ↓" : ""}
    </button>
  );

  const deleting = dialog?.kind === "delete" ? dialog.entries : [];
  const deletingFolders = deleting.filter(isFolder).length;

  const splitColumns =
    opened && expanded
      ? "minmax(0, 1fr)"
      : opened
        ? "minmax(360px, 1fr) minmax(380px, 46%)"
        : "minmax(0, 1fr)";

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drop target; Upload does the same by keyboard
    <div
      className="s3-browser relative flex h-[calc(100dvh-156px)] min-h-[420px] flex-col gap-2.5"
      ref={root}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) {
          event.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setDropping(false);
      }}
      onDrop={drop}
    >
      <PathBar
        bucket={bucket}
        prefix={prefix}
        buckets={buckets}
        onNavigate={(path) => client.navigate(path)}
      />

      <div className="s3-toolbar flex min-h-10 flex-wrap items-center gap-2">
        {chosen.length ? (
          <div
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-[11px] border px-2 py-1"
            style={{
              borderColor:
                "color-mix(in srgb, var(--color-focus) 45%, var(--color-border))",
              background:
                "color-mix(in srgb, var(--color-focus) 9%, var(--color-surface))",
            }}
          >
            <Button
              variant="ghost"
              size="icon"
              aria-label="Clear selection (Esc)"
              title="Clear selection (Esc)"
              onClick={() => setSelected(new Set())}
            >
              <Glyph name="close" size={14} />
            </Button>
            <strong className="text-[13px]">{chosen.length} selected</strong>
            <small className="text-[12.5px] text-secondary">
              {bytes(chosen.reduce((sum, entry) => sum + (entry.size ?? 0), 0))}
              {chosen.some(isFolder) ? " in files, folders not counted" : ""}
            </small>
            <span className="flex-1" />
            <Button
              size="small"
              variant="secondary"
              onClick={() =>
                copyText(
                  chosen
                    .map((entry) => `s3://${bucket}/${entry.key}`)
                    .join("\n"),
                  "S3 URIs",
                )
              }
            >
              <Glyph name="copy" size={13} />
              Copy URIs
            </Button>
            <Button
              size="small"
              variant="secondary"
              onClick={() => setDialog({ kind: "copy", entries: chosen })}
            >
              Copy to…
            </Button>
            <Button
              size="small"
              variant="secondary"
              onClick={() => setDialog({ kind: "move", entries: chosen })}
            >
              <Glyph name="move" size={13} />
              Move to…
            </Button>
            <Button
              size="small"
              variant="danger"
              onClick={() => setDialog({ kind: "delete", entries: chosen })}
            >
              <Glyph name="trash" size={13} />
              Delete
            </Button>
          </div>
        ) : (
          <>
            <label
              className="dsui-list-search"
              style={{ width: 260, height: 34, borderRadius: 10 }}
            >
              <Glyph name="search" size={14} />
              <input
                type="search"
                aria-label="Names starting with…"
                placeholder="Names starting with…"
                value={filter}
                onChange={(event) =>
                  resetSelection(() => {
                    setFilter(event.target.value);
                    setTokens([undefined]);
                    setPageIndex(0);
                  })
                }
              />
            </label>
            {uploadingCount > 0 ? (
              <span className="text-[12.5px] text-secondary" role="status">
                Uploading {uploadingCount} file
                {uploadingCount === 1 ? "" : "s"}…
              </span>
            ) : null}
            <span className="flex-1" />
            <Button
              variant="secondary"
              onClick={() => setDialog({ kind: "folder" })}
            >
              <Glyph name="folderPlus" />
              New folder
            </Button>
            <Button onClick={() => picker.current?.click()}>
              <Glyph name="upload" />
              Upload
            </Button>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                void uploadFiles([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
          </>
        )}
      </div>

      {error ? (
        <p className="m-0 text-[12.5px] text-unavailable" role="alert">
          {error}
        </p>
      ) : null}

      <div
        className="grid min-h-0 flex-1 gap-3"
        style={{ gridTemplateColumns: splitColumns }}
      >
        <section
          className={
            opened && expanded
              ? "hidden"
              : "flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[14px] border border-border"
          }
          style={{
            background:
              "color-mix(in srgb, var(--color-surface-raised) 72%, transparent)",
          }}
          aria-label="Objects"
        >
          <div className="grid min-h-[34px] grid-cols-[28px_minmax(180px,1fr)_128px_82px_104px_66px] items-center gap-2.5 border-b border-border bg-surface px-3 text-[10px] font-semibold uppercase tracking-[0.08em] text-text-faint">
            <input
              type="checkbox"
              className="m-0 h-[15px] w-[15px] cursor-pointer accent-focus"
              aria-label="Select all on this page"
              checked={rows.length > 0 && chosen.length === rows.length}
              ref={(box) => {
                if (box)
                  box.indeterminate =
                    chosen.length > 0 && chosen.length < rows.length;
              }}
              onChange={() =>
                setSelected(
                  chosen.length === rows.length
                    ? new Set()
                    : new Set(rows.map((entry) => entry.key)),
                )
              }
            />
            {head("name", "Name")}
            <span className="truncate">Type</span>
            {head("size", "Size")}
            {head("modified", "Modified")}
            <span />
          </div>
          <div className="min-h-0 flex-1 overflow-auto" data-dsui-scroll>
            {rows.map((entry, index) => {
              const name = nameOf(entry.key);
              const folder = isFolder(entry);
              const isFocused = index === focus;
              const isOpened = entry.key === open;
              const isSelected = selected.has(entry.key);
              return (
                // biome-ignore lint/a11y/useKeyWithClickEvents: arrows and Enter are handled for the whole list
                // biome-ignore lint/a11y/noStaticElementInteractions: the name button is the control
                <div
                  key={entry.key}
                  className="group grid min-h-10 cursor-pointer grid-cols-[28px_minmax(180px,1fr)_128px_82px_104px_66px] items-center gap-2.5 border-b border-border px-3 text-[13px] hover:bg-surface-hover"
                  style={{
                    boxShadow: isFocused
                      ? "inset 2px 0 0 var(--color-focus)"
                      : undefined,
                    background: isOpened
                      ? "color-mix(in srgb, var(--color-focus) 11%, var(--color-surface))"
                      : isSelected
                        ? "color-mix(in srgb, var(--color-focus) 7%, var(--color-surface))"
                        : undefined,
                  }}
                  data-index={index}
                  data-focus={isFocused}
                  data-open={isOpened}
                  data-selected={isSelected}
                  onClick={(event) => clickRow(event, index)}
                >
                  <input
                    type="checkbox"
                    className="m-0 h-[15px] w-[15px] cursor-pointer accent-focus"
                    aria-label={`Select ${name}`}
                    checked={isSelected}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggle(index, event.shiftKey);
                    }}
                    onChange={() => undefined}
                  />
                  <span className="flex min-w-0 items-center gap-2.5">
                    <FileIcon name={folder ? entry.key : name} />
                    <button
                      type="button"
                      className="cursor-pointer truncate border-0 bg-transparent p-0 text-left text-[13px] font-medium text-primary"
                      title={name}
                      onClick={(event) => {
                        event.stopPropagation();
                        clickRow(event, index);
                      }}
                    >
                      {folder ? name.slice(0, -1) : name}
                    </button>
                    {entry.storageClass && entry.storageClass !== "STANDARD" ? (
                      <b className="flex-none rounded-[5px] border border-border px-1.5 py-[1px] text-[10.5px] font-semibold text-secondary">
                        {entry.storageClass}
                      </b>
                    ) : null}
                  </span>
                  <span className="truncate text-[12px] text-secondary">
                    {fileType(folder ? entry.key : name).label}
                  </span>
                  <span className="whitespace-nowrap tabular-nums text-secondary">
                    {folder ? "—" : bytes(entry.size ?? 0)}
                  </span>
                  <span
                    className="whitespace-nowrap text-[12px] text-muted"
                    title={
                      entry.lastModified ? exact(entry.lastModified) : undefined
                    }
                  >
                    {entry.lastModified ? stamp(entry.lastModified) : "—"}
                  </span>
                  {/* biome-ignore lint/a11y/useKeyWithClickEvents: only stops the row from opening */}
                  {/* biome-ignore lint/a11y/noStaticElementInteractions: only stops the row from opening */}
                  <span
                    className={
                      isOpened
                        ? "flex justify-end gap-0.5 opacity-100"
                        : "flex justify-end gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                    }
                    onClick={(event) => event.stopPropagation()}
                  >
                    {folder ? null : (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Download ${name}`}
                        title={`Download ${name}`}
                        onClick={() => void downloadObject(entry)}
                      >
                        <Glyph name="download" size={14} />
                      </Button>
                    )}
                    <Menu
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`More actions for ${name}`}
                        >
                          <Glyph name="more" />
                        </Button>
                      }
                      items={rowMenu(entry)}
                    />
                  </span>
                </div>
              );
            })}
            {!loading && !rows.length ? (
              <div className="grid justify-items-center gap-2 px-5 py-12 text-center">
                <FileIcon name="empty/" size={52} />
                <strong className="text-[14px]">
                  {filter
                    ? `No name starts with “${filter}”`
                    : "This folder is empty"}
                </strong>
                <p className="mb-1.5 mt-0 text-[13px] text-secondary">
                  {filter
                    ? "S3 matches the start of the name, and capital letters matter."
                    : "Drop files here, or use Upload."}
                </p>
                {filter ? (
                  <Button variant="secondary" onClick={() => setFilter("")}>
                    Clear search
                  </Button>
                ) : (
                  <Button onClick={() => picker.current?.click()}>
                    <Glyph name="upload" />
                    Upload files
                  </Button>
                )}
              </div>
            ) : null}
          </div>
          <footer className="flex items-center gap-2 border-t border-border px-3 py-2 text-[12px] text-muted">
            <span>
              {paged
                ? `Page ${pageIndex + 1} · ${rows.length.toLocaleString("en-US")} items${page.nextToken ? " · more follow" : " · last page"}`
                : `${rows.length.toLocaleString("en-US")} item${rows.length === 1 ? "" : "s"}`}
            </span>
            {paged && sort !== "name" ? (
              <span className="text-warning">Sorted within this page only</span>
            ) : null}
            <span className="flex-1" />
            {paged ? (
              <>
                <Button
                  variant="ghost"
                  size="small"
                  disabled={pageIndex === 0}
                  onClick={() => resetSelection(() => setPageIndex(0))}
                >
                  First
                </Button>
                <Button
                  variant="ghost"
                  size="small"
                  disabled={pageIndex === 0}
                  onClick={() =>
                    resetSelection(() =>
                      setPageIndex((i) => Math.max(0, i - 1)),
                    )
                  }
                >
                  <Glyph name="left" size={13} />
                  Previous
                </Button>
                <Button
                  variant="ghost"
                  size="small"
                  disabled={!page.nextToken}
                  onClick={() =>
                    resetSelection(() => {
                      const next = page.nextToken;
                      if (!next) return;
                      setTokens((prev) => {
                        const copy = prev.slice(0, pageIndex + 1);
                        copy.push(next);
                        return copy;
                      });
                      setPageIndex((i) => i + 1);
                    })
                  }
                >
                  Next
                  <Glyph name="right" size={13} />
                </Button>
              </>
            ) : null}
          </footer>
        </section>
        {opened ? (
          <Inspector
            client={client}
            bucket={bucket}
            entry={opened}
            tab={tab}
            onTab={setTab}
            expanded={expanded}
            onExpand={() => setExpanded(!expanded)}
            onClose={() => {
              setOpen(undefined);
              setExpanded(false);
            }}
            previewData={previewData}
            previewLoading={previewLoading}
            details={details}
            versions={versions}
            onShare={() => setDialog({ kind: "share", entries: [opened] })}
            onMove={(kind) => setDialog({ kind, entries: [opened] })}
          />
        ) : null}
      </div>

      {dropping ? (
        <div
          className="absolute inset-0 z-20 grid place-content-center justify-items-center gap-2 rounded-xl border-2 border-dashed border-focus"
          style={{
            background:
              "color-mix(in srgb, var(--color-surface) 92%, transparent)",
          }}
          aria-hidden="true"
        >
          <Glyph name="upload" size={34} />
          <strong>Drop to upload</strong>
          <code>
            s3://{bucket}/{prefix}
          </code>
        </div>
      ) : null}

      {dialog?.kind === "folder" ? (
        <NewFolder
          client={client}
          bucket={bucket}
          prefix={prefix}
          onCreated={reload}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
      {dialog?.kind === "copy" ||
      dialog?.kind === "move" ||
      dialog?.kind === "rename" ? (
        <MoveDialog
          client={client}
          mode={dialog.kind}
          bucket={bucket}
          prefix={prefix}
          buckets={buckets}
          entries={dialog.entries}
          onDone={reload}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
      {dialog?.kind === "share" && dialog.entries[0] ? (
        <ShareDialog
          client={client}
          bucket={bucket}
          entry={dialog.entries[0]}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(next) => (next ? undefined : setDialog(undefined))}
        title={
          deleting.length === 1
            ? `Delete ${nameOf(deleting[0]?.key ?? "")}?`
            : `Delete ${deleting.length} items?`
        }
        description={`${deletingFolders ? `Every object under ${deletingFolders === 1 ? "the folder" : `${deletingFolders} folders`} is deleted, including ones not listed here. ` : ""}This bucket may keep versions, so S3 adds delete markers and older versions remain.`}
        confirmLabel="Delete"
        tone="danger"
        onConfirm={async () => {
          const res = await client.executeAction({
            actionId: "s3-delete-objects",
            input: {
              bucket,
              keys: deleting.map((entry) => entry.key),
              prefix,
            },
          });
          if (res.status !== "success") {
            notify.error(res.message ?? "Delete failed");
            return;
          }
          if (deleting.some((entry) => entry.key === open)) setOpen(undefined);
          setSelected(new Set());
          notify.success(
            `Deleted ${deleting.length} item${deleting.length === 1 ? "" : "s"}`,
          );
          reload();
        }}
      />
    </div>
  );
}
