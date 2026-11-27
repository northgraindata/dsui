/* What `/api/schema` returns: relations with columns, comments and views' SQL. */
export interface Column {
  name: string;
  type: string;
  nullable: boolean;
  comment?: string;
}

export interface Relation {
  name: string;
  kind: "table" | "view";
  schema: string;
  comment?: string;
  columns: Column[];
  definition?: string;
}

const column = (
  name: string,
  type: string,
  comment?: string,
  nullable = false,
): Column => ({ name, type, comment, nullable });

export const database = "shaper";

export const relations: Relation[] = [
  {
    schema: "main",
    name: "orders",
    kind: "table",
    comment: "One row for each order, loaded every hour.",
    columns: [
      column("day", "DATE"),
      column("channel", "VARCHAR", "web, store or partner"),
      column("country", "VARCHAR", "ISO 3166 code"),
      column("amount", "DOUBLE", "Net, in EUR"),
    ],
  },
  {
    schema: "main",
    name: "revenue_daily",
    kind: "table",
    columns: [
      column("day", "DATE"),
      column("channel", "VARCHAR"),
      column("amount", "DOUBLE", undefined, true),
    ],
  },
  {
    schema: "main",
    name: "ad_spend",
    kind: "table",
    columns: [
      column("day", "DATE"),
      column("campaign", "VARCHAR"),
      column("spend", "DECIMAL(18,2)"),
    ],
  },
  {
    schema: "main",
    name: "fx_rates",
    kind: "table",
    columns: [column("currency", "VARCHAR"), column("rate", "DOUBLE")],
  },
  {
    schema: "reporting",
    name: "revenue_by_country",
    kind: "view",
    comment: "Revenue for the board pack.",
    columns: [
      column("country", "VARCHAR", undefined, true),
      column("amount", "DOUBLE", undefined, true),
    ],
    definition:
      "CREATE VIEW reporting.revenue_by_country AS\nSELECT country, sum(amount) AS amount\nFROM main.orders\nGROUP BY country;",
  },
];
