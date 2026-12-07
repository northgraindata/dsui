import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import { Button, Input, Modal, notify, Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import type { S3Bucket, S3Object } from "../context";
import { FileIcon } from "./filetypes";
import { copyText, nameOf, parentOf } from "./format";
import { Glyph } from "./icons";

type Client = ComponentProps["client"];

function Title({
  iconName,
  text,
  detail,
}: {
  iconName: string;
  text: string;
  detail: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <FileIcon name={iconName} size={36} />
      <div>
        <strong className="block break-all text-[13px] text-primary">
          {text}
        </strong>
        <small className="block text-[12px] text-secondary">{detail}</small>
      </div>
    </div>
  );
}

export function NewFolder({
  client,
  bucket,
  prefix,
  onCreated,
  onClose,
}: {
  client: Client;
  bucket: string;
  prefix: string;
  onCreated: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const invalid = name.includes("/");

  const submit = async () => {
    if (!name || invalid || busy) return;
    setBusy(true);
    try {
      const res = await client.executeAction({
        actionId: "s3-create-folder",
        input: { bucket, key: `${prefix}${name}/` },
      });
      if (res.status !== "success") {
        notify.error(res.message ?? "Could not create folder");
        return;
      }
      notify.success(`Created ${name}/`);
      onCreated();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title="New folder"
    >
      <div className="grid gap-3.5">
        <Title
          iconName="folder/"
          text={`s3://${bucket}/${prefix}${name || "…"}/`}
          detail="S3 has no folders. This creates an empty object whose key ends with a slash."
        />
        <div className="grid gap-1.5">
          <span className="text-[12px] font-semibold text-secondary">
            Folder name
          </span>
          <Input
            aria-label="Folder name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void submit();
            }}
          />
          {invalid ? (
            <small className="text-[12px] text-unavailable">
              A folder name cannot contain a slash.
            </small>
          ) : null}
        </div>
        <footer className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!name || invalid || busy}
            onClick={() => void submit()}
          >
            <Glyph name="folderPlus" />
            Create folder
          </Button>
        </footer>
      </div>
    </Modal>
  );
}

export type TransferMode = "copy" | "move" | "rename";

export function MoveDialog({
  client,
  mode,
  bucket,
  prefix,
  buckets,
  entries,
  onDone,
  onClose,
}: {
  client: Client;
  mode: TransferMode;
  bucket: string;
  prefix: string;
  buckets: readonly S3Bucket[];
  entries: readonly S3Object[];
  onDone: () => void;
  onClose: () => void;
}) {
  const first = entries[0];
  const single = entries.length === 1 && first;
  const [targetBucket, setTargetBucket] = useState(bucket);
  const [destination, setDestination] = useState(
    mode === "rename" && single ? nameOf(single.key) : prefix,
  );
  const [busy, setBusy] = useState(false);

  const label =
    mode === "rename" ? "Rename" : mode === "copy" ? "Copy here" : "Move here";
  const title =
    mode === "rename"
      ? `Rename ${single ? nameOf(single.key) : ""}`
      : `${mode === "copy" ? "Copy" : "Move"} ${entries.length} item${entries.length === 1 ? "" : "s"}`;

  const apply = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const folderPrefix =
        destination && !destination.endsWith("/")
          ? `${destination}/`
          : destination;
      for (const entry of entries) {
        const destinationKey =
          mode === "rename"
            ? `${parentOf(entry.key)}${destination.replace(/^\/+/, "")}`
            : `${folderPrefix}${nameOf(entry.key)}`;
        const res = await client.executeAction({
          actionId: "s3-copy",
          input: {
            bucket,
            key: entry.key,
            destinationBucket: targetBucket,
            destinationKey,
            move: mode !== "copy",
          },
        });
        if (res.status !== "success") {
          notify.error(res.message ?? `${label} failed`);
          return;
        }
      }
      notify.success(
        mode === "rename"
          ? `Renamed to ${destination}`
          : `${mode === "copy" ? "Copied" : "Moved"} ${entries.length} item${entries.length === 1 ? "" : "s"}`,
      );
      onDone();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={title}
    >
      <div className="grid gap-3.5">
        {mode === "rename" && single ? (
          <Title
            iconName={single.key}
            text={nameOf(single.key)}
            detail="In S3, renaming copies the object to the new key and deletes the old one."
          />
        ) : (
          <Title
            iconName={first?.key ?? "folder/"}
            text={`To s3://${targetBucket}/${destination || ""}`}
            detail={
              mode === "move"
                ? "Copies each object, then deletes the original."
                : "Keeps the original objects where they are."
            }
          />
        )}
        {mode !== "rename" ? (
          <div className="grid gap-1.5">
            <span className="text-[12px] font-semibold text-secondary">
              Bucket
            </span>
            <Select
              aria-label="Destination bucket"
              value={targetBucket}
              onValueChange={setTargetBucket}
              options={
                buckets.length
                  ? buckets.map((item) => ({
                      value: item.name,
                      label: item.name,
                    }))
                  : [{ value: bucket, label: bucket }]
              }
            />
          </div>
        ) : null}
        <div className="grid gap-1.5">
          <span className="text-[12px] font-semibold text-secondary">
            {mode === "rename" ? "New name" : "Folder prefix"}
          </span>
          <Input
            aria-label={mode === "rename" ? "New name" : "Folder prefix"}
            value={destination}
            onChange={(event) => setDestination(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void apply();
            }}
          />
        </div>
        <footer className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={(mode === "rename" && !destination) || busy}
            onClick={() => void apply()}
          >
            {label}
          </Button>
        </footer>
      </div>
    </Modal>
  );
}

const EXPIRATIONS = [
  { label: "15 minutes", seconds: 900 },
  { label: "1 hour", seconds: 3600 },
  { label: "12 hours", seconds: 43_200 },
  { label: "7 days", seconds: 604_800 },
];

export function ShareDialog({
  client,
  bucket,
  entry,
  onClose,
}: {
  client: Client;
  bucket: string;
  entry: S3Object;
  onClose: () => void;
}) {
  const [seconds, setSeconds] = useState(3600);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      const res = await client.executeAction({
        actionId: "s3-presign-get",
        input: { bucket, key: entry.key, expiresIn: seconds },
      });
      if (res.status !== "success") {
        notify.error(res.message ?? "Could not create link");
        return;
      }
      setUrl(String((res.data as { url?: string }).url ?? ""));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={`Share ${nameOf(entry.key)}`}
    >
      <div className="grid gap-3.5">
        <Title
          iconName={entry.key}
          text={`s3://${bucket}/${entry.key}`}
          detail="Creates a signed URL that lets anyone with the link read this object until it expires."
        />
        <div className="grid gap-1.5">
          <span className="text-[12px] font-semibold text-secondary">
            Expires in
          </span>
          <div className="dsui-segments">
            {EXPIRATIONS.map((opt) => (
              <button
                key={opt.seconds}
                type="button"
                aria-pressed={seconds === opt.seconds}
                onClick={() => {
                  setSeconds(opt.seconds);
                  setUrl("");
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        {url ? (
          <div className="flex items-center gap-2">
            <Input readOnly aria-label="Presigned URL" value={url} />
            <Button
              size="small"
              onClick={() => copyText(url, "Presigned link")}
            >
              <Glyph name="copy" size={13} />
              Copy
            </Button>
          </div>
        ) : null}
        <footer className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {!url ? (
            <Button disabled={busy} onClick={() => void create()}>
              <Glyph name="link" />
              Create link
            </Button>
          ) : null}
        </footer>
      </div>
    </Modal>
  );
}
