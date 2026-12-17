import buildDataPlatform from "./skills/build-data-platform.md" with {
  type: "text",
};
import compareServices from "./skills/compare-services.md" with {
  type: "text",
};
import dbt from "./skills/dbt.md" with { type: "text" };
import diagnoseHealth from "./skills/diagnose-health.md" with { type: "text" };
import inspectCatalog from "./skills/inspect-catalog.md" with { type: "text" };
import responseFormat from "./skills/response-format.md" with { type: "text" };

export const responseFormatInstructions = responseFormat;

const skills = [
  {
    id: "diagnose-health",
    title: "Diagnose service health",
    description:
      "Investigate failures, unavailable services, runs, logs, and events.",
    instructions: diagnoseHealth,
  },
  {
    id: "inspect-catalog",
    title: "Inspect a data catalog",
    description:
      "Explore databases, tables, columns, schemas, and bounded samples.",
    instructions: inspectCatalog,
  },
  {
    id: "compare-services",
    title: "Compare services",
    description: "Compare evidence across multiple services and plugins.",
    instructions: compareServices,
  },
  {
    id: "dbt",
    title: "Work on a dbt project",
    description:
      "Read before writing, changing, fixing or reviewing dbt models, tests or project settings.",
    instructions: dbt,
  },
  {
    id: "build-data-platform",
    title: "Build a data platform",
    description:
      "Plan and run a data platform project: from the business question and a server to verified data, backups and a handover.",
    instructions: buildDataPlatform,
  },
] as const;

export function listSkills() {
  return skills.map(({ id, title, description }) => ({
    id,
    title,
    description,
  }));
}

export function readSkill(id: string) {
  return skills.find((skill) => skill.id === id);
}
