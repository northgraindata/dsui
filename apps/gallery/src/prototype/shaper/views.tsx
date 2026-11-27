import "../shared/base.css";
import "./styles.css";
import { Art, type ArtName } from "../shared/art";
import { Nav, type NavGroup } from "../shared/sidenav";
import { hasUser } from "./access";
import { Keys, Users } from "./admin";
import { DashboardPage, NewDashboard } from "./dashboard";
import { Dashboards } from "./dashboards";
import { dashboardById, failingTasks, taskById } from "./data";
import { Home } from "./home";
import { SqlPage } from "./sql-page";
import { NewTask, TaskPage, Tasks } from "./tasks-pages";

export function Page({ path }: { path: string }) {
  const [pathname = "/", search = ""] = path.split("?");
  const [, section, id = ""] = pathname.split("/");
  const query = new URLSearchParams(search);
  if (section === "dashboards") {
    if (id === "new") return <NewDashboard key={path} query={query} />;
    const item = dashboardById.get(id);
    return item ? (
      <DashboardPage key={path} item={item} query={query} />
    ) : (
      <Dashboards key={path} query={query} />
    );
  }
  if (section === "tasks") {
    if (id === "new") return <NewTask />;
    const task = taskById.get(id);
    return task ? (
      <TaskPage key={id} task={task} />
    ) : (
      <Tasks key={path} query={query} />
    );
  }
  if (section === "query") return <SqlPage />;
  if (section === "users" && hasUser) return <Users />;
  if (section === "keys" && hasUser) return <Keys />;
  return <Home />;
}

const art = (name: ArtName) => <Art name={name} size={28} />;

const navigation: NavGroup[] = [
  {
    items: [
      { label: "Overview", art: art("home"), path: "/" },
      { label: "Dashboards", art: art("dashboards"), path: "/dashboards" },
      {
        label: "Tasks",
        art: art("jobs"),
        path: "/tasks",
        count: failingTasks.length,
      },
      { label: "SQL", art: art("query"), path: "/query" },
    ],
  },
  ...(hasUser
    ? [
        {
          group: "Admin",
          items: [
            { label: "Users", art: art("users"), path: "/users" },
            { label: "API keys", art: art("keys"), path: "/keys" },
          ],
        },
      ]
    : []),
];

export function SideNav({ path }: { path: string }) {
  return <Nav path={path} groups={navigation} />;
}
