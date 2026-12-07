import {
  Button,
  CodeBlock,
  definePage,
  Grid,
  PageHeader,
  pageArtwork,
  Resource,
  StatTiles,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { killMutation } from "../actions.js";
import { mergesList, mutationDetail, mutationsList } from "../resources/ops.js";

export const operationsPage = definePage({
  path: "/operations",
  render: () => [
    PageHeader({ title: "Operations", art: pageArtwork("merges") }),
    Grid({
      minColumnWidth: "md",
      content: [
        Table({
          title: "Mutations",
          source: mutationsList(),
          variant: "records",
          noun: "mutation",
          rowStatus: { label: "stateLabel", tone: "stateTone" },
          columns: [
            {
              id: "tableName",
              label: "Table",
              strong: true,
              detail: { field: "command" },
              width: "minmax(200px, 1fr)",
            },
            { id: "partsLabel", label: "Parts", width: "90px" },
          ],
          rowLink: {
            path: "/operations/mutations/:id",
            params: { id: "id" },
          },
          rowActions: [
            {
              label: "Kill mutation",
              icon: "close",
              variant: "danger",
              action: killMutation,
              input: { id: "id" },
              when: { field: "done", equals: false },
              confirmation: {
                title: "Kill mutation {id}?",
                description:
                  "ClickHouse stops the mutation. Parts it already rewrote stay changed.",
                confirmLabel: "Kill mutation",
              },
            },
          ],
        }),
        Table({
          title: "Merges",
          source: mergesList(),
          variant: "records",
          noun: "merge",
          columns: [
            {
              id: "tableName",
              label: "Table",
              strong: true,
              detail: { field: "detail" },
              width: "minmax(200px, 1fr)",
            },
            {
              id: "elapsed",
              label: "Elapsed",
              format: "duration",
              width: "90px",
            },
          ],
        }),
      ],
    }),
  ],
});

export const mutationDetailPage = definePage({
  path: "/operations/mutations/:id",
  render: ({ params }) => [
    Resource({
      source: mutationDetail({ id: params.id }),
      content: [
        PageHeader({
          title: { field: "title" },
          art: pageArtwork("merges"),
          crumbs: [{ label: "Operations", link: "/operations" }],
          actions: Button({
            label: "Kill mutation",
            icon: "close",
            variant: "danger",
            action: killMutation({ id: params.id }),
            confirmation: {
              title: `Kill mutation ${params.id}?`,
              description:
                "ClickHouse stops the mutation. Parts it already rewrote stay changed.",
              confirmLabel: "Kill mutation",
            },
          }),
        }),
        StatTiles({ field: "tiles" }),
        CodeBlock({
          label: "Command",
          value: { field: "command" },
          language: "sql",
        }),
      ],
    }),
  ],
});
