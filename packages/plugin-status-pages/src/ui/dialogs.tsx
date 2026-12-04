/* Forms for pages and notices, in the shared dialog. */
import type { ComponentProps } from "@northgraindata/dsui-adapter-sdk";
import {
  type NoticeView,
  type StatusPageDetail,
  servicesSchema,
} from "../contract";
import { ui } from "../host-ui";
import { React } from "../react";
import { useAction, useResource } from "./hooks";
import { statusNames } from "./shared";

type Client = ComponentProps["client"];
type Stage = NoticeView["status"];
type Service = { id: string; name: string; adapter: string; iconUrl?: string };

export const stageNames: Record<Stage, string> = {
  investigating: "Investigating",
  identified: "Identified",
  monitoring: "Monitoring",
  resolved: "Resolved",
};
const IMPACTS = [
  "degraded",
  "partial-outage",
  "major-outage",
  "maintenance",
] as const;

/* A few logos say what kind of thing it is; the number says how much. */
const SHOWN = 3;
function Logos({
  ids,
  services,
}: {
  ids: readonly string[];
  services: Service[];
}) {
  const found = ids
    .map((id) => services.find((item) => item.id === id))
    .filter((item): item is Service => Boolean(item));
  return (
    <span
      className="stp-logos"
      title={found.map((item) => item.name).join(", ")}
    >
      {found
        .slice(0, SHOWN)
        .map((item) =>
          item.iconUrl ? (
            <img
              key={item.id}
              src={item.iconUrl}
              alt=""
              width={18}
              height={18}
            />
          ) : null,
        )}
      {found.length > SHOWN ? <em>+{found.length - SHOWN}</em> : null}
    </span>
  );
}

export function NoticeDialog({
  client,
  page,
  notice,
  onClose,
  onDone,
}: {
  client: Client;
  page: StatusPageDetail;
  notice?: NoticeView;
  onClose: () => void;
  onDone: () => void;
}) {
  const [title, setTitle] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [impact, setImpact] = React.useState<string>("degraded");
  const [stage, setStage] = React.useState<Stage>(
    notice ? notice.status : "investigating",
  );
  const [affected, setAffected] = React.useState<string[]>([]);
  const services = useResource(client, "services", {}, servicesSchema);
  const action = useAction(client, onDone);
  const { Button, Input, Modal, Segments, Select } = ui;
  // A new notice cannot start resolved.
  const stages: Stage[] = notice
    ? ["investigating", "identified", "monitoring", "resolved"]
    : ["investigating", "identified", "monitoring"];
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={notice ? "Post update" : "New notice"}
      description={notice?.title ?? page.page.name}
    >
      <form
        className="stp-form"
        onSubmit={(event) => {
          event.preventDefault();
          void action.run(
            notice ? "update-notice" : "post-notice",
            notice
              ? { noticeId: notice.id, status: stage, message }
              : {
                  pageId: page.page.id,
                  title,
                  impact,
                  status: stage,
                  message,
                  componentIds: affected,
                },
          );
        }}
      >
        <div className="stp-scroll">
          {!notice && (
            <>
              <div className="stp-field">
                <span>Title</span>
                <Input
                  aria-label="Title"
                  maxLength={160}
                  value={title}
                  placeholder="Dashboards load slowly"
                  onChange={(event) => setTitle(event.target.value)}
                />
              </div>
              <div className="stp-field">
                <span>Impact</span>
                <Select
                  ariaLabel="Impact"
                  value={impact}
                  onValueChange={setImpact}
                  options={IMPACTS.map((value) => ({
                    value,
                    label: statusNames[value],
                  }))}
                />
              </div>
            </>
          )}
          <div>
            <Segments<Stage>
              label="Stage"
              value={stage}
              onChange={setStage}
              options={stages.map((value) => ({
                value,
                label: stageNames[value],
              }))}
            />
          </div>
          <label className="stp-field">
            <span>Message</span>
            <textarea
              rows={4}
              maxLength={2000}
              value={message}
              placeholder={
                notice
                  ? "What changed since the last update?"
                  : "What is happening, and what should people expect?"
              }
              onChange={(event) => setMessage(event.target.value)}
            />
          </label>
          {!notice && (
            <fieldset className="stp-set">
              <legend>Affected components</legend>
              <div className="stp-affected">
                {page.components.map((component) => (
                  <label key={component.id}>
                    <input
                      type="checkbox"
                      aria-label={component.name}
                      checked={affected.includes(component.id)}
                      onChange={() =>
                        setAffected(
                          affected.includes(component.id)
                            ? affected.filter((id) => id !== component.id)
                            : [...affected, component.id],
                        )
                      }
                    />
                    <strong>{component.name}</strong>
                    <Logos
                      ids={component.serviceIds}
                      services={services.data?.items ?? []}
                    />
                  </label>
                ))}
              </div>
              <small className="stp-quiet">
                None selected means the whole page.
              </small>
            </fieldset>
          )}
        </div>
        {action.error && (
          <p className="stp-error" role="alert">
            {action.error}
          </p>
        )}
        <footer>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={
              action.pending || !message.trim() || (!notice && !title.trim())
            }
          >
            {notice ? "Post update" : "Publish notice"}
          </Button>
        </footer>
      </form>
    </Modal>
  );
}

