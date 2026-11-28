import "../shared/base.css";
import "./styles.css";
import { Art, type ArtName } from "../shared/art";
import { Nav, type NavGroup } from "../shared/sidenav";
import { executionById, patternByHash } from "./activity";
import { Access, Settings } from "./admin";
import { tableByKey } from "./catalog";
import { ClusterPage, ReplicaPage } from "./cluster";
import { Home } from "./home";
import { issues } from "./issues";
import { MutationPage } from "./mutation";
import { Operations } from "./operations";
import { mutations, replicas } from "./ops";
import { PatternPage, Queries, QueryPage } from "./queries";
import { SqlPage } from "./sql-page";
import { Storage } from "./storage";
import { TablePage } from "./table";
import { Tables } from "./tables";

function queriesPage(
  path: string,
  id: string,
  rest: string,
  query: URLSearchParams,
) {
  const pattern = id === "patterns" ? patternByHash.get(rest) : undefined;
  if (pattern) return <PatternPage key={rest} pattern={pattern} />;
  const item = executionById.get(id);
  return item ? (
    <QueryPage key={id} item={item} />
  ) : (
    <Queries key={path} query={query} />
  );
}

export function Page({ path }: { path: string }) {
  const [pathname = "/", search = ""] = path.split("?");
  const [, section, id = "", rest = ""] = pathname.split("/");
  const query = new URLSearchParams(search);
  if (section === "queries") return queriesPage(path, id, rest, query);
  if (section === "catalog") {
    const table = tableByKey.get(id);
    return table ? (
      <TablePage key={path} table={table} query={query} />
    ) : (
      <Tables key={path} query={query} />
    );
  }
  if (section === "operations") {
    const mutation = mutations.find((item) => item.id === rest);
    return mutation ? (
      <MutationPage key={rest} item={mutation} />
    ) : (
      <Operations />
    );
  }
  if (section === "cluster") {
    const replica = replicas.find((item) => item.table === rest);
    return replica ? (
      <ReplicaPage key={rest} item={replica} />
    ) : (
      <ClusterPage />
    );
  }
  if (section === "sql") return <SqlPage key={path} query={query} />;
  if (section === "storage") return <Storage />;
  if (section === "access") return <Access />;
  if (section === "settings") return <Settings />;
  return <Home />;
}

const art = (name: ArtName) => <Art name={name} size={28} />;
const navigation: NavGroup[] = [
  {
    items: [
      { label: "Overview", art: art("home"), path: "/" },
      { label: "Queries", art: art("performance"), path: "/queries" },
      // Every problem there is belongs to something in the catalog.
      {
        label: "Catalog",
        art: art("tables"),
        path: "/catalog",
        count: issues.length,
      },
      { label: "Operations", art: art("merges"), path: "/operations" },
      { label: "SQL", art: art("query"), path: "/sql" },
    ],
  },
  {
    group: "Server",
    items: [
      { label: "Cluster", art: art("lineage"), path: "/cluster" },
      { label: "Storage", art: art("storage"), path: "/storage" },
      { label: "Access", art: art("users"), path: "/access" },
      { label: "Settings", art: art("deployment"), path: "/settings" },
    ],
  },
];

export function SideNav({ path }: { path: string }) {
  return <Nav path={path} groups={navigation} />;
}
