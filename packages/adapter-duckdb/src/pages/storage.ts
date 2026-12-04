import {
  Button,
  Collection,
  definePage,
  Form,
  PageHeader,
  pageArtwork,
  Select,
  Table,
  TextInput,
  UsageBreakdown,
} from "@northgraindata/dsui-adapter-sdk";
import { attachDatabase, attachInput } from "../actions/schema.js";
import { databaseStorage } from "../resources/catalog.js";
import {
  memorySummary,
  temporaryFiles,
  temporaryFilesPresent,
} from "../resources/runtime.js";

export const storagePage = definePage({
  path: "/storage",
  render: () => [
    PageHeader({
      title: "Storage",
      art: pageArtwork("storage"),
      actions: Button({
        label: "Attach database",
        icon: "plus",
        variant: "secondary",
        dialog: {
          title: "Attach database",
          description: "Provide a path or URI visible to the DuckDB instance.",
          content: Form({
            schema: attachInput,
            fields: [
              TextInput({ name: "source", label: "Path or URI" }),
              TextInput({ name: "alias", label: "Name" }),
              Select({
                name: "readOnly",
                label: "Access",
                value: "true",
                options: [
                  { label: "Read only", value: "true" },
                  { label: "Read and write", value: "false" },
                ],
              }),
            ],
            onSubmit: attachDatabase,
            submitLabel: "Attach database",
          }),
        },
      }),
    }),
    Table({
      title: "Databases",
      source: databaseStorage(),
      variant: "records",
      noun: "database",
      columns: [
        {
          id: "name",
          label: "Database",
          strong: true,
          tags: { field: "tags" },
          width: "minmax(220px, 1fr)",
          detail: { field: "path" },
        },
        { id: "size", label: "Size", width: "100px" },
        { id: "free", label: "Free inside", width: "100px" },
        { id: "wal", label: "WAL", width: "100px" },
      ],
      rowActions: [
        {
          label: "Checkpoint",
          icon: "check",
          action: "checkpoint-database",
          input: { database: "name" },
          when: { field: "canCheckpoint", equals: true },
          confirmation: {
            title: "Checkpoint {name}?",
            description: "Writes the WAL into the database file.",
            confirmLabel: "Checkpoint",
          },
        },
        {
          label: "Detach",
          icon: "close",
          action: "detach",
          input: { database: "name" },
          when: { field: "canDetach", equals: true },
          confirmation: {
            title: "Detach {name}?",
            description: "Statements can no longer reach it. Its file stays.",
            confirmLabel: "Detach",
          },
        },
      ],
    }),
    UsageBreakdown({ source: memorySummary() }),
    Collection({
      source: temporaryFilesPresent(),
      content: Table({
        title: "Temporary files",
        variant: "records",
        source: temporaryFiles({}),
        columns: [
          {
            id: "path",
            label: "",
            mono: true,
            strong: true,
            width: "minmax(220px, 1fr)",
          },
          { id: "sizeLabel", label: "", width: "100px" },
        ],
      }),
    }),
  ],
});
