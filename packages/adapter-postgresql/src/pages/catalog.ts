import {
  definePage,
  PageHeader,
  pageArtwork,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { catalogPageItems } from "../resources/catalog.js";

export const catalogPage = definePage({
  path: "/catalog",
  render: () => [
    PageHeader({ title: "Catalog", art: pageArtwork("tables") }),
    Table({
      source: catalogPageItems({}),
      variant: "records",
      noun: "object",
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
        { id: "sizeLabel", label: "Total size", sort: "size", width: "96px" },
        { id: "indexLabel", label: "Indexes", width: "70px" },
        { id: "deadLabel", label: "Dead rows", sort: "dead", width: "90px" },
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
              {
                label: "Partitioned tables",
                value: "partitioned",
                icon: "layers",
              },
              { label: "Views", value: "view", icon: "eye" },
              { label: "Materialized views", value: "matview", icon: "bolt" },
              { label: "Foreign tables", value: "foreign", icon: "plug" },
              { label: "Sequences", value: "sequence", icon: "history" },
              { label: "Functions", value: "function", icon: "code" },
            ],
          },
          { param: "schema", label: "All schemas", options: [] },
        ],
        pageSize: 25,
      },
      rowLink: {
        path: "/catalog/:database/:schema/:kind/:name",
        params: {
          database: "database",
          schema: "schema",
          kind: "kind",
          name: "name",
        },
      },
    }),
  ],
});
