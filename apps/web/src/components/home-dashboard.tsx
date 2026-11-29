import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  Menu,
  notify,
  Tooltip,
} from "@northgraindata/dsui-ui";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { deleteService, type Service } from "../api";
import homeArt from "../assets/navigation/home.webp";
import type { RecentAdapterPage } from "../features/adapter-workspace/recent-adapter-page";
import {
  PluginSlot,
  usePluginSlotBatch,
} from "../features/plugins/plugin-slots";
import { healthLabel, pageLabel } from "../service-pages";
import {
  ConnectTools,
  FEW_CONNECTIONS,
  SkeletonCard,
  type ToolCatalog,
} from "./home-tools";
import { Icon } from "./icon";
import { ArtHeading } from "./page";
import { ServiceMark } from "./service-mark";
import "./home-dashboard.css";

const healthPriority = { unavailable: 0, warning: 1, healthy: 2, unknown: 2 };

function ResumeAdapterPage({
  service,
  page,
}: {
  service: Service;
  page: RecentAdapterPage;
}) {
  const label = pageLabel(page.path);
  return (
    <Link from="/" href={page.href} className="home-resume">
      <ServiceMark
        adapter={service.adapter}
        logo={service.logo}
        size={30}
        variant="bare"
        fallback="icon"
      />
      <span className="home-resume-copy">
        <small>Continue where you left off</small>
        <strong title={`${service.name} → ${label}`}>
          {service.name} <span aria-hidden="true">→</span> {label}
        </strong>
      </span>
      <Icon name="chevron" size={14} />
    </Link>
  );
}

function ServiceCard({
  service,
  slot,
  checking,
  onSettings,
  onRemove,
}: {
  service: Service;
  slot: ReactNode;
  /** The status is being measured again, so the old one is not shown. */
  checking: boolean;
  onSettings: () => void;
  onRemove: () => void;
}) {
  return (
    <article
      className="home-card"
      aria-label={service.name}
      data-health={checking ? "unknown" : service.health}
      data-dsui-overlay-target={`dashboard.service.${service.id}`}
    >
      <Link
        to="/services/$serviceId"
        params={{ serviceId: service.id }}
        className="home-open"
      >
        <ServiceMark
          adapter={service.adapter}
          logo={service.logo}
          size={46}
          fallback="icon"
        />
        <span className="home-identity">
          <strong>{service.name}</strong>
          {checking ? (
            <span className="home-state">
              <i className="home-bone" data-shape="state" aria-hidden="true" />
              <span className="sr-only">Checking</span>
            </span>
          ) : (
            <span className="home-state">
              <i aria-hidden="true" />
              {healthLabel[service.health]}
            </span>
          )}
        </span>
      </Link>
      <span className="home-menu">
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
            { label: "Settings", onSelect: onSettings },
            { label: "Remove connection", tone: "danger", onSelect: onRemove },
          ]}
        />
      </span>
      <div className="home-slot">{slot}</div>
    </article>
  );
}

function ServiceSettings({
  service,
  onClose,
}: {
  service?: Service;
  onClose: () => void;
}) {
  return (
    <Dialog.Root
      open={Boolean(service)}
      onOpenChange={(open) => !open && onClose()}
    >
      <DialogContent
        title={`${service?.name ?? "Service"} settings`}
        description="Manage this connection and its workspace preferences."
        className="service-settings-dialog"
      >
        <div className="service-settings-layout">
          <nav
            aria-label="Service settings"
            className="service-settings-sidebar"
          >
            <button type="button" className="is-active">
              Connection
            </button>
            <button type="button" disabled>
              Appearance
            </button>
            <button type="button" disabled>
              Danger zone
            </button>
          </nav>
          <section
            className="service-settings-content"
            aria-label="Connection settings"
          >
            <h3>Connection</h3>
            <p>Review the adapter currently connected to your workspace.</p>
            <dl>
              <div>
                <dt>Adapter</dt>
                <dd>{service?.adapter}</dd>
              </div>
              <div>
                <dt>Endpoint</dt>
                <dd>{service?.endpoint || "Managed by adapter"}</dd>
              </div>
            </dl>
            <Button variant="secondary" disabled>
              Change connection
            </Button>
            <small className="service-settings-note">
              Connection editing will be available here once the service update
              API is enabled.
            </small>
          </section>
        </div>
      </DialogContent>
    </Dialog.Root>
  );
}

