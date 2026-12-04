import { useState } from "react";
import type { Preview as PreviewData, S3Object } from "../context";
import { FileIcon, fileType } from "./filetypes";
import { bytes, nameOf } from "./format";

function parseDelimited(text: string, delimiter: string) {
  const lines = text.split(/\r?\n/).filter((line) => line.length > 0);
  const rows = lines.slice(0, 101).map((line) => line.split(delimiter));
  return {
    columns: rows[0] ?? [],
    rows: rows.slice(1),
    totalLines: lines.length,
  };
}

function Grid({
  columns,
  rows,
}: {
  columns: readonly string[];
  rows: readonly (readonly string[])[];
}) {
  return (
    <div className="min-h-0 flex-1 overflow-auto" data-dsui-scroll>
      <table className="w-full border-collapse font-mono text-[12px]">
        <thead>
          <tr>
            <th
              aria-label="Row"
              className="sticky top-0 w-9 border-b border-r border-border bg-inset px-2.5 py-1.5 text-right font-semibold text-muted"
            />
            {columns.map((column, i) => (
              <th
                // biome-ignore lint/suspicious/noArrayIndexKey: static preview header
                key={`${column}-${i}`}
                className="sticky top-0 max-w-[240px] truncate border-b border-r border-border bg-inset px-2.5 py-1.5 text-left font-semibold text-secondary"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: preview rows are static
            <tr key={index}>
              <td className="w-9 border-b border-r border-border px-2.5 py-1 text-right text-muted">
                {index + 1}
              </td>
              {columns.map((_, column) => {
                const value = row[column] ?? "";
                const isNull = value === "null" || value === "";
                return (
                  <td
                    // biome-ignore lint/suspicious/noArrayIndexKey: static preview cell
                    key={column}
                    className={
                      isNull
                        ? "max-w-[240px] truncate border-b border-r border-border px-2.5 py-1 text-text-faint"
                        : "max-w-[240px] truncate border-b border-r border-border px-2.5 py-1 text-primary"
                    }
                    title={value}
                  >
                    {value || "null"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SourceLines({ text, isLog }: { text: string; isLog?: boolean }) {
  const lines = text.split(/\r?\n/);
  return (
    <div
      className="min-h-0 flex-1 overflow-auto py-2.5 font-mono text-[12px] leading-[1.55]"
      data-dsui-scroll
    >
      {lines.map((line, index) => {
        const isError = isLog && /\b(ERROR|FATAL|EXCEPTION|WARN)\b/i.test(line);
        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: static preview lines
            key={index}
            className="grid grid-cols-[44px_minmax(0,1fr)] gap-2.5 pl-2 pr-3.5"
            style={
              isError
                ? {
                    background:
                      "color-mix(in srgb, var(--color-unavailable) 12%, transparent)",
                  }
                : undefined
            }
          >
            <span className="select-none text-right text-text-faint">
              {index + 1}
            </span>
            <code className="whitespace-pre-wrap break-words text-primary">
              {line || " "}
            </code>
          </div>
        );
      })}
    </div>
  );
}

export function Preview({
  entry,
  data,
  loading,
}: {
  entry: S3Object;
  data?: PreviewData;
  loading?: boolean;
}) {
  const [view, setView] = useState<"table" | "raw">("table");
  const name = nameOf(entry.key);
  const type = fileType(name);

  if (
    entry.storageClass === "GLACIER" ||
    entry.storageClass === "DEEP_ARCHIVE"
  ) {
    return (
      <div className="grid place-items-center gap-2 px-5 py-10 text-center text-secondary">
        <FileIcon name={name} size={44} />
        <strong>Archived in {entry.storageClass}</strong>
        <p className="m-0 text-[12.5px]">
          Restore the object from Glacier before downloading or previewing.
        </p>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="grid place-items-center gap-2 px-5 py-10 text-center text-secondary">
        <p className="m-0 text-[12.5px]" aria-busy="true">
          Loading preview…
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="grid place-items-center gap-2 px-5 py-10 text-center text-secondary">
        <FileIcon name={name} size={44} />
        <strong>No preview available</strong>
        <p className="m-0 text-[12.5px]">
          Download the object to inspect its contents.
        </p>
      </div>
    );
  }

  if (data.kind === "image") {
    return (
      <div
        className="grid min-h-0 flex-1 place-items-center overflow-auto p-4"
        data-dsui-scroll
      >
        <img
          className="max-h-full max-w-full rounded-lg"
          src={data.content}
          alt={name}
        />
      </div>
    );
  }

  if (data.kind === "binary") {
    return (
      <div className="grid place-items-center gap-2 px-5 py-10 text-center text-secondary">
        <FileIcon name={name} size={44} />
        <strong>{type.label}</strong>
        <p className="m-0 text-[12.5px]">
          Binary file ({bytes(entry.size ?? 0)}). Download to open it locally.
        </p>
      </div>
    );
  }

  if (type.preview === "table") {
    const delimiter = name.toLowerCase().endsWith(".tsv") ? "\t" : ",";
    const parsed = parseDelimited(data.content, delimiter);
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2.5 border-b border-border px-3.5 py-2.5">
          <div className="dsui-segments">
            <button
              type="button"
              aria-pressed={view === "table"}
              onClick={() => setView("table")}
            >
              Table
            </button>
            <button
              type="button"
              aria-pressed={view === "raw"}
              onClick={() => setView("raw")}
            >
              Raw
            </button>
          </div>
          <p className="m-0 text-[12px] text-muted">
            First {parsed.rows.length} rows
            {data.truncated ? " (truncated)" : ""}
          </p>
        </div>
        {view === "table" ? (
          <Grid columns={parsed.columns} rows={parsed.rows} />
        ) : (
          <SourceLines text={data.content} />
        )}
      </div>
    );
  }

  let displayText = data.content;
  if (type.preview === "json") {
    try {
      displayText = JSON.stringify(JSON.parse(data.content), null, 2);
    } catch {
      // Keep raw content if NDJSON or partial truncated JSON.
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {data.truncated ? (
        <div className="flex items-center justify-between gap-2.5 border-b border-border px-3.5 py-2.5">
          <p className="m-0 text-[12px] text-muted">
            Showing the beginning of the file.
          </p>
        </div>
      ) : null}
      <SourceLines text={displayText} isLog={type.preview === "log"} />
    </div>
  );
}
