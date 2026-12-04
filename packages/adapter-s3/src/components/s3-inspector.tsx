import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { Button, notify } from "@northgraindata/dsui-ui";
import type {
  ObjectVersion,
  Preview as PreviewData,
  S3Object,
  S3ObjectDetails,
} from "../context";
import { FileIcon, fileType } from "./filetypes";
import { bytes, copyText, exact, nameOf, stamp } from "./format";
import { Glyph } from "./icons";
import type { TransferMode } from "./s3-dialogs";
import { Preview } from "./s3-preview";

type Client = ComponentProps["client"];

function Fact({
  label,
  value,
  copy,
}: {
  label: string;
  value: string;
  copy?: boolean;
}) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="m-0 flex min-w-0 items-center gap-1.5">
        <span className="break-words font-mono text-[12px] text-primary">
          {value}
        </span>
        {copy ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Copy ${label}`}
            title={`Copy ${label}`}
            onClick={() => copyText(value, label)}
          >
            <Glyph name="copy" size={13} />
          </Button>
        ) : null}
      </dd>
    </>
  );
}

function Details({
  bucket,
  entry,
  details,
}: {
  bucket: string;
  entry: S3Object;
  details?: S3ObjectDetails;
}) {
  const name = nameOf(entry.key);
  const type = fileType(name);
  const size = details?.size ?? entry.size ?? 0;
  const metaEntries = Object.entries(details?.metadata ?? {});
  const tagEntries = Object.entries(details?.tags ?? {});

  return (
    <div className="min-h-0 flex-1 overflow-auto p-3.5" data-dsui-scroll>
      <dl className="m-0 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[12.5px]">
        <Fact label="S3 URI" value={`s3://${bucket}/${entry.key}`} copy />
        <Fact label="ARN" value={`arn:aws:s3:::${bucket}/${entry.key}`} copy />
        <Fact
          label="Size"
          value={`${bytes(size)} (${size.toLocaleString("en-US")} bytes)`}
        />
        <Fact
          label="Last modified"
          value={exact(details?.lastModified || entry.lastModified)}
        />
        <Fact label="Type" value={type.label} />
        <Fact
          label="Content type"
          value={
            details?.contentType ||
            entry.contentType ||
            "application/octet-stream"
          }
        />
        <Fact
          label="Storage class"
          value={details?.storageClass || entry.storageClass || "STANDARD"}
        />
        <Fact
          label="Encryption"
          value={details?.encryption || "AES256 (SSE-S3)"}
        />
        <Fact
          label="ETag"
          value={details?.eTag || entry.eTag || "—"}
          copy={Boolean(details?.eTag || entry.eTag)}
        />
      </dl>
      {metaEntries.length ? (
        <>
          <h3 className="mb-2 mt-4.5 text-[12px] font-semibold text-secondary">
            Metadata
          </h3>
          <dl className="m-0 grid grid-cols-[120px_minmax(0,1fr)] gap-x-3 gap-y-2 text-[12.5px]">
            {metaEntries.map(([k, v]) => (
              <Fact key={k} label={k} value={v} />
            ))}
          </dl>
        </>
      ) : null}
      {tagEntries.length ? (
        <>
          <h3 className="mb-2 mt-4.5 text-[12px] font-semibold text-secondary">
            Tags
          </h3>
          <p className="m-0 flex flex-wrap gap-1.5">
            {tagEntries.map(([k, v]) => (
              <span
                key={k}
                className="rounded-full border border-border bg-inset px-2 py-0.5 text-[11.5px] text-secondary"
              >
                {k}: {v}
              </span>
            ))}
          </p>
        </>
      ) : null}
    </div>
  );
}

