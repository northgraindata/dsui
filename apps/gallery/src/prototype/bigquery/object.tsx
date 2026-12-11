/*
 * One object. Stored rows are read for free; a view or an external table has to
 * be queried, so nothing of it is read until asked.
 */
import { useState } from "react";
import { bytes, count } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { usePages } from "../shared/list";
import { CodePanel, DataPreview } from "../shared/record-parts";
import { RecordTable } from "../shared/record-table";
import { Tiles } from "../shared/records";
import { stamp } from "../shared/time";
import { go, Panel, Tabs } from "../shared/ui";
import { onDemand } from "./access";
import {
  columnar,
  ddlOf,
  freeToRead,
  type Item,
  partitionsOf,
} from "./catalog-data";
import { Freshness, History } from "./changes";
import { Lineage } from "./lineage";
import { dollars, queryCost } from "./money";
import { Header, sqlPath } from "./parts";
import { Schema } from "./schema";

/** What a full read of the object uses up. */
const costOf = (item: Item) => {
  if (!item.bytes)
    return item.kind === "external"
      ? "Queries the files where they are"
      : "Runs the view, which reads its tables";
  return onDemand
    ? `${bytes(item.bytes)}, about ${dollars(queryCost(item.bytes))}`
    : `${bytes(item.bytes)} read on your slots`;
};

function Partitions({ item }: { item: Item }) {
  const all = partitionsOf(item);
  const { visible, pager } = usePages(`bq:partitions:${item.key}`, all, "");
  return (
    <Panel flush>
      <RecordTable
        items={visible}
        fields={[
          {
            id: "id",
            header: "Partition",
            width: "minmax(130px, 1fr)",
            cell: (part) => <code>{part.id}</code>,
          },
          {
            id: "rows",
            header: "Rows",
            width: "110px",
            cell: (part) => count(part.rows),
          },
          {
            id: "bytes",
            header: "Size",
            width: "110px",
            cell: (part) => bytes(part.bytes),
          },
          {
            id: "billing",
            header: "Storage price",
            width: "120px",
            cell: (part) => (part.longTerm ? "Long-term" : "Active"),
          },
          {
            id: "modified",
            header: "Last changed",
            width: "130px",
            cell: (part) => stamp(part.modified),
          },
        ]}
        keyOf={(part) => part.id}
        minWidth={620}
      />
      {pager}
    </Panel>
  );
}

export function ObjectPage({
  item,
  query,
}: {
  item: Item;
  query: URLSearchParams;
}) {
  const free = freeToRead.has(item.kind);
  const tabs = columnar.has(item.kind)
    ? [
        "Columns",
        "Data",
        "Lineage",
        ...(free ? ["Freshness", "History"] : []),
        "Details",
        ...(item.partitionedBy ? ["Partitions"] : []),
        "DDL",
      ]
    : item.definition
      ? ["Details", "DDL"]
      : ["Details"];
  const wanted = query.get("tab") ?? "";
  const [tab, setTab] = useState(
    tabs.includes(wanted) ? wanted : (tabs[0] as string),
  );
  const from = `SELECT *\nFROM \`${item.key}\`${
    item.requireFilter
      ? `\nWHERE ${item.partitionedBy} >= DATE_SUB(CURRENT_DATE(), INTERVAL 7 DAY)`
      : ""
  }\nLIMIT 100`;
  return (
    <>
      <Header
        art="tables"
        title={item.name}
        crumbs={[
          ["Catalog", "/catalog"],
          [
            `${item.project}.${item.dataset}`,
            `/catalog?project=${item.project}&dataset=${item.dataset}`,
          ],
        ]}
      />
      {item.problem ? (
        <div className="rx-issue" role="alert">
          <Glyph name="alert" size={16} />
          <div>
            <strong>{item.problem.label}</strong>
            <code>{item.problem.cause}</code>
          </div>
        </div>
      ) : null}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "Columns" ? (
        <Schema
          table={item.key}
          rows={item.rows}
          columns={item.columns}
          showExamples={free}
          cost={costOf(item)}
        />
      ) : null}
      {tab === "Lineage" ? <Lineage item={item} /> : null}
      {tab === "Freshness" ? <Freshness item={item} /> : null}
      {tab === "History" ? <History item={item} /> : null}
      {tab === "Data" ? (
        <DataPreview
          columns={item.columns}
          cost={free ? undefined : costOf(item)}
          onOpen={() => go(sqlPath(from))}
        />
      ) : null}
      {tab === "Details" ? (
        <Tiles
          items={[
            ...(item.partitionedBy
              ? [
                  {
                    label: "Partitioned by",
                    value: item.partitionedBy,
                    note: item.requireFilter
                      ? "Queries must filter on it"
                      : undefined,
                  },
                ]
              : []),
            ...(item.clusteredBy
              ? [{ label: "Clustered by", value: item.clusteredBy }]
              : []),
            ...(item.bytes
              ? [
                  { label: "Logical size", value: bytes(item.bytes) },
                  { label: "Physical size", value: bytes(item.physical ?? 0) },
                ]
              : []),
            ...(item.expires
              ? [{ label: "Expires", value: stamp(item.expires) }]
              : []),
            { label: "Last altered", value: stamp(item.altered) },
          ]}
        />
      ) : null}
      {tab === "Partitions" ? <Partitions item={item} /> : null}
      {tab === "DDL" ? (
        <CodePanel
          title="Definition"
          what="Definition"
          text={ddlOf(item)}
          tall
        />
      ) : null}
    </>
  );
}
