/*
 * One object. Reading its values runs on a warehouse and costs credits, so
 * nothing is read until asked.
 */
import { useState } from "react";
import { ColumnsPanel } from "../shared/column-table";
import { bytes } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { CodePanel, DataPreview } from "../shared/record-parts";
import { RecordTable } from "../shared/record-table";
import { Tiles } from "../shared/records";
import { stamp } from "../shared/time";
import { go, Panel, Tabs } from "../shared/ui";
import {
  columnar,
  ddlOf,
  type Item,
  problemOf,
  refreshesOf,
} from "./catalog-data";
import { Header, sqlPath } from "./parts";
import { stageFiles } from "./pipeline-data";
import { runStrip } from "./transformation";

const COST = "Runs on DEV_WH, which resumes if it is suspended";

export function ObjectPage({
  item,
  query,
}: {
  item: Item;
  query: URLSearchParams;
}) {
  const refreshes = refreshesOf(item);
  const files = stageFiles.filter((file) =>
    file.path.startsWith(`@${item.key}/`),
  );
  const tabs = columnar.has(item.kind)
    ? ["Columns", "Data", "Details", ...(refreshes ? ["Refreshes"] : []), "DDL"]
    : ["Details", ...(item.kind === "stage" ? ["Files"] : []), "DDL"];
  const wanted = query.get("tab") ?? "";
  const [tab, setTab] = useState(
    tabs.includes(wanted) ? wanted : (tabs[0] as string),
  );
  const problem = problemOf(item);
  return (
    <>
      <Header
        art="tables"
        title={item.name}
        crumbs={[
          ["Catalog", "/catalog"],
          [
            `${item.database}.${item.schema}`,
            `/catalog?database=${item.database}&schema=${item.schema}`,
          ],
        ]}
      />
      {problem ? (
        <div className="rx-issue" role="alert">
          <Glyph name="alert" size={16} />
          <div>
            <strong>{problem.label}</strong>
            <code>{problem.cause}</code>
          </div>
        </div>
      ) : null}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "Columns" ? (
        <ColumnsPanel
          table={item.key}
          rows={item.rows}
          columns={item.columns}
          showExamples={false}
          cost={COST}
        />
      ) : null}
      {tab === "Data" ? (
        <DataPreview
          columns={item.columns}
          cost={COST}
          onOpen={() => go(sqlPath(`SELECT *\nFROM ${item.key}\nLIMIT 100;`))}
        />
      ) : null}
      {tab === "Details" ? (
        <Tiles
          items={[
            { label: "Owner", value: item.owner },
            ...(columnar.has(item.kind)
              ? [
                  { label: "Time Travel", value: `${item.retention} days` },
                  {
                    label: "Clustered by",
                    value: item.clustering ?? "Not clustered",
                  },
                ]
              : (item.facts ?? []).map(([label, value]) => ({ label, value }))),
            { label: "Last altered", value: stamp(item.altered) },
          ]}
        />
      ) : null}
      {tab === "Files" ? (
        <Panel flush>
          <RecordTable
            items={files}
            fields={[
              {
                id: "path",
                header: "File",
                width: "minmax(260px, 1fr)",
                cell: (file) => (
                  <code title={file.path}>
                    {file.path.slice(item.key.length + 2)}
                  </code>
                ),
              },
              {
                id: "size",
                header: "Size",
                width: "100px",
                cell: (file) => bytes(file.size),
              },
              {
                id: "modified",
                header: "Last changed",
                width: "130px",
                cell: (file) => stamp(file.modified),
              },
            ]}
            keyOf={(file) => file.path}
            minWidth={540}
          />
        </Panel>
      ) : null}
      {tab === "Refreshes" && refreshes ? (
        <Panel title={`Target lag ${refreshes.targetLag}`}>
          {runStrip(
            refreshes.history.map((ok) => (ok ? "SUCCEEDED" : "FAILED")),
          )}
        </Panel>
      ) : null}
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
