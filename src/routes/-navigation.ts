import type { SidebarItem } from "../components/layout/sidebar.tsx";
import type {
  Permission,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";

export type NavigationItem = SidebarItem & {
  /** Its place in the sidebar. */
  position: number;
  /** The role needs all of them. */
  permissions: Permission[];
  /** And at least one of these, when there are any. */
  anyOf?: Permission[];
};

// One file for each page, so that pages built side by side do not meet in one
// list.
const files = import.meta.glob<NavigationItem>("./-navigation/*.ts", {
  eager: true,
  import: "item",
});

/** The pages of the sidebar in its order. */
export const navigation = Object.values(files).sort(
  (a, b) => a.position - b.position,
);

/** Whether the role may open the page. The API checks every request by itself. */
export function canOpen(
  { permissions, anyOf }: NavigationItem,
  session: Session,
): boolean {
  const has = (permission: Permission) =>
    session.permissions.includes(permission);
  return permissions.every(has) && (!anyOf || anyOf.some(has));
}

/** The page of an address. The addresses below its own belong to it too. */
export function pageAt(pathname: string): NavigationItem | undefined {
  return navigation.find(
    ({ to }) =>
      pathname === to || (to !== "/" && pathname.startsWith(`${to}/`)),
  );
}
