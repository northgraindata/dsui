import type {
  ComponentClient,
  ComponentProps,
  HeaderFact,
  PageNode,
} from "@northgraindata/dsui-adapter-sdk";
import { HeaderFacts } from "@northgraindata/dsui-adapter-sdk/components/ui/header-facts";
import { WorkbenchIcon } from "@northgraindata/dsui-adapter-sdk/components/ui/icons";
import { Button, Field, Input, Modal, notify } from "@northgraindata/dsui-ui";
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { messageOf, perform } from "./perform.js";

/** What the `app` resource answers. */
export interface LoadedApp {
  id: string;
  type: "dashboard" | "task";
  name: string;
  path: string;
  content: string;
  updatedAt: string;
  updatedBy: string;
  visibility: "private" | "public" | "password-protected";
  visibilityLabel: string;
  shaperUrl: string;
  sharedUrl: string;
  task: {
    state: "failed" | "succeeded" | "scheduled" | "never";
    label: string;
    tone: string;
    lastRunAt: string;
    lastRunDurationMs: number | null;
    nextRunAt: string;
  };
}

/** The props a page gave this component. */
export function pageProps<T>(node: PageNode): Partial<T> {
  return (node.kind === "custom" ? (node.props.props ?? {}) : {}) as Partial<T>;
}

export type ViewProps = Pick<ComponentProps, "client" | "node" | "renderNode">;

export function useApp(client: ComponentClient, id: string) {
  const [app, setApp] = useState<LoadedApp>();
  const [error, setError] = useState<string>();
  const wanted = useRef(id);
  wanted.current = id;
  const reload = useCallback(async () => {
    try {
      const next = (await client.executeResource({
        resourceId: "app",
        input: { id },
      })) as LoadedApp;
      if (wanted.current !== id) return;
      setApp(next);
      setError(undefined);
    } catch (cause) {
      if (wanted.current === id) setError(messageOf(cause));
    }
  }, [client, id]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { app: app?.id === id ? app : undefined, error, reload };
}

export function Header({
  client,
  art,
  title,
  crumbs,
  facts,
  actions,
}: {
  client: ComponentClient;
  art: string;
  title: string;
  crumbs: readonly { label: string; link: string }[];
  facts?: readonly HeaderFact[];
  actions?: ReactNode;
}) {
  return (
    <header className="dsui-page-header" data-art="">
      <nav className="dsui-page-header-crumbs" aria-label="Breadcrumbs">
        {crumbs.map((crumb) => (
          <button
            type="button"
            key={crumb.link}
            onClick={() => client.navigate(crumb.link)}
          >
            {crumb.label} /
          </button>
        ))}
      </nav>
      <div className="dsui-page-header-main">
        <img
          className="dsui-page-header-art"
          src={art}
          width={52}
          height={52}
          alt=""
        />
        <div className="dsui-page-header-copy">
          <h1 className="m-0 text-[17px] font-semibold text-primary">
            {title}
          </h1>
          <HeaderFacts value={facts} />
        </div>
      </div>
      {actions ? (
        <div className="dsui-page-header-actions">{actions}</div>
      ) : null}
    </header>
  );
}

export function Icon({ name, size = 15 }: { name: string; size?: number }) {
  return <WorkbenchIcon name={name} size={size} />;
}

export function Panel({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="shx-panel" aria-label={title}>
      <header>
        <h2>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

/** The height of a short editor: its lines, within bounds. */
export const codeHeight = (sql: string, least: number) =>
  ({
    "--shx-code": `${Math.min(Math.max(least, sql.split("\n").length + 1) * 20 + 16, 560)}px`,
  }) as CSSProperties;

export interface FormField {
  name: string;
  label: string;
  initial?: string;
  suggestions?: readonly string[];
}

/** A short form in a modal. It stays open, with its input, when saving fails. */
export function FormDialog({
  title,
  confirm,
  fields,
  onSubmit,
  onClose,
}: {
  title: string;
  confirm: string;
  fields: readonly FormField[];
  onSubmit: (values: Record<string, string>) => Promise<void>;
  onClose: () => void;
}) {
  const initial = Object.fromEntries(
    fields.map((field) => [field.name, field.initial ?? ""]),
  );
  const [values, setValues] = useState(initial);
  const [pending, setPending] = useState(false);
  const id = useId();
  const ready = Object.values(values).every((value) => value.trim());
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={title}
    >
      <form
        className="shx-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready || pending) return;
          setPending(true);
          onSubmit(values).then(onClose, (cause) => {
            setPending(false);
            notify.error(`${confirm} failed`, {
              description: messageOf(cause),
            });
          });
        }}
      >
        {fields.map((field) => (
          <Field key={field.name} label={field.label}>
            <Input
              name={field.name}
              value={values[field.name] ?? ""}
              list={field.suggestions ? `${id}-${field.name}` : undefined}
              onChange={(event) =>
                setValues({ ...values, [field.name]: event.target.value })
              }
            />
            {field.suggestions ? (
              <datalist id={`${id}-${field.name}`}>
                {field.suggestions.map((value) => (
                  <option key={value} value={value} />
                ))}
              </datalist>
            ) : null}
          </Field>
        ))}
        <footer>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready || pending}>
            {confirm}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

/** The folders offered while typing a path; any other path is created. */
export function useFolders(client: ComponentClient, wanted: boolean) {
  const [folders, setFolders] = useState<string[]>(["/"]);
  useEffect(() => {
    if (!wanted) return;
    client.executeResource({ resourceId: "folders" }).then(
      (value) => {
        if (Array.isArray(value)) setFolders(["/", ...value.map(String)]);
      },
      () => undefined,
    );
  }, [client, wanted]);
  return folders;
}

export async function rename(
  client: ComponentClient,
  app: LoadedApp,
  name: string,
) {
  await perform(client, "update-app", { id: app.id, type: app.type, name });
}

export async function remove(client: ComponentClient, app: LoadedApp) {
  try {
    await perform(client, "delete-app", { id: app.id, type: app.type });
  } catch (cause) {
    notify.error("Delete failed", { description: messageOf(cause) });
    // The confirmation stays open.
    throw cause;
  }
  client.navigate(app.type === "task" ? "/tasks" : "/dashboards");
}

export const copy = (text: string) => {
  const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
  done.then(
    () => notify.success("Link copied", { description: text }),
    () =>
      notify.error("Could not copy the link", {
        description: `The browser did not allow it. The link is ${text}`,
      }),
  );
};
