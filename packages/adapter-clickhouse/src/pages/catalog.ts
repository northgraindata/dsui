import {
  Button,
  definePage,
  Form,
  PageHeader,
  pageArtwork,
  Table,
  TextInput,
} from "@northgraindata/dsui-adapter-sdk";
import { createDatabase, createDatabaseInput } from "../actions.js";
import { catalogPageItems } from "../resources/catalog.js";

export const catalogPage = definePage({
  path: "/catalog",
  render: () => [
    PageHeader({
      title: "Catalog",
      art: pageArtwork("tables"),
      actions: Button({
        label: "Create database",
        icon: "plus",
        variant: "secondary",
        dialog: {
          title: "Create database",
          description:
            "Creates a new database on the connected ClickHouse server.",
          content: Form({
            schema: createDatabaseInput,
            fields: [TextInput({ name: "name", label: "Database name" })],
            onSubmit: createDatabase,
            submitLabel: "Create database",
          }),
        },
      }),
    }),
    Table({
      source: catalogPageItems({}),
      variant: "records",
      noun: "table",
      columns: [
        {
          id: "name",
          label: "Name",
          icon: { field: "kindIcon", label: "kindLabel" },
          strong: true,
          detail: { field: "subtitle" },
          width: "minmax(230px, 1fr)",
        },
        { id: "rowEstimate", label: "Rows", sort: "rows", width: "96px" },
        { id: "sizeLabel", label: "On disk", sort: "size", width: "96px" },
        { id: "ratioLabel", label: "Ratio", width: "80px" },
        { id: "partsLabel", label: "Parts", sort: "parts", width: "80px" },
      ],
      paged: {
        search: "Search the catalog",
        filters: [
          {
            param: "kind",
            label: "All types",
            fallbackIcon: "layers",
            options: [
              { label: "Tables", value: "table", icon: "table" },
              { label: "Views", value: "view", icon: "eye" },
              {
                label: "Materialized views",
                value: "materialized-view",
                icon: "bolt",
              },
              { label: "Dictionaries", value: "dictionary", icon: "code" },
            ],
          },
          { param: "database", label: "All databases", options: [] },
          { param: "engine", label: "All engines", options: [] },
        ],
        pageSize: 25,
      },
      rowLink: {
        path: "/catalog/:database/:name",
        params: { database: "database", name: "name" },
      },
    }),
  ],
});
