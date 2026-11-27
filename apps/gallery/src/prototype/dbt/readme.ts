/*
 * The project's overview page. A project that wrote none still has one in the
 * manifest: dbt's own welcome text, under `doc.dbt.__overview__`. Only a doc
 * block of the project's own package describes the project.
 */
export interface Readme {
  title: string;
  lead: string;
  rest: string;
}

export function readmeOf(
  overview: string | undefined,
  projectName: string,
): Readme {
  const parts = (overview ?? "")
    .trim()
    .split(/\n{2,}/)
    .filter(Boolean);
  // A title and a lead are used only when the author wrote them that way.
  const heading = parts[0]?.startsWith("# ") ? parts.shift() : undefined;
  const lead = parts[0] && !/^[#\-*`]/.test(parts[0]) ? parts.shift() : "";
  return {
    title: heading?.slice(2) ?? projectName,
    lead: lead ?? "",
    rest: parts.join("\n\n"),
  };
}
