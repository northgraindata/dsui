import {
  Badge,
  Button,
  Card,
  CodeBlock,
  Collection,
  Columns,
  definePage,
  ExpandableList,
  Flex,
  Grid,
  Icon,
  Link,
  PageHeader,
  pageArtwork,
  Resource,
  Stack,
  Tabs,
  Value,
} from "@northgraindata/dsui-adapter-sdk";
import {
  extensionPageItems,
  extensionProfileResource,
} from "../resources/extensions.js";

const actionButton = Button({
  label: { field: "label" },
  icon: { field: "icon" },
  description: { field: "description" },
  action: { field: "action" },
  link: { field: "link" },
  confirmation: { field: "confirmation" },
  variant: "list-item",
});
const fact = Flex({
  direction: "row",
  align: "center",
  gap: "sm",
  content: [
    Icon({ name: { field: "icon" }, size: 19 }),
    Stack({
      gap: "none",
      content: [Value({ field: "label" }), Value({ field: "value" })],
    }),
  ],
});
const panelLinks = Link({
  href: { field: "url" },
  label: { field: "label" },
  icon: { field: "icon" },
  external: true,
});
const panelCode = CodeBlock({
  label: { field: "label" },
  value: { field: "value" },
  language: { field: "language" },
});
const storageItem = Flex({
  direction: "row",
  align: "center",
  gap: "sm",
  content: [
    Icon({ name: { field: "icon" }, size: 18 }),
    Stack({
      gap: "none",
      content: [
        Value({ field: "title" }),
        Value({ field: "description" }),
        Value({ field: "detail" }),
      ],
    }),
  ],
});

function Panel(path: string, title: string) {
  return Card({
    title,
    description: { field: `${path}.description` },
    content: [
      Grid({
        columns: 2,
        content: Collection({ field: `${path}.facts`, content: fact }),
      }),
      Collection({ field: `${path}.links`, content: panelLinks }),
      Collection({ field: `${path}.actions`, content: actionButton }),
      Collection({ field: `${path}.code`, content: panelCode }),
    ],
  });
}

const overview = Columns({
  columns: [
    {
      weight: 2,
      content: Stack({
        content: [
          Panel("tabs.0.panels.0", "About"),
          Card({
            title: "Quick actions",
            content: Collection({
              field: "tabs.0.panels.1.actions",
              content: actionButton,
            }),
          }),
          Card({
            title: "Usage",
            content: Collection({
              field: "tabs.0.panels.2.code",
              content: panelCode,
            }),
          }),
        ],
      }),
    },
    {
      weight: 1,
      content: Stack({
        content: [
          Card({
            title: "Status",
            description: { field: "tabs.0.aside.0.description" },
            content: Collection({
              field: "tabs.0.aside.0.actions",
              content: actionButton,
            }),
          }),
          Card({
            title: "Related extensions",
            content: Collection({
              field: "tabs.0.aside.1.items",
              content: storageItem,
            }),
          }),
        ],
      }),
    },
  ],
});

const detailTabs = Tabs({
  items: [
    { label: "Overview", content: overview },
    {
      label: "Configuration",
      content: Panel("tabs.1.panels.0", "Configuration"),
    },
    { label: "Examples", content: Panel("tabs.2.panels.0", "Usage examples") },
    {
      label: "Dependencies",
      content: Panel("tabs.3.panels.0", "Dependencies"),
    },
    { label: "Changelog", content: Panel("tabs.4.panels.0", "Changelog") },
  ],
});

export const extensionsPage = definePage({
  path: "/extensions",
  render: () => [
    PageHeader({ title: "Extensions", art: pageArtwork("artifacts") }),
    ExpandableList({
      source: extensionPageItems({}),
      titleField: "name",
      descriptionField: "description",
      statusField: "statusLabel",
      toneField: "statusTone",
      facts: [
        { label: "Version", field: "version" },
        { label: "Source", field: "provenance" },
      ],
      paged: {
        search: "Search extensions",
        filters: [
          {
            param: "state",
            label: "Any state",
            fallbackIcon: "layers",
            options: [
              { label: "Loaded", value: "Loaded" },
              { label: "Installed", value: "Installed" },
              { label: "Not installed", value: "Available" },
            ],
          },
        ],
        pageSize: 25,
      },
      actions: [
        {
          label: "Install",
          variant: "primary",
          icon: "download",
          action: "install-extension",
          input: { name: "name" },
          when: { field: "canInstall", equals: true },
        },
        {
          label: "Load",
          variant: "primary",
          icon: "play",
          action: "load-extension",
          input: { name: "name" },
          when: { field: "canLoad", equals: true },
        },
        {
          label: "Unload",
          icon: "close",
          action: "unload-extension",
          input: { name: "name" },
          when: { field: "canUnload", equals: true },
          disabledWhen: { field: "canRestart", equals: false },
          confirmation: {
            title: "Unload {name} and restart the session?",
            description:
              "The session restarts. Temporary tables, settings, open transactions and running queries are lost.",
            confirmLabel: "Restart and unload",
          },
        },
        {
          label: "Reload",
          icon: "history",
          action: "reload-extension",
          input: { name: "name" },
          when: { field: "canReload", equals: true },
          disabledWhen: { field: "canRestart", equals: false },
          confirmation: {
            title: "Reload {name} and restart the session?",
            description:
              "The session restarts. Temporary tables, settings, open transactions and running queries are lost.",
            confirmLabel: "Restart and reload",
          },
        },
      ],
    }),
  ],
});

export const extensionPage = definePage({
  path: "/extensions/:extension",
  render: ({ params }) => [
    Resource({
      source: extensionProfileResource({ name: params.extension }),
      content: [
        PageHeader({
          title: { field: "title" },
          art: pageArtwork("artifacts"),
          description: { field: "description" },
          icon: { field: "icon" },
          badge: {
            label: { field: "status.label" },
            tone: { field: "status.tone" },
          },
          tags: Collection({
            field: "tags",
            content: Badge({ label: { field: "value" } }),
          }),
          actions: Collection({ field: "actions", content: actionButton }),
        }),
        detailTabs,
      ],
    }),
  ],
});
