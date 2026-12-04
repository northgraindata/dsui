/* The plugin has no sidebar of its own: the application's stays. */
import "../shared/base.css";
import "../shared/records.css";
import "./styles.css";
import { pageBySlug } from "./data";
import { List } from "./list";
import { PageView } from "./page";

export function Page({ path }: { path: string }) {
  const page = pageBySlug.get(path.split("/pages/")[1] ?? "");
  return page ? <PageView key={page.slug} page={page} /> : <List />;
}
export const SideNav = () => null;
