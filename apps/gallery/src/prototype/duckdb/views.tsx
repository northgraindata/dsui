import "../shared/base.css";
import "./styles.css";
import { Art, type ArtName } from "../shared/art";
import { Nav, type NavGroup } from "../shared/sidenav";
import { runById } from "./activity";
import { Catalog } from "./catalog";
import { itemByKey } from "./catalog-data";
import { Extensions } from "./extensions";
import { Home } from "./home";
import { ObjectPage } from "./object";
import { Queries, RunPage } from "./queries";
import { Settings } from "./settings";
import { SqlPage } from "./sql-page";
import { Storage } from "./storage";

export function Page({ path }: { path: string }) {
  const [pathname = "/", search = ""] = path.split("?");
  const [, section, id = ""] = pathname.split("/");
  const query = new URLSearchParams(search);
  if (section === "queries") {
    const run = runById.get(id);
    return run ? (
      <RunPage key={id} item={run} />
    ) : (
      <Queries key={path} query={query} />
    );
  }
  if (section === "catalog") {
    const item = itemByKey.get(id);
    return item ? (
      <ObjectPage key={path} item={item} />
    ) : (
      <Catalog key={path} query={query} />
    );
  }
  if (section === "sql") return <SqlPage key={path} query={query} />;
  if (section === "storage") return <Storage />;
  if (section === "extensions") return <Extensions />;
  if (section === "settings") return <Settings />;
  return <Home />;
}

const art = (name: ArtName) => <Art name={name} size={28} />;

const navigation: NavGroup[] = [
  {
    items: [
      { label: "Overview", art: art("home"), path: "/" },
      { label: "Queries", art: art("performance"), path: "/queries" },
      { label: "Catalog", art: art("tables"), path: "/catalog" },
      { label: "SQL", art: art("query"), path: "/sql" },
    ],
  },
  {
    group: "Instance",
    items: [
      { label: "Storage", art: art("storage"), path: "/storage" },
      { label: "Extensions", art: art("artifacts"), path: "/extensions" },
      { label: "Settings", art: art("deployment"), path: "/settings" },
    ],
  },
];

export function SideNav({ path }: { path: string }) {
  return <Nav path={path} groups={navigation} />;
}
