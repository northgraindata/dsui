import {
  definePage,
  ExpandableList,
  PageHeader,
  pageArtwork,
} from "@northgraindata/dsui-adapter-sdk";
import { createExtension, dropExtension } from "../actions/admin.js";
import { extensionsPageItems } from "../resources/server.js";

export const extensionsPage = definePage({
  path: "/extensions",
  render: () => [
    PageHeader({ title: "Extensions", art: pageArtwork("artifacts") }),
    ExpandableList({
      source: extensionsPageItems({}),
      titleField: "name",
      descriptionField: "description",
      statusField: "statusLabel",
      toneField: "statusTone",
      facts: [
        { label: "Version", field: "version" },
        { label: "Database", field: "database" },
      ],
      paged: {
        search: "Search extensions",
        filters: [
          {
            param: "state",
            label: "Any state",
            fallbackIcon: "layers",
            options: [
              { label: "Installed", value: "Installed", icon: "check" },
              { label: "Available", value: "Available", icon: "plus" },
            ],
          },
        ],
        pageSize: 25,
      },
      actions: [
        {
          label: "Create",
          variant: "primary",
          icon: "plus",
          action: createExtension,
          input: { name: "name" },
          when: { field: "canCreate", equals: true },
          confirmation: {
            title: "Create {name}?",
            description:
              "Runs CREATE EXTENSION. Some extensions need a role that may create them, or a library the server loads at start.",
            confirmLabel: "Create",
          },
        },
        {
          label: "Drop extension",
          icon: "trash",
          variant: "danger",
          action: dropExtension,
          input: { name: "name" },
          when: { field: "canDrop", equals: true },
          confirmation: {
            title: "Drop {name}?",
            description:
              "Runs DROP EXTENSION. It fails while other objects depend on the extension.",
            confirmLabel: "Drop",
          },
        },
      ],
    }),
  ],
});
