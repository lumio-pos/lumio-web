import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, ok } from "../testing/api-server.ts";
import { getListRolesQueryKey } from "./api/generated/endpoints.ts";
import type { Role } from "./api/generated/model/index.valibot.ts";
import { createQueryClient } from "./query-client.ts";
import { allRolesQuery } from "./roles.ts";

const createdAt = "2026-12-01T02:00:00.000Z";
const role = (name: string): Role => ({
  id: name,
  name,
  isOwner: false,
  permissions: [],
  version: 1,
  createdAt,
  updatedAt: createdAt,
});

test("reads every role in the order they were made", async () => {
  const roles = [role("Owner"), role("Manager"), role("Cashier")];
  const asked: string[] = [];
  apiServer.use(
    http.get("/api/roles", ({ request }) => {
      asked.push(new URL(request.url).search);
      return ok(roles, { total: roles.length });
    }),
  );

  expect(await createQueryClient().fetchQuery(allRolesQuery)).toEqual({
    rows: roles,
    isComplete: true,
  });
  expect(asked).toEqual(["?page=1&pageSize=200&sort=createdAt"]);
});

test("does not share its place in the cache with a single page", () => {
  expect(allRolesQuery.queryKey).not.toEqual(getListRolesQueryKey());
});
