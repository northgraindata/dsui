import "../shared/base.css";
import "./styles.css";
import { Art, type ArtName } from "../shared/art";
import { Nav, type NavGroup } from "../shared/sidenav";
import { Compute, Cost, Settings, WarehousePage } from "./account";
import { Catalog } from "./catalog";
import { itemByKey } from "./catalog-data";
import { queryById, warehouseByName } from "./data";
import { Governance } from "./governance";
import { Home } from "./home";
import { Ingestion } from "./ingestion";
import { issues } from "./issues";
import { ObjectPage } from "./object";
import { taskByKey } from "./pipeline-data";
import { Queries, QueryPage } from "./queries";
import { SqlPage } from "./sql-page";
import { TaskPage } from "./task-page";
import { Transformation } from "./transformation";

function detail(section: string, id: string, query: URLSearchParams) {
  const run = section === "queries" ? queryById.get(id) : undefined;
  if (run) return <QueryPage key={id} item={run} />;
  const object = section === "catalog" ? itemByKey.get(id) : undefined;
  if (object) return <ObjectPage key={id} item={object} query={query} />;
  const task = section === "transformation" ? taskByKey.get(id) : undefined;
  if (task) return <TaskPage key={id} item={task} />;
  const warehouse = section === "compute" ? warehouseByName.get(id) : undefined;
  return warehouse ? <WarehousePage key={id} item={warehouse} /> : undefined;
}

const lists: Record<string, () => React.JSX.Element> = {
  compute: Compute,
  cost: Cost,
  governance: Governance,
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
  if (section === "ingestion") return <Ingestion key={path} query={query} />;
  if (section === "transformation")
    return <Transformation key={path} query={query} />;
  const List = lists[section];
  return List ? <List /> : <Home />;
}

const art = (name: ArtName) => <Art name={name} size={28} />;
const counted = (page: string) =>
  issues.filter((issue) => issue.page === page).length;

const entry = (label: string, icon: ArtName, path: string, page?: string) => ({
  label,
  art: art(icon),
  path,
  count: page ? counted(page) : undefined,
});

const navigation: NavGroup[] = [
  {
    items: [
      entry("Overview", "home", "/"),
      entry("Queries", "performance", "/queries"),
      entry("Catalog", "tables", "/catalog", "catalog"),
      entry("Ingestion", "artifacts", "/ingestion", "ingestion"),
      entry("Transformation", "lineage", "/transformation", "transformation"),
      entry("SQL", "query", "/sql"),
    ],
  },
  {
    group: "Account",
    items: [
      entry("Compute", "automation", "/compute", "compute"),
      entry("Cost & usage", "partitions", "/cost", "cost"),
      entry("Governance", "users", "/governance"),
      entry("Settings", "deployment", "/settings"),
    ],
  },
];

export function SideNav({ path }: { path: string }) {
  return <Nav path={path} groups={navigation} />;
}
