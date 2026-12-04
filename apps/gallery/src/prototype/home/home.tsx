/*
 * The application's home as it is today, drawn like the redesigned pages: the
 * last page opened, then every connection.
 */
import { Button, ConfirmDialog, Menu, notify } from "@northgraindata/dsui-ui";
import { useCallback, useEffect, useState } from "react";
import { getServices, type Service } from "../../../../web/src/api";
import { ServiceMark } from "../../../../web/src/components/service-mark";
import { readRecentAdapterPage } from "../../../../web/src/features/adapter-workspace/recent-adapter-page";
import {
  PluginSlot,
  usePluginSlotBatch,
} from "../../../../web/src/features/plugins/plugin-slots";
import { pageLabel } from "../../../../web/src/service-pages";
import { Art } from "../shared/art";
import { Glyph } from "../shared/glyphs";
import { Dot } from "../shared/records";
import { go, Header, IconButton } from "../shared/ui";
import "./styles.css";

const priority = { unavailable: 0, warning: 1, healthy: 2, unknown: 2 };

const health: Record<Service["health"], [tone: string, label: string]> = {
  unavailable: ["failed", "Unavailable"],
  warning: ["up_for_retry", "Needs attention"],
  healthy: ["success", "Connected"],
  unknown: ["none", "Status unknown"],
};

const servicePath = (id: string) => `/services/${id}`;

function Resume({ services }: { services: Service[] }) {
  const [recent] = useState(readRecentAdapterPage);
  const service = services.find((item) => item.id === recent?.serviceId);
  if (!(recent && service)) return null;
  return (
    <button type="button" className="hm-resume" onClick={() => go(recent.href)}>
      <ServiceMark
        adapter={service.adapter}
        logo={service.logo}
        size={30}
        variant="bare"
        fallback="icon"
      />
      <span>
        <small>Continue where you left off</small>
        <strong>
          {service.name} <span aria-hidden="true">→</span>{" "}
          {pageLabel(recent.path)}
        </strong>
      </span>
      <Glyph name="right" size={14} />
    </button>
  );
}

function Card({
  service,
  slot,
  onRemove,
}: {
  service: Service;
  slot: React.ReactNode;
  onRemove: () => void;
}) {
  const [tone, label] = health[service.health];
  return (
    <article
      className="hm-card"
      aria-label={service.name}
      data-health={service.health}
    >
      <button
        type="button"
        className="hm-open"
        onClick={() => go(servicePath(service.id))}
      >
        <ServiceMark
          adapter={service.adapter}
          logo={service.logo}
          size={46}
          fallback="icon"
        />
        <span>
          <strong>{service.name}</strong>
          <span className="hm-state">
            <Dot tone={tone} label={label} />
            {label}
          </span>
        </span>
      </button>
      <span className="hm-menu">
        <Menu
          trigger={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Manage ${service.name}`}
            >
              <span aria-hidden="true">⋯</span>
            </Button>
          }
          items={[
            {
              label: "Settings",
              onSelect: () =>
                notify.success("Settings stay as they are (prototype)"),
            },
            { label: "Remove connection", tone: "danger", onSelect: onRemove },
          ]}
        />
      </span>
      <div className="hm-slot">{slot}</div>
    </article>
  );
}

export function Home() {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState<Service>();
  const slots = usePluginSlotBatch(
    "dashboard.service-card.trailing",
    services.map((service) => service.id).join("\0"),
  );
  const refresh = useCallback(() => {
    setLoading(true);
    setError("");
    getServices()
      .then(setServices)
      .catch((cause: Error) => setError(cause.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(refresh, [refresh]);
  const empty = !(loading || error || services.length);
  const sorted = [...services].sort(
    (a, b) => priority[a.health] - priority[b.health],
  );
  return (
    <>
      <Header
        art={<Art name="home" size={52} />}
        title="Home"
        actions={
          <IconButton
            icon="retry"
            label="Refresh connected adapters"
            onClick={refresh}
          />
        }
      />
      <Resume services={services} />
      {error ? (
        <pre className="rx-error" role="alert">
          {error}
        </pre>
      ) : null}
      {loading && !services.length ? (
        <p className="hm-message" role="status">
          Checking your services…
        </p>
      ) : null}
      {empty ? (
        <section className="hm-empty">
          <Glyph name="plug" size={26} />
          <h2>No adapters connected yet</h2>
          <p>
            Connect an adapter to explore data and manage your services from
            DSUI.
          </p>
          <Button type="button" onClick={() => go("/services/new")}>
            <Glyph name="plus" />
            Connect adapter
          </Button>
        </section>
      ) : null}
      {services.length ? (
        <section aria-labelledby="hm-adapters" aria-busy={loading}>
          <h2 id="hm-adapters" className="hm-title">
            Adapters <small>{services.length}</small>
          </h2>
          <div className="hm-grid">
            {sorted.map((service) => (
              <Card
                key={service.id}
                service={service}
                onRemove={() => setRemoving(service)}
                slot={
                  <PluginSlot
                    serviceId={service.id}
                    results={slots.results}
                    error={slots.error}
                  />
                }
              />
            ))}
          </div>
        </section>
      ) : null}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => (open ? undefined : setRemoving(undefined))}
        title="Remove connection"
        description={`Are you sure you want to remove ${removing?.name}?`}
        confirmLabel="Remove"
        tone="danger"
        onConfirm={() => {
          notify.success(`${removing?.name} removed (prototype)`);
          setRemoving(undefined);
        }}
      />
    </>
  );
}
