import {
  definePage,
  PageHeader,
  pageArtwork,
  Resource,
  StatTiles,
  Table,
} from "@northgraindata/dsui-adapter-sdk";
import { dropSlot } from "../actions/admin.js";
import {
  replicationArchiver,
  replicationReplicas,
  replicationSlots,
} from "../resources/server.js";

export const replicationPage = definePage({
  path: "/replication",
  render: () => [
    PageHeader({ title: "Replication", art: pageArtwork("lineage") }),
    Table({
      title: "Standbys",
      source: replicationReplicas(),
      variant: "records",
      noun: "standby",
      columns: [
        {
          id: "name",
          label: "Standby",
          strong: true,
          detail: { field: "client" },
          width: "minmax(180px, 1fr)",
        },
        {
          id: "state",
          label: "State",
          format: "status",
          tone: "stateTone",
          width: "110px",
        },
        { id: "sync", label: "Sync", width: "70px" },
        { id: "behindLabel", label: "To replay", width: "100px" },
        { id: "lagLabel", label: "Replay lag", width: "100px" },
      ],
    }),
    Table({
      title: "Replication slots",
      source: replicationSlots(),
      variant: "records",
      noun: "slot",
      columns: [
        {
          id: "name",
          label: "Slot",
          strong: true,
          detail: { field: "type" },
          width: "minmax(180px, 1fr)",
        },
        {
          id: "consumerLabel",
          label: "Consumer",
          format: "status",
          tone: "consumerTone",
          width: "120px",
        },
        { id: "retainedLabel", label: "WAL kept", width: "100px" },
        { id: "status", label: "WAL status", width: "100px" },
      ],
      rowActions: [
        {
          label: "Drop slot",
          icon: "trash",
          variant: "danger",
          action: dropSlot,
          input: { name: "name" },
          when: { field: "canDrop", equals: true },
          confirmation: {
            title: "Drop {name}?",
            description:
              "The server can then remove the WAL it kept. Whatever read this slot cannot resume from where it stopped.",
            confirmLabel: "Drop slot",
          },
        },
      ],
    }),
    Resource({
      source: replicationArchiver(),
      content: StatTiles({ field: "tiles" }),
    }),
  ],
});
