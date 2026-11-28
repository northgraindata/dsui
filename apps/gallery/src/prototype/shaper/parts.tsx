import { Button, Modal, notify, Tooltip } from "@northgraindata/dsui-ui";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Art, type ArtName } from "../shared/art";
import { Glyph, type GlyphName } from "../shared/glyphs";
import { stampSeconds } from "../shared/time";
import { Header as PageHeader } from "../shared/ui";
import { hasUser, NEEDS_USER } from "./access";
import type { Task, Visibility } from "./data";

export function Header({
  art,
  ...props
}: Omit<ComponentProps<typeof PageHeader>, "art"> & { art: ArtName }) {
  return <PageHeader {...props} art={<Art name={art} size={52} />} />;
}

export const dashboardPath = (id: string) => `/dashboards/${id}`;
export const taskPath = (id: string) => `/tasks/${id}`;
export const folderPath = (path: string) =>
  path === "/"
    ? "/dashboards"
    : `/dashboards?folder=${encodeURIComponent(path)}`;

/** Says it copied only once the clipboard has taken the text. */
export const copy = (text: string, what: string) => {
  const done = navigator.clipboard?.writeText(text) ?? Promise.reject();
  done.then(
    () => notify.success(`${what} copied`, { description: text }),
    () =>
      notify.error(`Could not copy the ${what.toLowerCase()}`, {
        description: "The browser did not allow access to the clipboard.",
      }),
  );
};

export const duration = (ms: number) => {
  if (ms < 1000) return `${ms} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
};

export const taskState = (task: Task): [label: string, tone: string] => {
  if (task.lastRun)
    return task.lastRun.ok ? ["Succeeded", "success"] : ["Failed", "failed"];
  return task.nextRun ? ["Not run yet", "scheduled"] : ["Never run", "none"];
};

export function Pill({ tone, label }: { tone: string; label: string }) {
  return (
    <span className="ax-pill" data-state={tone}>
      <i className="ax-dot" data-state={tone} aria-hidden="true" />
      {label}
    </span>
  );
}

export function Dot({ task }: { task: Task }) {
  const [label, tone] = taskState(task);
  return (
    <i
      className="ax-dot"
      data-state={tone}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}

export const lastRunText = (task: Task) =>
  task.lastRun ? stampSeconds(task.lastRun.at) : "never";

export const visibilityNames: Record<Visibility, [string, string]> = {
  private: ["Private", "Only signed-in users"],
  public: ["Public", "Anyone with the link"],
  "password-protected": ["Password", "Anyone with the link and the password"],
};

export function Shared({ visibility }: { visibility: Visibility }) {
  return (
    <span className="sx-shared" data-visibility={visibility}>
      {visibility === "private" ? null : (
        <Glyph name={visibility === "public" ? "http" : "link"} size={12} />
      )}
      {visibilityNames[visibility][0]}
    </span>
  );
}

/**
 * An action only a signed-in user may take. Without one the button stays, and
 * says what the connection is missing.
 */
export function UserButton({
  icon,
  label,
  onClick,
  variant = "secondary",
}: {
  icon: GlyphName;
  label: string;
  onClick: () => void;
  variant?: "default" | "secondary";
}) {
  const button = (
    <Button
      variant={variant}
      aria-disabled={!hasUser}
      onClick={() => (hasUser ? onClick() : undefined)}
    >
      <Glyph name={icon} />
      {label}
    </Button>
  );
  return hasUser ? button : <Tooltip label={NEEDS_USER}>{button}</Tooltip>;
}

/** A small form in a dialog, which reports in a toast. */
export function FormDialog({
  title,
  confirm,
  done,
  children,
  onClose,
  ready = true,
}: {
  title: string;
  confirm: string;
  done: string;
  children: ReactNode;
  onClose: () => void;
  ready?: boolean;
}) {
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={title}
    >
      <form
        className="ax-app ax-modal ax-form sx-modal"
        onSubmit={(event) => {
          event.preventDefault();
          if (!ready) return;
          notify.success(`${done} (prototype)`);
          onClose();
        }}
      >
        {children}
        <footer>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready}>
            {confirm}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

export function Field({
  label,
  initial = "",
  type = "text",
  placeholder,
  onValue,
}: {
  label: string;
  initial?: string;
  type?: string;
  placeholder?: string;
  onValue?: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <label className="ax-field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => {
          setValue(event.target.value);
          onValue?.(event.target.value);
        }}
      />
    </label>
  );
}
