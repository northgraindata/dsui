/* One object: its columns, its rows and the statement that makes it. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { ColumnsPanel } from "../shared/column-table";
import { Glyph } from "../shared/glyphs";
import { CodePanel, DataPreview } from "../shared/record-parts";
import type { Field } from "../shared/record-table";
import { Tiles } from "../shared/records";
import { go, Panel, Tabs } from "../shared/ui";
import { type Column, ddlOf, type Item, qualified } from "./catalog-data";
import { Header, sqlPath } from "./parts";

type ShownColumn = Column & { badges: string[] };

const compressionField: Field<ShownColumn> = {
  id: "compression",
  header: "Compression",
  width: "100px",
  cell: (column) => column.compression,
};

function Columns({ item }: { item: Item }) {
  const stored = item.columns.some((column) => column.compression);
  const columns = item.columns.map((column) => ({
    ...column,
    badges: [
      column.primary ? "Primary key" : "",
      column.nullable || column.primary ? "" : "Not null",
    ].filter(Boolean),
  }));
  return (
    <>
      {item.indexes.length ? (
        <dl className="rx-keys">
          {item.indexes.map((index) => (
            <div key={index.name}>
              <dt>Index</dt>
              <dd>
                <code>{index.name}</code>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <ColumnsPanel
        className="dk-fields"
        table={item.key}
        rows={item.rows}
        columns={columns}
        storage={stored ? [compressionField] : []}
      />
    </>
  );
}

export function ObjectPage({ item }: { item: Item }) {
  const columned = item.kind === "table" || item.kind === "view";
  const tabs = columned ? ["Columns", "Data", "DDL"] : ["DDL"];
  const [tab, setTab] = useState(tabs[0] as string);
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
      {item.sequence ? (
        <Tiles
          items={[
            {
              label: "Last value",
              value: item.sequence.last.toLocaleString("en"),
            },
            { label: "Starts at", value: item.sequence.start },
            { label: "Step", value: item.sequence.increment },
          ]}
        />
      ) : null}
      {columned ? <Tabs tabs={tabs} value={tab} onChange={setTab} /> : null}
      {tab === "Columns" ? <Columns item={item} /> : null}
      {tab === "Data" ? (
        <DataPreview
          columns={item.columns}
          onOpen={() =>
            go(sqlPath(`SELECT *\nFROM ${qualified(item)}\nLIMIT 100;`))
          }
        />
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
