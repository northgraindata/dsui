/* Forms for pages and notices, in the shared modal. */
import { Button, Input, Modal, notify, Select } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { Glyph } from "../shared/glyphs";
import { Segments } from "../shared/list";
import { IconButton } from "../shared/ui";
import {
  type Notice,
  type Stage,
  type StatusPage,
  services,
  stageNames,
  statusNames,
} from "./data";

const stages: Stage[] = [
  "investigating",
  "identified",
  "monitoring",
  "resolved",
];

function Footer({
  ready,
  action,
  done,
  onClose,
}: {
  ready: boolean;
  action: string;
  done: string;
  onClose: () => void;
}) {
  return (
    <footer>
      <Button variant="ghost" onClick={onClose}>
        Cancel
      </Button>
      <Button
        disabled={!ready}
        onClick={() => {
          notify.success(done);
          onClose();
        }}
      >
        {action}
      </Button>
    </footer>
  );
}

const iconOf = (name: string) =>
  services.find((service) => service.name === name)?.icon;

/* A few logos say what kind of thing it is; the number says how much. */
const SHOWN = 3;
function Logos({ names }: { names: readonly string[] }) {
  return (
    <span className="stp-logos" title={names.join(", ")}>
      {names.slice(0, SHOWN).map((name) => (
        <img key={name} src={iconOf(name)} alt="" width={18} height={18} />
      ))}
      {names.length > SHOWN ? <em>+{names.length - SHOWN}</em> : null}
    </span>
  );
}

function Affected({
  page,
  chosen,
  onChange,
}: {
  page: StatusPage;
  chosen: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <fieldset className="stp-affected">
      <legend>Affected components</legend>
      <div>
        {page.components.map((component) => (
          <label key={component.id}>
            <input
              type="checkbox"
              checked={chosen.includes(component.id)}
              onChange={() =>
                onChange(
                  chosen.includes(component.id)
                    ? chosen.filter((id) => id !== component.id)
                    : [...chosen, component.id],
                )
              }
            />
            <strong>{component.name}</strong>
            <small>
              {component.services.length === 1
                ? component.services[0]
                : `${component.services.length} services`}
            </small>
            <Logos names={component.services} />
          </label>
        ))}
      </div>
      <p>None selected means the whole page.</p>
    </fieldset>
  );
}

interface Draft {
  key: string;
  name: string;
  description: string;
  services: string[];
}

let nextKey = 0;
const draft = (from?: Partial<Draft>): Draft => ({
  key: from?.key ?? `new-${nextKey++}`,
  name: from?.name ?? "",
  description: from?.description ?? "",
  services: from?.services ?? [],
});

/** The services of one component: chips, and a list to add from. */
function Services({
  chosen,
  onChange,
}: {
  chosen: string[];
  onChange: (next: string[]) => void;
}) {
  const rest = services.filter((service) => !chosen.includes(service.name));
  return (
    <div className="stp-services">
      {chosen.map((name) => (
        <span key={name} className="stp-chip">
          <img src={iconOf(name)} alt="" width={16} height={16} />
          {name}
          <button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => onChange(chosen.filter((item) => item !== name))}
          >
            <Glyph name="close" size={11} />
          </button>
        </span>
      ))}
      {rest.length ? (
        <Select
          ariaLabel="Add a service"
          placeholder="Add a service"
          value=""
          size="small"
          onValueChange={(name) => onChange([...chosen, name])}
          options={rest.map((service) => ({
            value: service.name,
            label: service.name,
            description: service.adapter,
            icon: <img src={service.icon} alt="" width={16} height={16} />,
          }))}
        />
      ) : null}
    </div>
  );
}

