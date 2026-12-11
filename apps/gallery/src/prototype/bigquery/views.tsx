import "../shared/base.css";
import "./styles.css";
import { Art, type ArtName } from "../shared/art";
import { Nav, type NavGroup } from "../shared/sidenav";
import { Cost, Settings } from "./account";
import { Catalog } from "./catalog";
import { itemByKey } from "./catalog-data";
import { jobById } from "./data";
import { Home } from "./home";
import { ObjectPage } from "./object";
import { configById, issues } from "./pipeline-data";
import { ConfigPage, Pipelines } from "./pipelines";
import { Queries, QueryPage } from "./queries";
import { SqlPage } from "./sql-page";

function detail(section: string, id: string, query: URLSearchParams) {
  const job = section === "queries" ? jobById.get(id) : undefined;
  if (job) return <QueryPage key={id} item={job} />;
  const object = section === "catalog" ? itemByKey.get(id) : undefined;
  if (object) return <ObjectPage key={id} item={object} query={query} />;
  const config = section === "pipelines" ? configById.get(id) : undefined;
  return config ? <ConfigPage key={id} item={config} /> : undefined;
}

const lists: Record<string, () => React.JSX.Element> = {
  cost: Cost,
  settings: Settings,
};

export function Page({ path }: { path: string }) {
  const [pathname = "/", search = ""] = path.split("?");
  const [, section = "", id = ""] = pathname.split("/");
  const query = new URLSearchParams(search);
  const found = detail(section, id, query);
  if (found) return found;
  if (section === "queries") return <Queries key={path} query={query} />;
  if (section === "catalog") return <Catalog key={path} query={query} />;
  if (section === "sql") return <SqlPage key={path} query={query} />;
  if (section === "pipelines") return <Pipelines key={path} query={query} />;
  const List = lists[section];
  return List ? <List /> : <Home />;
}

const art = (name: ArtName) => <Art name={name} size={28} />;

const entry = (label: string, icon: ArtName, path: string) => ({
  label,
  art: art(icon),
  path,
  count:
    issues.filter((issue) => `/${issue.page}` === path).length || undefined,
});

const navigation: NavGroup[] = [
  {
    items: [
      entry("Overview", "home", "/"),
      entry("Queries", "performance", "/queries"),
      entry("Catalog", "tables", "/catalog"),
      entry("Pipelines", "lineage", "/pipelines"),
      entry("SQL", "query", "/sql"),
    ],
  },
  {
    group: "Project",
    items: [
      entry("Cost & usage", "partitions", "/cost"),
      entry("Settings", "deployment", "/settings"),
    ],
  },
];

export function SideNav({ path }: { path: string }) {
  return <Nav path={path} groups={navigation} />;
}
