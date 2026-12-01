import {
  definePage,
  PageHeader,
  pageArtwork,
  Resource,
  StatTiles,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { clusterHosts, replicaDetail, replicasList } from "../resources/ops.js";

export const clusterPage = definePage({
  path: "/cluster",
  render: () => [
    PageHeader({ title: "Cluster", art: pageArtwork("lineage") }),
    Table({
      title: "Cluster hosts",
      source: clusterHosts(),
      variant: "records",
      noun: "host",
      rowStatus: { label: "stateLabel", tone: "stateTone" },
      columns: [
        {
          id: "host",
          label: "Host",
          strong: true,
          detail: { field: "cluster" },
          width: "minmax(200px, 1fr)",
        },
        { id: "shardLabel", label: "Shard", width: "90px" },
        { id: "port", label: "Port", width: "80px" },
        { id: "stateLabel", label: "Status", width: "100px" },
      ],
    }),
    Table({
      title: "Replicated tables",
      source: replicasList(),
      variant: "records",
      noun: "replica",
      rowStatus: { label: "stateLabel", tone: "stateTone" },
      columns: [
        {
          id: "key",
          label: "Table",
          strong: true,
          width: "minmax(220px, 1fr)",
        },
        {
          id: "stateLabel",
          label: "State",
          format: "status",
          tone: "stateTone",
          width: "110px",
        },
        { id: "replicasLabel", label: "Replicas", width: "90px" },
        { id: "delayLabel", label: "Delay", width: "90px" },
        { id: "queueSize", label: "Queue", width: "80px" },
      ],
      rowLink: {
        path: "/cluster/replicas/:key",
        params: { key: "key" },
      },
    }),
  ],
});

export const replicaDetailPage = definePage({
  path: "/cluster/replicas/:table",
  render: ({ params }) => [
    Resource({
      source: replicaDetail({ table: params.table }),
      content: [
        PageHeader({
          title: { field: "title" },
          art: pageArtwork("lineage"),
          crumbs: [{ label: "Cluster", link: "/cluster" }],
        }),
        StatTiles({ field: "tiles" }),
      ],
    }),
  ],
});