type Draft = {
  key: string;
  id?: string;
  name: string;
  description: string;
  serviceIds: string[];
};

let draftKey = 0;
const blank = (): Draft => ({
  key: `draft-${++draftKey}`,
  name: "",
  description: "",
  serviceIds: [],
});

/** The address of a new page, from its name; an existing page keeps its own. */
const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

export function PageDialog({
  client,
  page,
  onClose,
  onSaved,
  onDeleted,
}: {
  client: Client;
  page?: StatusPageDetail;
  onClose: () => void;
  onSaved: (slug: string) => void;
  onDeleted?: () => void;
}) {
  const services = useResource(client, "services", {}, servicesSchema);
  const [name, setName] = React.useState(page?.page.name ?? "");
  const [about, setAbout] = React.useState(page?.page.description ?? "");
  const [list, setList] = React.useState<Draft[]>(
    () =>
      page?.components.map((component) => ({
        key: component.id,
        id: component.id,
        name: component.name,
        description: component.description ?? "",
        serviceIds: [...component.serviceIds],
      })) ?? [blank()],
  );
  const [asking, setAsking] = React.useState(false);
  const save = useAction(client);
  const remove = useAction(client, onDeleted);
  const { Button, ConfirmDialog, Input, Modal, Select } = ui;
  const all = services.data?.items ?? [];
  const slug = page?.page.slug ?? slugify(name);
  const ready =
    Boolean(name.trim()) &&
    slug.length >= 2 &&
    list.every((item) => item.name.trim() && item.serviceIds.length);
  const set = (key: string, change: Partial<Draft>) =>
    setList((current) =>
      current.map((item) => (item.key === key ? { ...item, ...change } : item)),
    );
  const move = (index: number, by: number) =>
    setList((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      if (item) next.splice(index + by, 0, item);
      return next;
    });
  return (
    <Modal
      open
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={page ? "Edit status page" : "New status page"}
      description="Group the services a team relies on into components"
    >
      <form
        className="stp-form"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            name: name.trim(),
            slug,
            ...(about.trim() ? { description: about.trim() } : {}),
            components: list.map((component) => ({
              ...(component.id ? { id: component.id } : {}),
              name: component.name.trim(),
              ...(component.description.trim()
                ? { description: component.description.trim() }
                : {}),
              serviceIds: component.serviceIds,
            })),
          };
          void save
            .run(
              page ? "update-status-page" : "create-status-page",
              page ? { id: page.page.id, ...input } : input,
            )
            .then((ok) => {
              if (ok) onSaved(slug);
            });
        }}
      >
        <div className="stp-scroll">
          <div className="stp-field">
            <span>Name</span>
            <Input
              aria-label="Name"
              maxLength={80}
              value={name}
              placeholder="Analytics platform"
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="stp-field">
            <span>Description</span>
            <Input
              aria-label="Description"
              maxLength={500}
              value={about}
              placeholder="Who this page is for and what it covers"
              onChange={(event) => setAbout(event.target.value)}
            />
          </div>
          <fieldset className="stp-set">
            <legend>Components</legend>
            {list.map((component, index) => (
              <section
                key={component.key}
                className="stp-component"
                aria-label={component.name || "Component"}
              >
                <header>
                  <Input
                    aria-label="Component name"
                    maxLength={80}
                    value={component.name}
                    placeholder="Revenue dashboards"
                    onChange={(event) =>
                      set(component.key, { name: event.target.value })
                    }
                  />
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Move up"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Move down"
                    disabled={index === list.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    aria-label="Delete component"
                    disabled={list.length === 1}
                    onClick={() =>
                      setList(list.filter((item) => item.key !== component.key))
                    }
                  >
                    ×
                  </Button>
                </header>
                <Input
                  aria-label="Component description"
                  maxLength={200}
                  value={component.description}
                  placeholder="What people use it for (optional)"
                  onChange={(event) =>
                    set(component.key, { description: event.target.value })
                  }
                />
                <div className="stp-services">
                  {component.serviceIds.map((id) => {
                    const service = all.find((item) => item.id === id);
                    return (
                      <span key={id} className="stp-chip">
                        {service?.iconUrl ? (
                          <img
                            src={service.iconUrl}
                            alt=""
                            width={16}
                            height={16}
                          />
                        ) : null}
                        {service?.name ?? id}
                        <button
                          type="button"
                          aria-label={`Remove ${service?.name ?? id}`}
                          onClick={() =>
                            set(component.key, {
                              serviceIds: component.serviceIds.filter(
                                (item) => item !== id,
                              ),
                            })
                          }
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                  {all.some(
                    (item) => !component.serviceIds.includes(item.id),
                  ) && (
                    <Select
                      ariaLabel="Add a service"
                      placeholder="Add a service"
                      value=""
                      size="small"
                      onValueChange={(id) =>
                        set(component.key, {
                          serviceIds: [...component.serviceIds, id],
                        })
                      }
                      options={all
                        .filter(
                          (item) => !component.serviceIds.includes(item.id),
                        )
                        .map((item) => ({
                          value: item.id,
                          label: item.name,
                          description: item.adapter,
                          ...(item.iconUrl
                            ? {
                                icon: (
                                  <img
                                    src={item.iconUrl}
                                    alt=""
                                    width={16}
                                    height={16}
                                  />
                                ),
                              }
                            : {}),
                        }))}
                    />
                  )}
                </div>
              </section>
            ))}
            <Button
              type="button"
              className="stp-add"
              variant="secondary"
              size="small"
              onClick={() => setList([...list, blank()])}
            >
              Add component
            </Button>
          </fieldset>
        </div>
        {(save.error || remove.error) && (
          <p className="stp-error" role="alert">
            {save.error ?? remove.error}
          </p>
        )}
        <footer>
          {page && (
            <Button
              type="button"
              variant="danger"
              className="stp-remove"
              disabled={remove.pending}
              onClick={() => setAsking(true)}
            >
              Delete
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready || save.pending}>
            {page ? "Save changes" : "Create page"}
          </Button>
        </footer>
      </form>
      {page && (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={`Delete ${page.page.name}?`}
          description="The page and its notices are deleted. This cannot be undone."
          confirmLabel="Delete"
          tone="danger"
          onConfirm={() =>
            remove.run("delete-status-page", { id: page.page.id })
          }
        />
      )}
    </Modal>
  );
}