function Components({
  list,
  onChange,
}: {
  list: Draft[];
  onChange: (next: Draft[]) => void;
}) {
  const set = (key: string, change: Partial<Draft>) =>
    onChange(
      list.map((item) => (item.key === key ? { ...item, ...change } : item)),
    );
  const move = (index: number, by: number) => {
    const next = [...list];
    const [item] = next.splice(index, 1);
    if (item) next.splice(index + by, 0, item);
    onChange(next);
  };
  return (
    <fieldset className="stp-components">
      <legend>Components</legend>
      {list.map((component, index) => (
        <section key={component.key} aria-label={component.name || "Component"}>
          <header>
            <Input
              aria-label="Component name"
              value={component.name}
              placeholder="Revenue dashboards"
              onChange={(event) =>
                set(component.key, { name: event.target.value })
              }
            />
            <IconButton
              icon="up"
              label="Move up"
              onClick={() => (index ? move(index, -1) : undefined)}
            />
            <IconButton
              icon="down"
              label="Move down"
              onClick={() =>
                index < list.length - 1 ? move(index, 1) : undefined
              }
            />
            <IconButton
              icon="trash"
              label="Delete component"
              onClick={() =>
                list.length > 1
                  ? onChange(list.filter((item) => item.key !== component.key))
                  : undefined
              }
            />
          </header>
          <Input
            aria-label="Component description"
            value={component.description}
            placeholder="What people use it for (optional)"
            onChange={(event) =>
              set(component.key, { description: event.target.value })
            }
          />
          <Services
            chosen={component.services}
            onChange={(next) => set(component.key, { services: next })}
          />
        </section>
      ))}
      <Button
        variant="secondary"
        size="small"
        onClick={() => onChange([...list, draft()])}
      >
        <Glyph name="plus" />
        Add component
      </Button>
    </fieldset>
  );
}

export function NoticeDialog({
  page,
  notice,
  onClose,
}: {
  page: StatusPage;
  notice?: Notice;
  onClose: () => void;
}) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [impact, setImpact] = useState("degraded");
  const [stage, setStage] = useState<Stage>(
    notice ? notice.stage : "investigating",
  );
  const [affected, setAffected] = useState<string[]>([]);
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={notice ? "Post update" : "New notice"}
      description={notice?.title ?? page.name}
    >
      <div className="ax-app ax-modal stp-form">
        {notice ? null : (
          <>
            <div className="ax-field">
              <span>Title</span>
              <Input
                aria-label="Title"
                value={title}
                placeholder="Dashboards load slowly"
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className="ax-field">
              <span>Impact</span>
              <Select
                ariaLabel="Impact"
                value={impact}
                onValueChange={setImpact}
                options={(
                  [
                    "degraded",
                    "partial-outage",
                    "major-outage",
                    "maintenance",
                  ] as const
                ).map((value) => ({ value, label: statusNames[value] }))}
              />
            </div>
          </>
        )}
        <Segments
          label="Stage"
          value={stage}
          onChange={setStage}
          options={stages.map((value) => ({ value, label: stageNames[value] }))}
        />
        <div className="ax-field">
          <span>Message</span>
          <textarea
            aria-label="Message"
            rows={4}
            value={message}
            placeholder={
              notice
                ? "What changed since the last update?"
                : "What is happening, and what should people expect?"
            }
            onChange={(event) => setMessage(event.target.value)}
          />
        </div>
        {notice ? null : (
          <Affected page={page} chosen={affected} onChange={setAffected} />
        )}
        <Footer
          ready={Boolean(message && (notice || title))}
          action={notice ? "Post update" : "Publish notice"}
          done={notice ? "Update posted" : "Notice published"}
          onClose={onClose}
        />
      </div>
    </Modal>
  );
}

export function PageDialog({
  page,
  onClose,
}: {
  page?: StatusPage;
  onClose: () => void;
}) {
  const [name, setName] = useState(page?.name ?? "");
  const [about, setAbout] = useState(page?.description ?? "");
  const [list, setList] = useState<Draft[]>(
    () =>
      page?.components.map((component) =>
        draft({
          key: component.id,
          name: component.name,
          description: component.description,
          services: component.services,
        }),
      ) ?? [draft()],
  );
  const ready = list.every((item) => item.name.trim() && item.services.length);
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={page ? "Edit status page" : "New status page"}
      description="Group the services a team relies on into components"
    >
      <div className="ax-app ax-modal stp-form">
        <div className="ax-field">
          <span>Name</span>
          <Input
            aria-label="Name"
            value={name}
            placeholder="Analytics platform"
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="ax-field">
          <span>Description</span>
          <Input
            aria-label="Description"
            value={about}
            placeholder="Who this page is for and what it covers"
            onChange={(event) => setAbout(event.target.value)}
          />
        </div>
        <Components list={list} onChange={setList} />
        <Footer
          ready={Boolean(name.trim() && ready)}
          action={page ? "Save changes" : "Create page"}
          done={page ? "Saved" : "Status page created"}
          onClose={onClose}
        />
      </div>
    </Modal>
  );
}
