/* Who may sign in and what each role may do. */
import { useState } from "react";
import {
  Choice,
  Empty,
  Search,
  Toolbar,
  usePages,
  useRemembered,
} from "../shared/list";
import { type Field, RecordTable } from "../shared/record-table";
import { Pill } from "../shared/records";
import { stamp } from "../shared/time";
import { Panel, Tabs } from "../shared/ui";
import { roles, type User, users } from "./account-data";
import { Header } from "./parts";

const userFields: Field<User>[] = [
  {
    id: "name",
    header: "User",
    width: "minmax(180px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>{item.kind}</small>
      </span>
    ),
  },
  {
    id: "role",
    header: "Default role",
    width: "160px",
    cell: (item) => item.role,
  },
  {
    id: "mfa",
    header: "MFA",
    width: "100px",
    cell: (item) => (item.mfa ? "Enrolled" : "Not enrolled"),
  },
  {
    id: "login",
    header: "Last sign-in",
    width: "130px",
    cell: (item) => (item.lastLogin ? stamp(item.lastLogin) : "Never"),
  },
  {
    id: "state",
    header: "State",
    width: "100px",
    cell: (item) => (
      <Pill
        tone={item.disabled ? "none" : "success"}
        label={item.disabled ? "Disabled" : "Enabled"}
      />
    ),
  },
];

function Users() {
  const [filters, setFilters] = useRemembered("sf:users", {
    text: "",
    role: "",
    kind: "",
  });
  const rows = users.filter(
    (item) =>
      (!filters.role || item.role === filters.role) &&
      (!filters.kind || item.kind === filters.kind) &&
      item.name.toLowerCase().includes(filters.text.toLowerCase()),
  );
  const { visible, pager } = usePages(
    "sf:users",
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Toolbar>
        <Search
          label="Search users"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Any role"
          value={filters.role}
          options={roles.map((role) => role.name)}
          onChange={(role) => setFilters({ ...filters, role })}
        />
        <Choice
          all="People and services"
          value={filters.kind}
          options={["Person", "Service"]}
          onChange={(kind) => setFilters({ ...filters, kind })}
        />
      </Toolbar>
      <Panel flush>
        <RecordTable
          className="sf-users"
          items={visible}
          fields={userFields}
          keyOf={(item) => item.name}
          minWidth={720}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => setFilters({ text: "", role: "", kind: "" })}
          />
        )}
      </Panel>
    </>
  );
}

const roleFields: Field<(typeof roles)[number]>[] = [
  {
    id: "name",
    header: "Role",
    width: "minmax(180px, 0.7fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        {item.comment ? <small>{item.comment}</small> : null}
      </span>
    ),
  },
  {
    id: "grants",
    header: "Grants",
    width: "minmax(260px, 1.3fr)",
    cell: (item) => (
      <span className="rx-two">
        {item.grants.map((grant) => (
          <code key={grant}>{grant}</code>
        ))}
      </span>
    ),
  },
  {
    id: "users",
    header: "Default role of",
    width: "minmax(160px, 1fr)",
    cell: (item) => (
      <span className="rx-engine">
        {users
          .filter((user) => user.role === item.name)
          .map((user) => user.name)
          .join(", ") || "No one"}
      </span>
    ),
  },
];

export function Governance() {
  const [tab, setTab] = useState("Users");
  return (
    <>
      <Header art="users" title="Governance" />
      <Tabs tabs={["Users", "Roles"]} value={tab} onChange={setTab} />
      {tab === "Users" ? (
        <Users />
      ) : (
        <Panel flush>
          <RecordTable
            className="sf-roles"
            items={roles}
            fields={roleFields}
            keyOf={(item) => item.name}
            minWidth={700}
          />
        </Panel>
      )}
    </>
  );
}
