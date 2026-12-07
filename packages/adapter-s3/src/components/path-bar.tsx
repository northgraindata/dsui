import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { s3Art } from "../art";
import type { S3Bucket } from "../context";
import { copyText, folderPath, parentOf, parseLocation } from "./format";
import { Glyph } from "./icons";

export function PathBar({
  bucket,
  prefix,
  buckets,
  onNavigate,
}: {
  bucket: string;
  prefix: string;
  buckets: readonly S3Bucket[];
  onNavigate: (path: string) => void;
}) {
  const [typing, setTyping] = useState<string>();
  const [problem, setProblem] = useState("");
  const parts = prefix.split("/").filter(Boolean);

  const submit = (text: string) => {
    const target = parseLocation(text, bucket);
    if (
      buckets.length > 0 &&
      !buckets.some((item) => item.name === target.bucket)
    ) {
      return setProblem(`No bucket named ${target.bucket}`);
    }
    setTyping(undefined);
    if (target.key && !target.key.endsWith("/")) {
      onNavigate(folderPath(target.bucket, parentOf(target.key), target.key));
      return;
    }
    const folder =
      target.key && !target.key.endsWith("/") ? `${target.key}/` : target.key;
    onNavigate(folderPath(target.bucket, folder));
  };

  if (typing !== undefined) {
    return (
      <form
        className="flex min-w-0 items-center gap-2 rounded-[11px] border border-focus bg-surface py-1 pl-2.5 pr-3"
        onSubmit={(event) => {
          event.preventDefault();
          submit(typing);
        }}
      >
        <Glyph name="arrow" />
        <input
          // biome-ignore lint/a11y/noAutofocus: opened by an explicit click or G shortcut
          autoFocus
          aria-label="Go to S3 path"
          className="h-8 min-w-0 flex-1 border-0 bg-transparent font-mono text-[12.5px] text-primary outline-none"
          value={typing}
          onChange={(event) => {
            setTyping(event.target.value);
            setProblem("");
          }}
          onKeyDown={(event) => event.key === "Escape" && setTyping(undefined)}
          onBlur={() => setTyping(undefined)}
        />
        <small
          className={
            problem ? "text-[12px] text-unavailable" : "text-[12px] text-muted"
          }
        >
          {problem || "Enter to go · paste an s3:// URI, an ARN or a key"}
        </small>
      </form>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-[11px] border border-border-strong bg-surface py-1 pl-2.5 pr-1.5">
      <img
        className="flex-none rounded-[22%]"
        src={s3Art.buckets}
        width={22}
        height={22}
        alt=""
      />
      <nav
        aria-label="Folder path"
        className="flex min-w-0 flex-wrap items-center"
      >
        <button
          type="button"
          className="cursor-pointer rounded-md border-0 bg-transparent px-1.5 py-[3px] text-[13px] text-secondary hover:bg-surface-hover hover:text-primary"
          onClick={() => onNavigate("/")}
        >
          Buckets
        </button>
        <i className="not-italic text-text-faint">/</i>
        <button
          type="button"
          className={
            parts.length
              ? "cursor-pointer rounded-md border-0 bg-transparent px-1.5 py-[3px] text-[13px] text-secondary hover:bg-surface-hover hover:text-primary"
              : "cursor-pointer rounded-md border-0 bg-transparent px-1.5 py-[3px] text-[13px] font-semibold text-primary hover:bg-surface-hover"
          }
          onClick={() => onNavigate(folderPath(bucket, ""))}
          aria-current={parts.length ? undefined : "page"}
        >
          {bucket}
        </button>
        {parts.map((part, index) => {
          const target = `${parts.slice(0, index + 1).join("/")}/`;
          const isCurrent = index === parts.length - 1;
          return (
            <span key={target} className="inline-flex min-w-0 items-center">
              <i className="not-italic text-text-faint">/</i>
              <button
                type="button"
                className={
                  isCurrent
                    ? "cursor-pointer overflow-wrap-anywhere rounded-md border-0 bg-transparent px-1.5 py-[3px] text-[13px] font-semibold text-primary hover:bg-surface-hover"
                    : "cursor-pointer overflow-wrap-anywhere rounded-md border-0 bg-transparent px-1.5 py-[3px] text-[13px] text-secondary hover:bg-surface-hover hover:text-primary"
                }
                onClick={() => onNavigate(folderPath(bucket, target))}
                aria-current={isCurrent ? "page" : undefined}
              >
                {part}
              </button>
            </span>
          );
        })}
      </nav>
      <button
        type="button"
        className="s3-path-space min-w-6 flex-1 self-stretch cursor-text border-0 bg-transparent"
        aria-label="Type a path"
        onClick={() => setTyping(`s3://${bucket}/${prefix}`)}
      />
      <Button
        variant="ghost"
        size="icon"
        aria-label="Type or paste a path (G)"
        title="Type or paste a path (G)"
        onClick={() => setTyping(`s3://${bucket}/${prefix}`)}
      >
        <Glyph name="edit" size={14} />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Copy S3 URI of this folder"
        title="Copy S3 URI of this folder"
        onClick={() => copyText(`s3://${bucket}/${prefix}`, "S3 URI")}
      >
        <Glyph name="copy" size={14} />
      </Button>
    </div>
  );
}
