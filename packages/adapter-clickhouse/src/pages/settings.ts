import {
  definePage,
  PageHeader,
  pageArtwork,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { settingsPageItems } from "../resources/server.js";

export const settingsPage = definePage({
  path: "/settings",
  render: () => [
    PageHeader({ title: "Settings", art: pageArtwork("deployment") }),
    Table({
      source: settingsPageItems({}),
      variant: "records",
      noun: "setting",
      columns: [
        {
          id: "name",
          label: "Setting",
          mono: true,
          strong: true,
          tags: { field: "tags" },
          detail: { field: "description" },
          width: "minmax(240px, 1.3fr)",
        },
        {
          id: "value",
          label: "Value",
          mono: true,
          width: "minmax(140px, 1fr)",
        },
        { id: "type", label: "Type", width: "110px" },
      ],
      paged: {
        search: "Search settings",
        filters: [
          {
            param: "changed",
            label: "All settings",
            options: [{ label: "Changed only", value: "changed" }],
          },
        ],
        pageSize: 25,
      },
    }),
  ],
});
