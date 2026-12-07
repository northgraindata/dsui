import type { PageNode } from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";
import { type ProjectOverview, projectOverviewSchema } from "../contract";
import { iconUrl } from "../logo";
import { AddProject } from "./add-project";
import { type Client, useResource } from "./client";
import { duration, State, when } from "./format";
import { ui } from "./host-ui";
import { ConnectorMark, MetricPage, TablePage } from "./insights";
import { Project } from "./project";
// biome-ignore lint/correctness/noUnusedImports: the classic JSX runtime reads React from scope
import { React } from "./react";
import { RunButton } from "./run-button";
import { SkillsBanner } from "./skills";
import { styles } from "./styles";

const nodeSchema = z.object({
  props: z.object({
    projectId: z.string().optional(),
    identifier: z.string().optional(),
    metric: z.string().optional(),
  }),
});
const overviewSchema = z.array(projectOverviewSchema);

export function DexScreen({
  node,
  client,
}: {
  node: { props: PageNode["props"] };
  client: Client;
}) {
  const { PageHeading, Calm, Button } = ui;
  const { projectId, identifier, metric } = nodeSchema.parse(node.props).props;
  const overview = useResource(client, "overview", undefined, overviewSchema);
  const project = overview.data?.find((item) => item.id === projectId);

  const content = () => {
    if (!overview.data)
      return overview.error ? null : (
        <p role="status" className="dx-empty">
          Loading projects…
        </p>
      );
    if (project && metric)
      return (
        <MetricPage
          client={client}
          projectId={project.id}
          name={metric}
          project={project}
        />
      );
    if (project && identifier)
      return (
        <TablePage
          client={client}
          projectId={project.id}
          identifier={identifier}
          project={project}
        />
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
          text="This project is not in the Dex configuration any more."
          action={{
            label: "Back to Dex projects",
            onClick: () => client.navigate?.("projects"),
          }}
        />
      );
    if (overview.data.length === 0)
      return (
        <Calm
          title="No projects yet"
          text="Add projects under plugins.dex.config.projects in dsui.yaml, then restart DSUI."
        />
      );
    return (
      <>
        <ProjectList
          client={client}
          projects={overview.data}
          started={overview.reload}
        />
        <SkillsBanner client={client} />
      </>
    );
  };

  return (
    <div className="dx-screen">
      <style>{styles}</style>
      {!project && (
        <PageHeading
          art={iconUrl}
          title="Dex"
          subtitle="Data checks"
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
        <p role="alert" className="dx-error">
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

function ProjectList({
  client,
  projects,
  started,
}: {
  client: Client;
  projects: readonly ProjectOverview[];
  started: () => void;
}) {
  const { Panel, RecordRows } = ui;
  return (
    <Panel title="Projects" flush>
      <RecordRows
        items={projects}
        keyOf={(item) => item.id}
        labelOf={(item) => item.name}
        onOpen={(item) => client.navigate?.(`projects/${item.id}`)}
        minWidth={640}
        columns={[
          {
            id: "name",
            header: "Project",
            width: "minmax(140px, 1fr)",
            cell: (item) => (
              <>
                {item.name}
                <span className="dx-sub">
                  {item.serviceName && (
                    <span className="dx-source-mark">
                      {item.serviceIcon && (
                        <img
                          src={item.serviceIcon}
                          alt=""
                          width={14}
                          height={14}
                        />
                      )}
                      Connected from {item.serviceName}
                      {"\u00a0·"}
                    </span>
                  )}
                  {item.unavailable ??
                    (item.nextRunAt
                      ? `Next run ${when(item.nextRunAt)}`
                      : "No scheduled runs")}
                </span>
              </>
            ),
          },
          {
            id: "result",
            header: "Result",
            width: "minmax(130px, 0.7fr)",
            cell: (item) => <State run={item.lastRun} />,
          },
          {
            id: "connector",
            header: "Connector",
            width: "110px",
            cell: (item) => <ConnectorMark name={item.connector} />,
          },
          {
            id: "last",
            header: "Last run",
            width: "minmax(160px, 1fr)",
            cell: (item) =>
              item.lastRun ? (
                <>
                  {when(item.lastRun.createdAt)}
                  <span className="dx-sub">
                    {item.lastRun.trigger} · {duration(item.lastRun)}
                  </span>
                </>
              ) : (
                <span className="dx-muted">No runs yet</span>
              ),
          },
          {
            id: "run",
            width: "230px",
            cell: (item) => (
              <RunButton
                client={client}
                projectId={item.id}
                latest={item.lastRun}
                started={started}
                size="small"
              />
            ),
          },
        ]}
      />
    </Panel>
  );
}
