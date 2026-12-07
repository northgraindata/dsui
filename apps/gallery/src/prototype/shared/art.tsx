import artifacts from "./art/artifacts.webp";
import assets from "./art/assets.webp";
import automation from "./art/automation.webp";
import checks from "./art/checks.webp";
import dashboards from "./art/dashboards.webp";
import deployment from "./art/deployment.webp";
import docs from "./art/docs.webp";
import home from "./art/home.webp";
import jobs from "./art/jobs.webp";
import keys from "./art/keys.webp";
import lineage from "./art/lineage.webp";
import merges from "./art/merges.webp";
import partitions from "./art/partitions.webp";
import performance from "./art/performance.webp";
import query from "./art/query.webp";
import runs from "./art/runs.webp";
import storage from "./art/storage.webp";
import tables from "./art/tables.webp";
import users from "./art/users.webp";

const art = {
  artifacts,
  assets,
  automation,
  checks,
  dashboards,
  deployment,
  docs,
  home,
  jobs,
  keys,
  lineage,
  merges,
  partitions,
  performance,
  query,
  runs,
  storage,
  tables,
  users,
};
export type ArtName = keyof typeof art;

export function Art({ name, size = 28 }: { name: ArtName; size?: number }) {
  return (
    <img className="ax-art" src={art[name]} width={size} height={size} alt="" />
  );
}
