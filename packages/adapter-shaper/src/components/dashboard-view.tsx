/* One dashboard: what Shaper draws, and what can be done with it. */
import {
  Button,
  ConfirmDialog,
  Menu,
  notify,
  Tooltip,
} from "@northgraindata/dsui-ui";
import { useRef, useState } from "react";
import { art } from "../art.js";
import { EmbedFrame, type Variables } from "./embed-frame.js";
import {
  copy,
  FormDialog,
  Header,
  Icon,
  type LoadedApp,
  pageProps,
  remove,
  rename,
  useApp,
  useFolders,
  type ViewProps,
} from "./parts.js";
import { messageOf, perform } from "./perform.js";
import { Styles } from "./styles.js";

const EXPORTS = ["pdf", "png", "csv", "xlsx"] as const;

const folderCrumbs = (path: string) => {
  const parts = path.split("/").filter(Boolean);
  return [
    { label: "Dashboards", link: "/dashboards" },
    ...parts.map((label, index) => ({
      label,
      link: `/dashboards?folder=${encodeURIComponent(`/${parts.slice(0, index + 1).join("/")}/`)}`,
    })),
  ];
};

/** Opens a one-time download link without leaving the page. */
function follow(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.click();
}

function Actions({
  client,
  app,
  variables,
  onReload,
  onChanged,
}: {
  client: ViewProps["client"];
  app: LoadedApp;
  variables: () => Variables;
  onReload: () => void;
  onChanged: () => void;
}) {
  const [dialog, setDialog] = useState<"rename" | "move" | "delete">();
  const folders = useFolders(client, dialog === "move");
  const exportAs = async (format: string) => {
    try {
      const { url } = await perform<{ url: string }>(
        client,
        "export-dashboard",
        { id: app.id, format, variables: variables() },
      );
      follow(url);
    } catch (cause) {
      notify.error("Export failed", { description: messageOf(cause) });
    }
  };
  return (
    <>
      <Tooltip label="Reload data">
        <Button
          variant="secondary"
          size="icon"
          aria-label="Reload data"
          onClick={onReload}
        >
          <Icon name="reload" />
        </Button>
      </Tooltip>
      <Menu
        align="end"
        trigger={
          <Button variant="secondary">
            <Icon name="download" />
            Export
          </Button>
        }
        items={EXPORTS.map((format) => ({
          label: format.toUpperCase(),
          onSelect: () => void exportAs(format),
        }))}
      />
      {app.sharedUrl ? (
        <Button variant="secondary" onClick={() => copy(app.sharedUrl)}>
          <Icon name="copy" />
          Copy link
        </Button>
      ) : null}
      <Button
        onClick={() =>
          client.navigate(`/dashboards/${encodeURIComponent(app.id)}/edit`)
        }
      >
        <Icon name="edit" />
        Edit
      </Button>
      <Menu
        align="end"
        trigger={
          <Button variant="ghost" size="icon" aria-label="More actions">
            <Icon name="more" />
          </Button>
        }
        items={[
          { label: "Rename", onSelect: () => setDialog("rename") },
          { label: "Move to folder", onSelect: () => setDialog("move") },
          // Shaper lets only a signed-in user change who can open it.
          { label: "Share in Shaper", onSelect: () => follow(app.shaperUrl) },
          {
            label: "Delete",
            tone: "danger",
            onSelect: () => setDialog("delete"),
          },
        ]}
      />
      {dialog === "rename" ? (
        <FormDialog
          title="Rename dashboard"
          confirm="Rename"
          fields={[{ name: "name", label: "Name", initial: app.name }]}
          onSubmit={async ({ name = "" }) => {
            await rename(client, app, name);
            onChanged();
          }}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
      {dialog === "move" ? (
        <FormDialog
          title={`Move ${app.name}`}
          confirm="Move"
          fields={[
            {
              name: "path",
              label: "Folder",
              initial: app.path,
              suggestions: folders,
            },
          ]}
          onSubmit={async ({ path = "" }) => {
            await perform(client, "move-dashboard", { id: app.id, path });
            onChanged();
          }}
          onClose={() => setDialog(undefined)}
        />
      ) : null}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => setDialog(open ? "delete" : undefined)}
        title={`Delete ${app.name}?`}
        description={
          app.visibility === "private"
            ? "The dashboard is removed from Shaper. This cannot be undone."
            : "The dashboard is removed from Shaper and its shared link stops working. This cannot be undone."
        }
        confirmLabel="Delete dashboard"
        tone="danger"
        onConfirm={() => remove(client, app)}
      />
    </>
  );
}

export default function DashboardView({ client, node }: ViewProps) {
  const id = pageProps<{ id: string }>(node).id ?? "";
  const { app, error, reload } = useApp(client, id);
  const [version, setVersion] = useState(0);
  const variables = useRef<Variables>({});
  return (
    <div className="shx">
      <Styles />
      <Header
        client={client}
        art={art.dashboards}
        title={app?.name ?? "Dashboard"}
        crumbs={folderCrumbs(app?.path ?? "/")}
        facts={
          app
            ? [
                { kind: "tag", label: app.visibilityLabel },
                {
                  kind: "text",
                  label: app.updatedBy
                    ? `Changed by ${app.updatedBy}`
                    : "Changed",
                  at: app.updatedAt,
                },
              ]
            : undefined
        }
        actions={
          app ? (
            <Actions
              client={client}
              app={app}
              variables={() => variables.current}
              onReload={() => setVersion(version + 1)}
              onChanged={() => void reload()}
            />
          ) : null
        }
      />
      {error ? <p role="alert">{error}</p> : null}
      <EmbedFrame
        key={`${id}:${version}`}
        client={client}
        dashboardId={id}
        label={app?.name ?? "Dashboard"}
        variables={variables.current}
        onVariables={(next) => {
          variables.current = next;
        }}
      />
    </div>
  );
}
