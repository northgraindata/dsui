/* One map from a technology's name to its logo, so every page draws it alike. */

import { Tooltip } from "@northgraindata/dsui-ui";
import bigquery from "../../../../../site/public/assets/logos/bigquery.svg";
import clickhouse from "../../../../../site/public/assets/logos/clickhouse.png";
import databricks from "../../../../../site/public/assets/logos/databricks.svg";
import dbt from "../../../../../site/public/assets/logos/dbt.png";
import duckdb from "../../../../../site/public/assets/logos/duckdb.svg";
import postgresql from "../../../../../site/public/assets/logos/postgresql.svg";
import redshift from "../../../../../site/public/assets/logos/redshift.svg";
import s3 from "../../../../../site/public/assets/logos/s3.svg";
import snowflake from "../../../../../site/public/assets/logos/snowflake.svg";

const logos: Record<string, string> = {
  bigquery,
  clickhouse,
  databricks,
  dbt,
  duckdb,
  postgresql,
  postgres: postgresql,
  redshift,
  s3,
  snowflake,
};

const key = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The logo with the name on hover; the name alone where there is no logo. */
export function Technology({
  name,
  size = 20,
}: {
  name: string;
  size?: number;
}) {
  const logo = logos[key(name)];
  if (!logo) return <span>{name}</span>;
  return (
    <Tooltip label={name}>
      <img
        className="ax-technology"
        src={logo}
        width={size}
        height={size}
        alt={name}
      />
    </Tooltip>
  );
}
