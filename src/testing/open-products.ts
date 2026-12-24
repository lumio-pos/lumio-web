import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { http } from "msw";
import type {
  Category,
  CategoryCreate,
  CategoryInput,
  Item,
  ItemCreate,
  ItemInput,
  ModifierGroup,
  ModifierGroupCreate,
  ModifierGroupInput,
  Outlet,
  Session,
} from "../lib/api/generated/model/index.valibot.ts";
import { apiServer, fail, ok } from "./api-server.ts";
import { textOf } from "./open-home.tsx";
import { openPage } from "./open-page.tsx";
import {
  billSettings,
  categories,
  category,
  listOptionGroups,
  listProducts,
  optionGroup,
  optionGroups,
  outlets,
  product,
  products,
  replaceItem,
  replaceOptionGroup,
} from "./products.ts";
import { session } from "./session.ts";
import { staff } from "./staff.ts";

type Catalogue = {
  products?: Item[];
  categories?: Category[];
  optionGroups?: ModifierGroup[];
  outlets?: Outlet[];
  user?: Partial<Session>;
  /** Whether the person works in every outlet. */
  hasAllOutlets?: boolean;
  /** Whether the business has not paid, so that nobody can change anything. */
  isReadOnly?: boolean;
};

/**
 * Opens a page of the catalogue that the design draws, with the changes of the
 * test. It answers to an address and stores a write as the API does.
 */
export function openProducts(
  url: string,
  {
    products: firstProducts = products,
    categories: firstCategories = categories,
    optionGroups: firstGroups = optionGroups,
    outlets: allOutlets = outlets,
    user,
    hasAllOutlets = true,
    isReadOnly = false,
  }: Catalogue = {},
) {
  let stored = firstProducts;
  let storedCategories = firstCategories;
  let storedGroups = firstGroups;
  /** The bodies of the writes that were stored, oldest first. */
  const sent: (
    | ItemCreate
    | ItemInput
    | CategoryCreate
    | CategoryInput
    | ModifierGroupCreate
    | ModifierGroupInput
  )[] = [];
  /** Somebody else changes a product. */
  const changeElsewhere = (changed: Item) => {
    stored = stored.map((item) => (item.id === changed.id ? changed : item));
  };
  apiServer.use(
    http.get("/api/staff/:staffId", () => ok(staff({ hasAllOutlets }))),
    http.get("/api/outlets", () =>
      ok(allOutlets, { total: allOutlets.length }),
    ),
    http.get("/api/categories", () =>
      ok(storedCategories.toSorted(byPlace), {
        total: storedCategories.length,
      }),
    ),
    http.get("/api/categories/:categoryId", ({ params }) => {
      const found = storedCategories.find(({ id }) => id === params.categoryId);
      return found ? ok(found) : fail(404, "E-210004");
    }),
    http.post<never, CategoryCreate>("/api/categories", async ({ request }) => {
      const body = await request.json();
      sent.push(body);
      const created = category("99", body.name, body);
      storedCategories = [...storedCategories, created];
      return ok(created);
    }),
    http.put<{ categoryId: string }, CategoryInput>(
      "/api/categories/:categoryId",
      async ({ request, params }) => {
        const found = storedCategories.find(
          ({ id }) => id === params.categoryId,
        );
        if (!found) return fail(404, "E-210004");
        const body = await request.json();
        sent.push(body);
        const changed = { ...found, ...body };
        storedCategories = storedCategories.map((each) =>
          each.id === found.id ? changed : each,
        );
        return ok(changed);
      },
    ),
    http.get("/api/modifier-groups", ({ request }) => {
      const url = new URL(request.url);
      const { result, meta } = listOptionGroups(storedGroups, url);
      return ok(result, meta);
    }),
    http.get("/api/modifier-groups/:groupId", ({ params }) => {
      const found = storedGroups.find(({ id }) => id === params.groupId);
      return found ? ok(found) : fail(404, "E-210015");
    }),
    http.post<never, ModifierGroupCreate>(
      "/api/modifier-groups",
      async ({ request }) => {
        const body = await request.json();
        sent.push(body);
        const created = replaceOptionGroup(
          optionGroup("99", body.name, []),
          body,
        );
        storedGroups = [...storedGroups, created];
        return ok(created);
      },
    ),
    http.put<{ groupId: string }, ModifierGroupInput>(
      "/api/modifier-groups/:groupId",
      async ({ request, params }) => {
        const found = storedGroups.find(({ id }) => id === params.groupId);
        if (!found) return fail(404, "E-210015");
        const body = await request.json();
        sent.push(body);
        const changed = replaceOptionGroup(found, body);
        storedGroups = storedGroups.map((each) =>
          each.id === found.id ? changed : each,
        );
        return ok(changed);
      },
    ),
    http.get("/api/bill-settings", () => ok(billSettings())),
    http.get("/api/items", ({ request }) => {
      const { result, meta } = listProducts(stored, new URL(request.url));
      return ok(result, meta);
    }),
    http.get("/api/items/:itemId", ({ params }) => {
      const found = stored.find(({ id }) => id === params.itemId);
      return found ? ok(found) : fail(404, "E-210009");
    }),
    http.post<never, ItemCreate>("/api/items", async ({ request }) => {
      const body = await request.json();
      sent.push(body);
      const created = replaceItem(product("99", body.name), body);
      stored = [...stored, created];
      return ok(created);
    }),
    http.put<{ itemId: string }, ItemInput>(
      "/api/items/:itemId",
      async ({ request, params }) => {
        const found = stored.find(({ id }) => id === params.itemId);
        if (!found) return fail(404, "E-210009");
        const body = await request.json();
        sent.push(body);
        const changed = replaceItem(found, body);
        changeElsewhere(changed);
        return ok(changed);
      },
    ),
  );
  const page = openPage(url, {
    outletIds: allOutlets.map(({ id }) => id),
    subscriptionStatus: {
      ...session().subscriptionStatus,
      sellingAllowed: !isReadOnly,
    },
    ...user,
  });
  return { ...page, sent, changeElsewhere };
}

/** How the API lists the categories. */
function byPlace(one: Category, other: Category) {
  return one.sortOrder - other.sortOrder || one.name.localeCompare(other.name);
}

/** The texts of the rows without their menus, once the first row is there. */
export async function findRows() {
  const names = await screen.findAllByRole("rowheader");
  return names.map((name) =>
    [...(name.parentElement?.children ?? [])]
      .filter((cell) => !cell.querySelector("button"))
      .map(textOf),
  );
}

/** Opens the menu of a row and picks one of its actions. */
export async function pickAction(user: UserEvent, name: string, label: string) {
  await user.click(
    await screen.findByRole("button", { name: `Aksi untuk ${name}` }),
  );
  await user.click(screen.getByRole("menuitem", { name: label }));
}
