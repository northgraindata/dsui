import "../shared/base.css";
import "./styles.css";
import { Art, type ArtName } from "../shared/art";
import { Nav, type NavGroup } from "../shared/sidenav";
import { ArtifactPage, Artifacts } from "./artifacts";
import { artifactByName } from "./artifacts-data";
import { Catalog } from "./catalog";
import { Docs } from "./docs";
import { Home } from "./home";
import { Jobs } from "./jobs-page";
import { mode } from "./mode";
import { resourceByKey, testByKey } from "./project";
import { ResourcePage } from "./resource";
import { latest, runById } from "./runs";
import { RunPage, Runs } from "./runs-pages";
import { TestPage, Tests } from "./tests-pages";

export function Page({ path }: { path: string }) {
  const [pathname = "/", search = ""] = path.split("?");
  const [, section, id = ""] = pathname.split("/");
  const query = new URLSearchParams(search);
  // The same page with another filter starts afresh.
  if (section === "catalog") {
    const item = resourceByKey.get(id);
    return item ? (
      <ResourcePage key={path} item={item} query={query} />
    ) : (
      <Catalog key={path} query={query} />
    );
  }
  if (section === "tests") {
    const test = testByKey.get(id);
    return test ? (
      <TestPage key={id} test={test} />
    ) : (
      <Tests key={path} query={query} />
    );
  }
  if (section === "runs") {
    const run = runById.get(id);
    return run ? (
      <RunPage key={id} run={run} />
    ) : (
      <Runs key={path} query={query} />
    );
  }
  if (section === "jobs" && mode === "cloud") return <Jobs />;
  if (section === "docs") return <Docs key={id} id={id} />;
  if (section === "artifacts") {
    const item = artifactByName.get(id);
    return item && item.state !== "missing" ? (
      <ArtifactPage key={id} item={item} />
    ) : (
      <Artifacts />
    );
  }
  return <Home />;
}

const art = (name: ArtName) => <Art name={name} size={28} />;
const failing = (test: boolean) =>
  [...latest.entries()].filter(
    ([key, { result }]) =>
      testByKey.has(key) === test &&
      (result.status === "error" || result.status === "fail"),
  ).length;

const navigation: NavGroup[] = [
  {
    items: [
      { label: "Overview", art: art("home"), path: "/" },
      {
        label: "Catalog",
        art: art("assets"),
        path: "/catalog",
        count: failing(false),
      },
      {
        label: "Tests",
        art: art("checks"),
        path: "/tests",
        count: failing(true),
      },
      { label: "Runs", art: art("runs"), path: "/runs" },
      ...(mode === "cloud"
        ? [{ label: "Jobs", art: art("jobs"), path: "/jobs" }]
        : []),
    ],
  },
  {
    group: "Project",
    items: [
      { label: "Docs", art: art("docs"), path: "/docs" },
      { label: "Artifacts", art: art("artifacts"), path: "/artifacts" },
    ],
  },
];

export function SideNav({ path }: { path: string }) {
  return <Nav path={path} groups={navigation} />;
}
