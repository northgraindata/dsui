import type { AnyActionDefinition } from "../../action";
import type { DataSource } from "../../resource";
import { defineComponent } from "../define";

/** A table or view, as the explorer of a `SqlWorkbench` lists it. */
export interface WorkbenchRelation {
  schema: string;
  name: string;
  kind: "table" | "view";
  /** The name a statement uses, quoted where it must be. */
  qualified: string;
  comment?: string;
  columns: readonly {
    name: string;
    type: string;
    nullable?: boolean;
    comment?: string;
  }[];
  /** The statement a view stands for. */
  definition?: string;
}

export interface WorkbenchSchema {
  /** Said before each schema's name, where the tool has one database. */
  database?: string;
  relations: readonly WorkbenchRelation[];
}

export interface SqlWorkbenchProps {
  /** Answers a `WorkbenchSchema`. */
  schema: DataSource;
  /** Runs `{ sql }` and returns columns and rows. */
  run: AnyActionDefinition | string;
  /**
   * Takes `{ sql, format }` and returns `{ filename, base64 }`: the whole
   * result as a file the tool writes.
   */
  download?: {
    action?: AnyActionDefinition | string;
    formats: readonly string[];
  };
  /**
   * Takes `{ sql }` and returns `{ text, ok }` about the statement as typed,
   * such as what it will read. It must not run it or cost anything.
   */
  estimate?: AnyActionDefinition | string;
  /** Runs `EXPLAIN` for the current statement and shows its plan as a result. */
  explain?: AnyActionDefinition | string;
  /** Runs and profiles the statement; an optional resource controls availability. */
  analyze?: { action: AnyActionDefinition | string; available?: DataSource };
  /** Takes a statement that ran to another page, as its `sql` query. */
  handOver?: { label: string; path: string };
  /** The statement the editor opens with. */
  initialSql?: string;
  /** Prefer a statement explicitly passed by a link over the saved draft. */
  preferInitialSql?: boolean;
}

export interface SqlWorkbenchNode {
  readonly kind: "sql-workbench";
  readonly props: SqlWorkbenchProps;
}

/**
 * One statement beside what there is to query: schema, editor and result in
 * one frame that fills the window.
 */
export const SqlWorkbench = defineComponent<SqlWorkbenchProps>({
  id: "sql-workbench",
  path: "./ui/sql-workbench",
});
