import { Button } from "@northgraindata/dsui-ui";
import type { CalloutProps } from "../primitives/callout";
import { type ComponentProps, componentProps } from "../runtime";
import { WorkbenchIcon } from "./icons";

export default function Callout({ client, node, context }: ComponentProps) {
  const props = componentProps<CalloutProps>(node);
  if (!props) return null;
  const title = resolve(props.title, context);
  const message = resolve(props.message, context);
  const path = resolve(props.link?.path, context);
  const label = resolve(props.link?.label, context);
  const tone = resolve(props.tone, context) ?? "unavailable";
  if (!title) return null;
  const compact = !message && !(label && path);
  return (
    <section
      className="dsui-callout"
      data-tone={tone}
      data-compact={compact ? "" : undefined}
    >
      {compact ? (
        <>
          <WorkbenchIcon
            name={tone === "warning" ? "warning" : "activity"}
            size={14}
          />
          <p>{title}</p>
        </>
      ) : (
        <>
          <h3>{title}</h3>
          {message ? <pre>{message}</pre> : null}
          {label && path ? (
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={() => client.navigate(path)}
            >
              {label}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

function resolve(
  value: unknown,
  context: Record<string, unknown> | undefined,
): string | undefined {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object" || !("field" in value))
    return undefined;
  const found = context?.[String(value.field)];
  return found === undefined || found === null ? undefined : String(found);
}