export function HomeDashboard({
  services,
  loading,
  loaded,
  error,
  recentPage,
  tools,
  onServiceRemoved,
  onRefresh,
}: {
  services: Service[];
  loading: boolean;
  /** An answer has arrived at least once. */
  loaded: boolean;
  error?: string;
  recentPage?: RecentAdapterPage;
  tools: ToolCatalog;
  onServiceRemoved?: (id: string) => void;
  onRefresh?: () => void;
}) {
  const [removeService, setRemoveService] = useState<Service>();
  const [settingsService, setSettingsService] = useState<Service>();
  const pluginSlots = usePluginSlotBatch(
    "dashboard.service-card.trailing",
    services.map((service) => service.id).join("\0"),
  );
  const resumeService = services.find(
    (service) => service.id === recentPage?.serviceId,
  );
  const sortedServices = [...services].sort(
    (a, b) => healthPriority[a.health] - healthPriority[b.health],
  );
  const firstLoad = loading && !loaded;
  const isEmpty = loaded && !services.length;
  const remove = async (service: Service) => {
    try {
      await deleteService(service.id);
    } catch (cause) {
      notify.error(`Could not remove ${service.name}`, {
        description: cause instanceof Error ? cause.message : undefined,
      });
      // The confirmation stays open.
      throw cause;
    }
    onServiceRemoved?.(service.id);
  };
  return (
    <div className="home-dashboard">
      <div className="home-page">
        <ArtHeading
          art={homeArt}
          title="Home"
          aside={
            // With nothing connected there is nothing to check again.
            isEmpty ? undefined : (
              <Tooltip label="Check connections again">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="home-refresh"
                  aria-label="Check connections again"
                  aria-busy={loading}
                  disabled={loading}
                  onClick={onRefresh}
                >
                  <Icon name="refresh" />
                </Button>
              </Tooltip>
            )
          }
        />
        {recentPage && resumeService ? (
          <ResumeAdapterPage service={resumeService} page={recentPage} />
        ) : null}
        {error ? (
          <pre role="alert" className="home-error">
            {error}
          </pre>
        ) : null}
        {firstLoad ? (
          <section aria-label="Adapters">
            <p className="sr-only" role="status">
              Checking your services…
            </p>
            <div className="home-grid">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          </section>
        ) : null}
        {services.length ? (
          <section aria-labelledby="home-adapters" aria-busy={loading}>
            <h2 id="home-adapters" className="home-title">
              Adapters <small>{services.length}</small>
            </h2>
            <div
              className="home-grid"
              data-dsui-overlay-target="dashboard.services"
            >
              {sortedServices.map((service) => (
                <ServiceCard
                  key={service.id}
                  service={service}
                  checking={loading}
                  onSettings={() => setSettingsService(service)}
                  onRemove={() => setRemoveService(service)}
                  slot={
                    <PluginSlot
                      serviceId={service.id}
                      results={pluginSlots.results}
                      error={pluginSlots.error}
                    />
                  }
                />
              ))}
            </div>
          </section>
        ) : null}
        {isEmpty || (services.length && services.length < FEW_CONNECTIONS) ? (
          <ConnectTools
            tools={tools}
            problem={error}
            connected={services.map((service) => service.adapter)}
          />
        ) : null}
      </div>
      <ConfirmDialog
        open={Boolean(removeService)}
        onOpenChange={(open) => !open && setRemoveService(undefined)}
        title="Remove connection"
        description={`Are you sure you want to remove ${removeService?.name}?`}
        confirmLabel="Remove"
        tone="danger"
        onConfirm={() => (removeService ? remove(removeService) : undefined)}
      />
      <ServiceSettings
        service={settingsService}
        onClose={() => setSettingsService(undefined)}
      />
    </div>
  );
}
