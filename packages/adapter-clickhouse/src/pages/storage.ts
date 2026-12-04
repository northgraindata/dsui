import {
  definePage,
  Grid,
  PageHeader,
  pageArtwork,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import {
  storageBackups,
  storageByDatabase,
  storageDetached,
  storageDisks,
  storageLargest,
} from "../resources/server.js";

export const storagePage = definePage({
  path: "/storage",
  render: () => [
    PageHeader({ title: "Storage", art: pageArtwork("storage") }),
    Table({
      title: "Disks",
      source: storageDisks(),
      variant: "records",
      noun: "disk",
      columns: [
        {
          id: "name",
          label: "Disk",
          strong: true,
          detail: { field: "freeLabel" },
          width: "minmax(180px, 1fr)",
        },
        { id: "type", label: "Type", width: "100px" },
        { id: "usedLabel", label: "Used", width: "90px" },
      ],
    }),
    Grid({
      minColumnWidth: "md",
      content: [
        Table({
          title: "By database",
          source: storageByDatabase(),
          variant: "records",
          noun: "database",
          columns: [
            {
              id: "name",
              label: "Database",
              strong: true,
              detail: { field: "tablesLabel" },
              width: "minmax(0, 1fr)",
            },
            { id: "sizeLabel", label: "On disk", width: "90px" },
          ],
          rowLink: {
            path: "/catalog?database=:name",
            params: { name: "name" },
          },
        }),
        Table({
          title: "Largest tables",
          source: storageLargest(),
          variant: "records",
          noun: "table",
          columns: [
            {
              id: "name",
              label: "Table",
              strong: true,
              detail: { field: "engine" },
              width: "minmax(0, 1fr)",
            },
            { id: "sizeLabel", label: "On disk", width: "90px" },
          ],
          rowLink: {
            path: "/catalog/:database/:name",
            params: { database: "database", name: "name" },
          },
        }),
      ],
    }),
    Grid({
      minColumnWidth: "md",
      content: [
        Table({
          title: "Backups",
          source: storageBackups(),
          variant: "records",
          noun: "backup",
          columns: [
            {
              id: "name",
              label: "Backup",
              strong: true,
              detail: { field: "error" },
              width: "minmax(160px, 1fr)",
            },
            {
              id: "status",
              label: "Status",
              format: "status",
              tone: "stateTone",
              width: "130px",
            },
            { id: "sizeLabel", label: "Size", width: "90px" },
          ],
        }),
        Table({
          title: "Detached parts",
          source: storageDetached(),
          variant: "records",
          noun: "part",
          columns: [
            {
              id: "name",
              label: "Part",
              mono: true,
              strong: true,
              detail: { field: "tableName" },
              width: "minmax(160px, 1fr)",
            },
            { id: "reason", label: "Reason", width: "120px" },
            { id: "sizeLabel", label: "Size", width: "90px" },
          ],
        }),
      ],
    }),
  ],
});
