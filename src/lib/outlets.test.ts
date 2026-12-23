import { http } from "msw";
import { expect, test } from "vitest";
import { apiServer, fail, ok } from "../testing/api-server.ts";
import { outlet } from "../testing/outlets.ts";
import { session } from "../testing/session.ts";
import type { Outlet } from "./api/generated/model/index.valibot.ts";
import { outletsQuery } from "./outlets.ts";
import { createQueryClient } from "./query-client.ts";

/** Answers with one page of the outlets and keeps what each request asked. */
function answerOutlets(outlets: Outlet[]) {
  const asked: Record<string, string>[] = [];
  apiServer.use(
    http.get("/api/outlets", ({ request }) => {
      const params = Object.fromEntries(new URL(request.url).searchParams);
      asked.push(params);
      const pageSize = Number(params.pageSize);
      const start = (Number(params.page) - 1) * pageSize;
      return ok(outlets.slice(start, start + pageSize), {
        total: outlets.length,
      });
    }),
  );
  return asked;
}

const query = outletsQuery(session());

const manyOutlets = (count: number) =>
  Array.from({ length: count }, (_, index) => outlet(`outlet-${index}`));

test("reads the outlets page after page, the archived ones too", async () => {
  const outlets = [...manyOutlets(400), outlet("tutup", { isActive: false })];
  const asked = answerOutlets(outlets);

  expect(await createQueryClient().fetchQuery(query)).toEqual(outlets);
  expect(asked).toEqual([
    { page: "1", pageSize: "200" },
    { page: "2", pageSize: "200" },
    { page: "3", pageSize: "200" },
  ]);
});

test.each([0, 1, 200])("reads %i outlets with one request", async (count) => {
  const asked = answerOutlets(manyOutlets(count));

  expect(await createQueryClient().fetchQuery(query)).toHaveLength(count);
  expect(asked).toHaveLength(1);
});

test("a page that fails leaves no half list", async () => {
  answerOutlets(manyOutlets(201));
  apiServer.use(
    http.get("/api/outlets", ({ request }) =>
      request.url.includes("page=2") ? fail(403, "E-110011") : undefined,
    ),
  );
  const queryClient = createQueryClient();

  await expect(queryClient.fetchQuery(query)).rejects.toThrow("403");
  expect(queryClient.getQueryData(query.queryKey)).toBeUndefined();
});
