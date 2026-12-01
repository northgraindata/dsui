import {
  CodeBlock,
  Collection,
  definePage,
  KeyValue,
  PageHeader,
  Table,
  Tabs,
} from "@northgraindata/dsui-adapter-sdk";
import { downloadArtifact } from "../actions/download.js";
import { art } from "../art.js";
import { type ArtifactName, artifactNames } from "../artifacts.js";
import { DbtDownload, DbtRunActions } from "../components.js";
import {
  artifactExcerptResource,
  artifactHeaderResource,
  artifactList,
  artifactSummaryResource,
} from "../resources/files.js";

const isArtifactName = (value: string): value is ArtifactName =>
  artifactNames.includes(value as ArtifactName);

export const artifactsPage = definePage({
  path: "/artifacts",
  render: () => [
    PageHeader({
      title: "Artifacts",
      art: art.artifacts,
      actions: DbtRunActions({ place: "overview" }),
    }),
    Table({
      source: artifactList(),
      variant: "records",
      noun: "artifact",
      rowStatus: { label: "statusLabel", tone: "statusTone" },
      rowActions: [
        {
          label: "Download",
          icon: "download",
          action: downloadArtifact,
          input: { name: "name" },
          download: true,
          when: { field: "downloadable", equals: true },
        },
      ],
      columns: [
        {
          id: "name",
          label: "File",
          mono: true,
          detail: { field: "gives" },
          width: "minmax(260px, 2fr)",
        },
        {
          id: "generatedAt",
          label: "Generated",
          format: "datetime",
          empty: "blank",
          detail: { field: "origin" },
          width: "minmax(130px, 1fr)",
        },
        {
          id: "statusLabel",
          label: "Status",
          detail: { field: "note" },
          width: "minmax(200px, 1.2fr)",
        },
        { id: "size", label: "Size", empty: "blank", width: "80px" },
      ],
      rowLink: { path: "/artifacts", params: {}, field: "path" },
    }),
  ],
});

export const artifactDetailPage = definePage({
  path: "/artifacts/:artifactName",
  render: ({ params }) => {
    const name = params.artifactName ?? "";
    if (!isArtifactName(name))
      return [PageHeader({ title: "Unknown artifact" })];
    return [
      Collection({
        source: artifactHeaderResource({ name }),
        content: PageHeader({
          art: art.artifacts,
          crumbs: [{ label: "Artifacts", link: "/artifacts" }],
          title: { field: "name" },
          description: { field: "description" },
          facts: { field: "facts" },
          actions: DbtDownload({ name }),
        }),
      }),
      Tabs({
        items: [
          {
            label: "Summary",
            content: KeyValue({ source: artifactSummaryResource({ name }) }),
          },
          {
            label: "JSON",
            content: Collection({
              source: artifactExcerptResource({ name }),
              content: CodeBlock({
                label: "The start of the file",
                value: { field: "json" },
                language: "text",
              }),
            }),
          },
        ],
      }),
      ...(name === "manifest.json"
        ? [
            CodeBlock({
              label:
                "Build only what a branch changes: put this file in ./prod-artifacts",
              value:
                "dbt build --select state:modified+ --defer --state ./prod-artifacts",
              language: "text",
            }),
          ]
        : []),
    ];
  },
});
