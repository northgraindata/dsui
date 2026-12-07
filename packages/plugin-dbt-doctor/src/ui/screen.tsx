import type { PageNode } from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";
import { type ProjectOverview, projectOverviewSchema } from "../contract";
import { iconUrl } from "../logo";
import { AddProject } from "./add-project";
import { type Client, useResource } from "./client";
import { ago, findingsText, ScoreBadge, Source, Spark } from "./format";
import { ui } from "./host-ui";
import { Project } from "./project";
// biome-ignore lint/correctness/noUnusedImports: the classic JSX runtime reads React from scope
import { React } from "./react";
import { ScanButton } from "./scan-button";
import { scheduleLabel } from "./schedule";
import { styles } from "./styles";

const nodeSchema = z.object({
  props: z.object({ projectId: z.string().optional() }),
});
const overviewSchema = z.array(projectOverviewSchema);

function ProjectList({
  client,
  projects,
  changed,
}: {
  client: Client;
  projects: readonly ProjectOverview[];
  changed: () => void;
}) {
  const { Panel, RecordRows } = ui;
  return (
    <Panel title="Projects" flush>
      <RecordRows
        items={projects}
        keyOf={(item) => item.id}
        labelOf={(item) => item.name}
        onOpen={(item) => client.navigate?.(`projects/${item.id}`)}
        minWidth={720}
        columns={[
          {
            id: "name",
            header: "Project",
            width: "minmax(180px, 1.3fr)",
            cell: (item) => (
              <>
                {item.name}
                <span className="dd-sub">
                  {item.unavailable ?? (
                    <Source
                      name={
                        item.source === "dbt"
                          ? (item.serviceName ?? "dbt")
                          : null
                      }
                      icon={item.serviceIcon}
                      folder="Folder on the DSUI host"
                    />
                  )}
                </span>
              </>
            ),
          },
          {
            id: "score",
            header: "Score",
            width: "150px",
            cell: (item) => <ScoreBadge scan={item.lastScan} />,
          },
          {
            id: "trend",
            header: "Trend",
            width: "100px",
            cell: (item) => <Spark values={item.trend} />,
          },
          {
            id: "found",
            header: "Found",
            width: "minmax(150px, 1fr)",
            cell: (item) => (
              <>
                {findingsText(item.lastScan)}
                <span className="dd-sub">
                  {item.schedule.intervalMinutes > 0
                    ? `${scheduleLabel(item.schedule.intervalMinutes)} · `
                    : ""}
                  {ago(item.lastScan?.finishedAt ?? null)}
                </span>
              </>
            ),
          },
          {
            id: "scan",
            width: "110px",
            cell: (item) => (
              <ScanButton
                client={client}
                projectId={item.id}
                latest={item.lastScan}
                disabled={item.unavailable !== null}
                started={changed}
                size="small"
              />
            ),
          },
        ]}
      />
    </Panel>
  );
}

export function DoctorScreen({
  node,
  client,
}: {
  node: { props: PageNode["props"] };
  client: Client;
}) {
  const { PageHeading, Calm, Button } = ui;
  const { projectId } = nodeSchema.parse(node.props).props;
  const overview = useResource(client, "overview", undefined, overviewSchema);
  const project = overview.data?.find((item) => item.id === projectId);

  const content = () => {
    if (!overview.data)
      return overview.error ? null : (
        <p role="status" className="dd-empty">
          Loading projects…
        </p>
      );
    if (project)
      return (
        <Project
          key={project.id}
          client={client}
          project={project}
          changed={overview.reload}
        />
      );
    if (projectId)
      return (
        <Calm
          title="Project unavailable"
          text="This project is not in the dbt Doctor configuration any more."
          action={{
            label: "Back to dbt Doctor",
            onClick: () => client.navigate?.("dbt-doctor"),
          }}
        />
      );
    if (overview.data.length === 0)
      return (
        <Calm
          title="No projects yet"
          text="Add a connected dbt project, or list folders under plugins.dbt-doctor.config.projects in dsui.yaml."
        />
      );
    return (
      <ProjectList
        client={client}
        projects={overview.data}
        changed={overview.reload}
      />
    );
  };

  return (
    <div className="dd-screen">
      <style>{styles}</style>
      {!project && (
        <PageHeading
          art={iconUrl}
          title="dbt Doctor"
          subtitle="Health checks for dbt projects"
          actions={
            <AddProject
              client={client}
              added={(id) => {
                overview.reload();
                client.navigate?.(`projects/${id}`);
              }}
            />
          }
        />
      )}
      {overview.error && (
        <p role="alert" className="dd-error">
          {overview.error}{" "}
          <Button size="small" variant="secondary" onClick={overview.reload}>
            Retry
          </Button>
        </p>
      )}
      {content()}
    </div>
  );
}
