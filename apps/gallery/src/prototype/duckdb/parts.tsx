export {
  ArtHeader as Header,
  FormDialog,
} from "../shared/record-parts";

export const runPath = (id: string) => `/queries/${id}`;
export const objectPath = (key: string) => `/catalog/${key}`;
export const sqlPath = (sql: string) => `/sql?sql=${encodeURIComponent(sql)}`;
