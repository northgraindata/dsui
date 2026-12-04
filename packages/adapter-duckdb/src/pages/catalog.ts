import {
  definePage,
  FileImport,
  PageHeader,
  pageArtwork,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { browseImportFiles, loadData, previewData } from "../actions/schema.js";
import { catalogPageItems } from "../resources/catalog-page.js";

export const catalogPage = definePage({
  path: "/catalog",
  render: () => [
    PageHeader({
      title: "Catalog",
      art: pageArtwork("tables"),
      actions: FileImport({
        preview: previewData,
        load: loadData,
        browse: browseImportFiles,
      }),
    }),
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
          detail: { field: "location" },
          width: "minmax(220px, 1fr)",
        },
        { id: "rowEstimate", label: "Rows", sort: "rows", width: "100px" },
        { id: "columns", label: "Columns", sort: "columns", width: "90px" },
        { id: "indexLabel", label: "Indexes", width: "80px" },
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
              { label: "Macros", value: "macro", icon: "bolt" },
              { label: "Sequences", value: "sequence", icon: "history" },
            ],
          },
          {
            param: "database",
            label: "All databases",
            options: [],
          },
          {
            param: "schema",
            label: "All schemas",
            options: [],
          },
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
