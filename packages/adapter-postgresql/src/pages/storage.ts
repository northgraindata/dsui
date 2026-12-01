import {
  definePage,
  Grid,
  PageHeader,
  pageArtwork,
  Resource,
  StatTiles,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import {
  storageDatabases,
  storageLargest,
  storageSummary,
  storageUnusedIndexes,
} from "../resources/server.js";

export const storagePage = definePage({
  path: "/storage",
  render: () => [
    PageHeader({ title: "Storage", art: pageArtwork("storage") }),
    Resource({
      source: storageSummary(),
      content: StatTiles({ field: "tiles" }),
    }),
    Table({
      title: "Databases",
      source: storageDatabases(),
      variant: "records",
      noun: "database",
      columns: [
        {
          id: "name",
          label: "Database",
          strong: true,
          width: "minmax(180px, 1fr)",
        },
        { id: "owner", label: "Owner", width: "120px" },
        { id: "sizeLabel", label: "Size", width: "100px" },
        { id: "connections", label: "Connections", width: "100px" },
      ],
    }),
    Grid({
      minColumnWidth: "md",
      content: [
        Table({
          title: "Largest objects",
          source: storageLargest(),
          variant: "records",
          noun: "object",
          columns: [
            {
              id: "name",
              label: "Object",
              strong: true,
              detail: { field: "location" },
              width: "minmax(0, 1fr)",
            },
            { id: "sizeLabel", label: "Size", width: "90px" },
          ],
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
        Table({
          title: "Indexes with no scans",
          source: storageUnusedIndexes(),
          variant: "records",
          noun: "index",
          columns: [
            {
              id: "name",
              label: "Index",
              strong: true,
              detail: { field: "location" },
              width: "minmax(0, 1fr)",
            },
            { id: "sizeLabel", label: "Size", width: "90px" },
          ],
          rowLink: {
            path: "/catalog/:database/:schema/table/:table?tab=indexes",
            params: {
              database: "database",
              schema: "schema",
              table: "table",
            },
          },
        }),
      ],
    }),
  ],
});
