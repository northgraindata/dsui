/* What waits for the user, and how much they have chosen to let through. */
import type { Conversation } from "../agent/model";
import { stepOf } from "./activity";
import { ui } from "./host-ui";
import { React } from "./react";

type ToolRun = Conversation["tools"][number];
type Service = { id: string; name: string; iconUrl?: string };
export type Decision = "once" | "always" | "decline";
export type Approvals = { mode: "ask" | "safe" | "all"; allowed: number };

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
  return {
    name: words(String(args.actionId ?? stepOf(tool, services).title)),
    where: service?.name ?? String(args.serviceId ?? args.pluginId ?? ""),
    iconUrl: service?.iconUrl,
    fields: entries
      .filter(([, value]) => !long(value))
      .map(([key, value]) => [words(key), text(value)] as const),
    blocks: entries
      .filter(([, value]) => long(value))
      .map(([key, value]) => [words(key), text(value)] as const),
  };
}

export function ApprovalCard({
  tool,
  services,
  decide,
}: {
  tool: ToolRun;
  services: readonly Service[];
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
      <footer>
        <ui.Button size="small" disabled={sent} onClick={() => answer("once")}>
          Allow once
        </ui.Button>
        <ui.Button
          size="small"
          variant="secondary"
          disabled={sent}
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
        “Always allow” covers {request.name.toLowerCase()} on {request.where},
        for you.
      </small>
    </section>
  );
}

export function ModeSelect({
  approvals,
  change,
}: {
  approvals: Approvals;
  change(input: { mode?: Approvals["mode"]; forget?: boolean }): void;
}) {
  return (
    <ui.Select
      ariaLabel="Permissions"
      variant="ghost"
      size="small"
      value={approvals.mode}
      onValueChange={(value) =>
        change(
          value === "forget"
            ? { forget: true }
            : { mode: value as Approvals["mode"] },
        )
      }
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
          description: "Everything runs without asking.",
        },
        ...(approvals.allowed
          ? [
              {
                value: "forget",
                label: `Forget allowed actions (${approvals.allowed})`,
                description: "Ask about them again.",
              },
            ]
          : []),
      ]}
    />
  );
}
