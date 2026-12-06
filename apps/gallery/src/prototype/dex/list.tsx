/* Every Dex project, and the switch for its AI chat skills. */

import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { iconUrl } from "../../../../../packages/plugin-dex/src/logo";
import { Technology } from "../shared/brands/connectors";
import { Glyph } from "../shared/glyphs";
import { RecordTable } from "../shared/record-table";
import { stamp } from "../shared/time";
import { Act, Header, Panel } from "../shared/ui";
import {
  chatState,
  coverage,
  openIncidents,
  type Project,
  projectPath,
  projects,
} from "./data";
import { ProjectDialog } from "./dialogs";
import { RunStrip, State } from "./parts";
import { SkillsBanner } from "./skills";

export function List() {
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Header
        art={
          <img className="ax-art" src={iconUrl} width={52} height={52} alt="" />
        }
        title="Dex"
        subtitle="Checks that your data still matches what you declared."
        actions={
          <>
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <Glyph name="plus" />
              Add project
            </Button>
            <Act
              icon="play"
              label="Check all"
              title="Check all projects?"
              description="Runs verify, check and reconcile in each project, one after another."
              variant="default"
            />
          </>
        }
      />
      <Panel title="Projects" flush>
        <RecordTable<Project>
          items={projects}
          keyOf={(project) => project.id}
          to={(project) => projectPath(project.id)}
          label={(project) => project.name}
          minWidth={900}
          fields={[
            {
              id: "project",
              header: "Project",
              width: "minmax(200px, 1fr)",
              cell: (project) => (
                <span className="rx-two">
                  <strong>{project.name}</strong>
                </span>
              ),
            },
            {
              id: "connector",
              header: "Connector",
              width: "90px",
              cell: (project) => <Technology name={project.connector} />,
            },
            {
              id: "result",
              header: "Result",
              width: "150px",
              cell: (project) => <State status={project.status} />,
            },
            {
              id: "history",
              header: "Recent runs",
              width: "minmax(180px, 0.8fr)",
              cell: (project) => (
                <RunStrip runs={project.runs} label={project.name} />
              ),
            },
            {
              id: "coverage",
              header: "Tested",
              width: "90px",
              cell: (project) => `${coverage(project)}%`,
            },
            {
              id: "incidents",
              header: "Incidents",
              width: "90px",
              cell: (project) => openIncidents(project).length || "-",
            },
            {
              id: "next",
              header: "Next run",
              width: "130px",
              cell: (project) =>
                project.nextRunAt ? stamp(project.nextRunAt) : "-",
            },
          ]}
        />
      </Panel>
      <SkillsBanner chat={chatState()} />
      {adding ? <ProjectDialog onClose={() => setAdding(false)} /> : null}
    </>
  );
}
