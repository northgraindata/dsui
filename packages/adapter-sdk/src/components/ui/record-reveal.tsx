/*
 * A value that is read only when the reader asks for it, such as a variable
 * that may hold a secret. It is dropped again when hidden.
 */
import { Button, notify } from "@northgraindata/dsui-ui";
import type { TableColumn } from "../primitives/table";
import type { ComponentProps } from "../runtime";

export type Revealed =
  | { loading: true }
  | { value: string }
  | { error: string };

const pretty = (value: string) => {
  if (!/^\s*[[{]/.test(value)) return value;
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
};

export function RevealCell({
  client,
  spec,
  row,
  name,
  state,
  onChange,
}: {
  client: ComponentProps["client"];
  spec: NonNullable<TableColumn["reveal"]>;
  row: Record<string, unknown>;
  name: string;
  state: Revealed | undefined;
  onChange: (next: Revealed | undefined) => void;
}) {
  const read = async () => {
    onChange({ loading: true });
    try {
      const result = await client.executeResource({
        resourceId: spec.resourceId,
        input: Object.fromEntries(
          Object.entries(spec.input).map(([key, field]) => [key, row[field]]),
        ),
      });
      const value = (result as { value?: unknown } | null)?.value;
      onChange(
        typeof value === "string"
          ? { value }
          : { error: "The value could not be read." },
      );
    } catch (cause) {
      onChange({
        error:
          cause instanceof Error
            ? cause.message
            : "The value could not be read.",
      });
    }
  };
  return (
    <button
      type="button"
      className="dsui-record-reveal"
      aria-expanded={Boolean(state)}
      aria-label={`${state ? "Hide" : "Show"} the value of ${name}`}
      onClick={() => (state ? onChange(undefined) : void read())}
    >
      {state && "value" in state ? state.value : state ? "Hide" : "Show value"}
    </button>
  );
}

export function RevealedValue({
  state,
  name,
}: {
  state: Revealed;
  name: string;
}) {
  return (
    <div className="dsui-record-revealed">
      {"loading" in state ? (
        <p aria-busy="true">Reading the value…</p>
      ) : "error" in state ? (
        <p role="alert">{state.error}</p>
      ) : (
        <>
          <pre>{pretty(state.value)}</pre>
          <Button
            variant="ghost"
            size="small"
            onClick={() => {
              navigator.clipboard.writeText(state.value).then(
                () => notify.success(`Copied ${name}`),
                () => notify.error(`Could not copy ${name}`),
              );
            }}
          >
            Copy
          </Button>
        </>
      )}
    </div>
  );
}
