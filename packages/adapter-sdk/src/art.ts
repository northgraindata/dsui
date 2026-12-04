import artifacts from "./artwork/artifacts.js";
import assets from "./artwork/assets.js";
import automation from "./artwork/automation.js";
import checks from "./artwork/checks.js";
import dashboards from "./artwork/dashboards.js";
import deployment from "./artwork/deployment.js";
import docs from "./artwork/docs.js";
import home from "./artwork/home.js";
import jobs from "./artwork/jobs.js";
import keys from "./artwork/keys.js";
import lineage from "./artwork/lineage.js";
import merges from "./artwork/merges.js";
import partitions from "./artwork/partitions.js";
import performance from "./artwork/performance.js";
import query from "./artwork/query.js";
import runs from "./artwork/runs.js";
import storage from "./artwork/storage.js";
import tables from "./artwork/tables.js";
import users from "./artwork/users.js";

const artwork = {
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
} as const;

export type ArtworkName = keyof typeof artwork;

/** The small page illustration shared by adapter page headers. */
export function pageArtwork(name: ArtworkName): string {
  return artwork[name];
}
