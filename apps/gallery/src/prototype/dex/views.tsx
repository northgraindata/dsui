/* The plugin has no sidebar of its own: the application's stays. */
import "../shared/base.css";
import "../shared/records.css";
import "./styles.css";
import { projectById } from "./data";
import {
  IncidentDetail,
  MetricDetail,
  PlanDetail,
  RunDetail,
  TableDetail,
} from "./detail";
import { List } from "./list";
import { ProjectView } from "./project";

export function Page({ path }: { path: string }) {
  const [, rest = ""] = path.split("?")[0]?.split("/projects/") ?? [];
  const [id = "", kind, key = ""] = rest.split("/");
  const project = projectById.get(id);
  if (!project) return <List />;
  if (kind === "tables") return <TableDetail project={project} name={key} />;
  if (kind === "metrics") return <MetricDetail project={project} name={key} />;
  if (kind === "plans") return <PlanDetail project={project} id={key} />;
  if (kind === "incidents")
    return <IncidentDetail project={project} id={key} />;
  if (kind === "runs") return <RunDetail project={project} id={key} />;
  return <ProjectView key={project.id} project={project} />;
}
export const SideNav = () => null;