function Versions({
  versions,
  onDownloadVersion,
}: {
  versions: readonly ObjectVersion[];
  onDownloadVersion: (versionId: string) => void;
}) {
  if (!versions.length) {
    return (
      <div className="grid place-items-center gap-2 px-5 py-10 text-center text-secondary">
        <strong>No versions</strong>
        <p className="m-0 text-[12.5px]">
          Versioning may be disabled or this object has a single version.
        </p>
      </div>
    );
  }
  return (
    <ul
      className="m-0 min-h-0 flex-1 list-none overflow-auto p-0"
      data-dsui-scroll
    >
      {versions.map((version) => (
        <li
          key={version.id || version.modified}
          className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2.5 border-b border-border px-3.5 py-2.5"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <strong className="text-[12.5px] text-primary">
              {stamp(version.modified)}
            </strong>
            {version.latest ? (
              <b
                className="rounded-[5px] px-1.5 py-[1px] text-[11px] font-semibold text-healthy"
                style={{
                  background:
                    "color-mix(in srgb, var(--color-healthy) 16%, transparent)",
                }}
              >
                Current
              </b>
            ) : null}
            {version.deleted ? (
              <b
                className="rounded-[5px] px-1.5 py-[1px] text-[11px] font-semibold text-unavailable"
                style={{
                  background:
                    "color-mix(in srgb, var(--color-unavailable) 16%, transparent)",
                }}
              >
                Delete marker
              </b>
            ) : null}
            <code className="basis-full break-all font-mono text-[11px] text-muted">
              {version.id || "null"}
            </code>
          </div>
          <small className="text-[12px] text-secondary">
            {version.deleted ? "" : bytes(version.size)}
          </small>
          {version.deleted ? (
            <span />
          ) : (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Download this version"
              title="Download this version"
              onClick={() => onDownloadVersion(version.id)}
            >
              <Glyph name="download" size={14} />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Inspector({
  client,
  bucket,
  entry,
  tab,
  expanded,
  previewData,
  previewLoading,
  details,
  versions,
  onTab,
  onExpand,
  onClose,
  onShare,
  onMove,
}: {
  client: Client;
  bucket: string;
  entry: S3Object;
  tab: string;
  expanded: boolean;
  previewData?: PreviewData;
  previewLoading?: boolean;
  details?: S3ObjectDetails;
  versions: readonly ObjectVersion[];
  onTab: (tab: string) => void;
  onExpand: () => void;
  onClose: () => void;
  onShare: () => void;
  onMove: (mode: TransferMode) => void;
}) {
  const name = nameOf(entry.key);
  const archived =
    entry.storageClass === "GLACIER" || entry.storageClass === "DEEP_ARCHIVE";

  const downloadObject = async () => {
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

  return (
    <aside
      className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-[14px] border border-border-strong bg-surface"
      aria-label={`File ${name}`}
    >
      <header className="flex items-center gap-2.5 pb-2.5 pl-3.5 pr-3 pt-3">
        <FileIcon name={name} size={36} />
        <div className="min-w-0 flex-1">
          <strong
            className="block truncate text-[14px] text-primary"
            title={name}
          >
            {name}
          </strong>
          <small className="block text-[12px] text-muted">
            {fileType(name).label} · {bytes(details?.size ?? entry.size ?? 0)} ·{" "}
            {stamp(details?.lastModified || entry.lastModified)}
          </small>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={expanded ? "Show the list again" : "Widen preview"}
          title={expanded ? "Show the list again" : "Widen preview"}
          onClick={onExpand}
        >
          <Glyph name="expand" size={14} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close preview"
          title="Close preview"
          onClick={onClose}
        >
          <Glyph name="close" size={14} />
        </Button>
      </header>
      <div className="flex items-center gap-1.5 px-3.5 pb-2.5">
        <Button
          size="small"
          disabled={archived}
          onClick={() => void downloadObject()}
        >
          <Glyph name="download" size={13} />
          Download
        </Button>
        <Button
          size="small"
          variant="secondary"
          disabled={archived}
          onClick={onShare}
        >
          <Glyph name="link" size={13} />
          Share
        </Button>
        <Button
          size="small"
          variant="secondary"
          onClick={() => copyText(`s3://${bucket}/${entry.key}`, "S3 URI")}
        >
          <Glyph name="copy" size={13} />
          Copy URI
        </Button>
        <span className="flex-1" />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Rename"
          title="Rename"
          onClick={() => onMove("rename")}
        >
          <Glyph name="edit" size={14} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Move"
          title="Move"
          onClick={() => onMove("move")}
        >
          <Glyph name="move" size={14} />
        </Button>
      </div>
      <div
        className="flex gap-4 border-b border-border px-3.5"
        role="tablist"
        aria-label="Inspector tabs"
      >
        {["Preview", "Details", "Versions"].map((label) => {
          const active = tab === label;
          return (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={active}
              className={
                active
                  ? "cursor-pointer border-0 border-b-2 border-primary bg-transparent px-0.5 py-2 text-[12.5px] font-semibold text-primary"
                  : "cursor-pointer border-0 border-b-2 border-transparent bg-transparent px-0.5 py-2 text-[12.5px] font-medium text-muted hover:text-secondary"
              }
              onClick={() => onTab(label)}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tab === "Preview" ? (
          <Preview
            key={entry.key}
            entry={entry}
            data={previewData}
            loading={previewLoading}
          />
        ) : tab === "Details" ? (
          <Details bucket={bucket} entry={entry} details={details} />
        ) : (
          <Versions
            versions={versions}
            onDownloadVersion={() => void downloadObject()}
          />
        )}
      </div>
    </aside>
  );
}
