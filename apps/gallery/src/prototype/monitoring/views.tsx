/* One page; the application's own sidebar stays. */
import "../shared/base.css";
import "../shared/records.css";
import "./styles.css";
import { Home } from "./home";

export const Page = () => <Home />;
export const SideNav = () => null;
