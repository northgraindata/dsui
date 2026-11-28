import "../shared/base.css";
import "./styles.css";
import { Art, type ArtName } from "../shared/art";
import { Nav, type NavGroup } from "../shared/sidenav";
import { sessionByPid, statementById } from "./activity";
import { Access, Extensions, Replication, Settings, Storage } from "./admin";
import { Catalog } from "./catalog";
import { itemByKey } from "./catalog-data";
import { Home } from "./home";
import { issues } from "./issues";
import { ObjectPage } from "./object";
import { Queries, SessionPage, StatementPage } from "./queries";
import { SqlPage } from "./sql-page";

function queriesPage(
  path: string,
  id: string,
  rest: string,
  query: URLSearchParams,
) {
  const session =
    id === "sessions" ? sessionByPid.get(Number(rest)) : undefined;
  if (session) return <SessionPage key={rest} item={session} />;
  const statement = id === "statements" ? statementById.get(rest) : undefined;
  if (statement) return <StatementPage key={rest} item={statement} />;
  return <Queries key={path} query={query} />;
}

const serverPages: Record<string, () => React.JSX.Element> = {
  replication: Replication,
  storage: Storage,
  access: Access,
  extensions: Extensions,
  settings: Settings,
};

export function Page({ path }: { path: string }) {
  const [pathname = "/", search = ""] = path.split("?");
  const [, section = "", id = "", rest = ""] = pathname.split("/");
  const query = new URLSearchParams(search);
  if (section === "queries") return queriesPage(path, id, rest, query);
  if (section === "catalog") {
    const item = itemByKey.get(id);
    return item ? (
      <ObjectPage key={path} item={item} query={query} />
    ) : (
      <Catalog key={path} query={query} />
    );
  }
  if (section === "sql") return <SqlPage key={path} query={query} />;
  const Server = serverPages[section];
  return Server ? <Server /> : <Home />;
}

const art = (name: ArtName) => <Art name={name} size={28} />;
const counted = (page: string) =>
  issues.filter((issue) => issue.page === page).length;

const navigation: NavGroup[] = [
  {
    items: [
      { label: "Overview", art: art("home"), path: "/" },
      {
        label: "Queries",
        art: art("performance"),
        path: "/queries",
        count: counted("queries"),
      },
      {
        label: "Catalog",
        art: art("tables"),
        path: "/catalog",
        count: counted("catalog"),
      },
      { label: "SQL", art: art("query"), path: "/sql" },
    ],
  },
  {
    group: "Server",
    items: [
      {
        label: "Replication",
        art: art("lineage"),
        path: "/replication",
        count: counted("replication"),
      },
      { label: "Storage", art: art("storage"), path: "/storage" },
      { label: "Access", art: art("users"), path: "/access" },
      { label: "Extensions", art: art("artifacts"), path: "/extensions" },
      { label: "Settings", art: art("deployment"), path: "/settings" },
    ],
  },
];

export function SideNav({ path }: { path: string }) {
  return <Nav path={path} groups={navigation} />;
}
