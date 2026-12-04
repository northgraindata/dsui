/*
 * What the home suggests when the instance has loaded no adapter at all. An
 * adapter brings its own name and logo only once loaded, so these four carry a
 * copy. This is the one place the application names particular adapters.
 */
import airflow from "../../assets/adapters/airflow.svg";
import clickhouse from "../../assets/adapters/clickhouse.png";
import dbt from "../../assets/adapters/dbt.png";
import postgresql from "../../assets/adapters/postgresql.svg";

export interface StarterTool {
  id: string;
  name: string;
  category: string;
  logo: string;
}

export const STARTER_TOOLS: readonly StarterTool[] = [
  {
    id: "postgresql",
    name: "PostgreSQL",
    category: "Databases",
    logo: postgresql,
  },
  {
    id: "clickhouse",
    name: "ClickHouse",
    category: "Databases",
    logo: clickhouse,
  },
  { id: "airflow", name: "Airflow", category: "Orchestration", logo: airflow },
  { id: "dbt", name: "dbt", category: "Transformation", logo: dbt },
];

export const DOCS_URL = "https://dsui.northgraindata.com/docs/integrations";

/** What goes into `dsui.yaml` to load one of them, as its docs page says. */
export const adapterConfig = (id: string) => `adapters:
  ${id}:
    source: git
    repository: "git+https://github.com/northgraindata/dsui"
    path: packages/adapter-${id}
`;
