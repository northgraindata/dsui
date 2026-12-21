/* What waits for the user, and how much they have chosen to let through. */
import type { Conversation } from "../agent/model";
import { stepOf } from "./activity";
import { ui } from "./host-ui";
import { React } from "./react";

type ToolRun = Conversation["tools"][number];
type Service = { id: string; name: string; iconUrl?: string };
export type Decision = "once" | "always" | "decline";
export type Approvals = {
  mode: "ask" | "safe" | "all";
  autoModeAllowed: boolean;
};

const words = (value: string) => {
  const text = value.replace(/[-_]/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Everything the action would be run with, so nothing is approved unseen. */
export function actionRequest(tool: ToolRun, services: readonly Service[]) {
  const args = Object(tool.input) as Record<string, unknown>;
  const service = services.find((item) => item.id === args.serviceId);
  const input = args.input;
  const entries: [string, unknown][] =
    input && typeof input === "object" && !Array.isArray(input)
      ? Object.entries(input)
      : input === undefined || input === null
        ? []
        : [["input", input]];
  const long = (value: unknown) =>
    typeof value !== "string"
      ? typeof value === "object" && value !== null
      : value.length > 60 || value.includes("\n");
  const text = (value: unknown) =>
    typeof value === "string" ? value : JSON.stringify(value, null, 2);
  const preview = tool.approval?.preview;
  if (preview)
    return {
      name: preview.title,
      where:
        preview.target ??
        service?.name ??
        String(args.serviceId ?? args.pluginId ?? ""),
      iconUrl: service?.iconUrl,
      summary: tool.approval?.summary,
      fields: preview.details
        .filter(({ value }) => !long(value))
        .map(({ label, value }) => [label, value] as const),
      blocks: preview.details
        .filter(({ value }) => long(value))
        .map(({ label, value }) => [label, value] as const),
      changes: preview.changes,
    };
  return {
    name: words(String(args.actionId ?? stepOf(tool, services).title)),
    where: service?.name ?? String(args.serviceId ?? args.pluginId ?? ""),
    iconUrl: service?.iconUrl,
    summary: tool.approval?.summary,
    changes: [],
    fields: entries
      .filter(([, value]) => !long(value))
      .map(([key, value]) => [words(key), text(value)] as const),
    blocks: entries
      .filter(([, value]) => long(value))
      .map(([key, value]) => [words(key), text(value)] as const),
  };
}

type Change = NonNullable<
  NonNullable<ToolRun["approval"]>["preview"]
>["changes"][number];

const statusTags: Record<Change["status"], string | undefined> = {
  added: "New",
  deleted: "Deleted",
  modified: undefined,
};

function lineClass(line: string) {
  if (line.startsWith("+")) return "da-diff-add";
  if (line.startsWith("-")) return "da-diff-del";
  if (line.startsWith("@@")) return "da-diff-hunk";
  return undefined;
}

/** One file the action would change, opened to its diff. */
function FileChange({ change, open }: { change: Change; open: boolean }) {
  const tag = statusTags[change.status];
  return (
    <details open={open}>
      <summary>
        <span className="da-change-path">{change.path}</span>
        {tag ? <span className="da-change-tag">{tag}</span> : null}
        <span className="da-added">+{change.added}</span>
        <span className="da-removed">−{change.removed}</span>
      </summary>
      {change.diff ? (
        <pre className="da-diff">
          {change.diff.split("\n").map((line, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: lines of one fixed diff
            <span key={index} className={lineClass(line)}>
              {line}
              {"\n"}
            </span>
          ))}
        </pre>
      ) : (
        <p className="da-diff-none">
          The change to this file is too large to show here.
        </p>
      )}
    </details>
  );
}

export function ApprovalCard({
  tool,
  services,
  autoModeAllowed,
  decide,
}: {
  tool: ToolRun;
  services: readonly Service[];
  autoModeAllowed: boolean;
  decide(decision: Decision): Promise<void>;
}) {
  const [sent, setSent] = React.useState(false);
  const request = actionRequest(tool, services);
  const answer = (decision: Decision) => {
    setSent(true);
    void decide(decision).catch(() => setSent(false));
  };
  return (
    <section className="da-approval" aria-label="Waiting for your approval">
      <header>
        {request.iconUrl ? (
          <img src={request.iconUrl} alt="" width={20} height={20} />
        ) : null}
        <div>
          <strong>{request.name}</strong>
          <small>{request.where}</small>
        </div>
        {tool.approval?.safe ? null : (
          <span className="da-risk">May be irreversible</span>
        )}
      </header>
      {request.summary ? (
        <p className="da-approval-summary">{request.summary}</p>
      ) : null}
      {request.fields.length ? (
        <dl>
          {request.fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {request.blocks.map(([label, value]) => (
        <figure key={label}>
          <figcaption>{label}</figcaption>
          <pre>{value}</pre>
        </figure>
      ))}
      {request.changes.length ? (
        <div className="da-changes">
          {request.changes.map((change) => (
            <FileChange
              key={change.path}
              change={change}
              open={request.changes.length === 1}
            />
          ))}
        </div>
      ) : null}
      <footer>
        <ui.Button size="small" disabled={sent} onClick={() => answer("once")}>
          Allow once
        </ui.Button>
        <ui.Button
          size="small"
          variant="secondary"
          disabled={sent || !autoModeAllowed}
          onClick={() => answer("always")}
        >
          Always allow
        </ui.Button>
        <ui.Button
          size="small"
          variant="ghost"
          disabled={sent}
          onClick={() => answer("decline")}
        >
          Decline
        </ui.Button>
      </footer>
      <small>
        {autoModeAllowed
          ? "“Always allow” stops asking about any action, until you change it below."
          : "“Always allow” is turned off by your administrator."}
      </small>
    </section>
  );
}

export function ModeSelect({
  approvals,
  change,
}: {
  approvals: Approvals;
  change(mode: Approvals["mode"]): void;
}) {
  return (
    <ui.Select
      ariaLabel="Permissions"
      variant="ghost"
      size="small"
      value={approvals.mode}
      onValueChange={(value) => change(value as Approvals["mode"])}
      options={[
        {
          value: "ask",
          label: "Ask before changes",
          description: "Every action waits for you.",
        },
        {
          value: "safe",
          label: "Allow safe",
          description: "Safe actions run. The rest waits for you.",
        },
        {
          value: "all",
          label: "Always allow",
          description: approvals.autoModeAllowed
            ? "Everything runs without asking."
            : "Turned off by your administrator.",
          disabled: !approvals.autoModeAllowed,
        },
      ]}
    />
  );
}
