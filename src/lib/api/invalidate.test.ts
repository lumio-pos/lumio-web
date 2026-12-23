import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { expect, onTestFinished, test, vi } from "vitest";
import {
  getGetOutletBillSettingsQueryKey,
  getGetStaffQueryKey,
  getListOutletsQueryKey,
  getListStaffQueryKey,
  getListStockAlertsQueryKey,
} from "./generated/endpoints.ts";
import { invalidateReads } from "./invalidate.ts";

const firstPage = getListStaffQueryKey({ page: 1 });
const allStaff = [...getListStaffQueryKey(), "all", ["kemang"]];
const oneProfile = getGetStaffQueryKey("rina");
const outlets = getListOutletsQueryKey();
const settingsOfOutlet = getGetOutletBillSettingsQueryKey("kemang");
const alerts = getListStockAlertsQueryKey();
const everything = [
  firstPage,
  allStaff,
  oneProfile,
  outlets,
  settingsOfOutlet,
  alerts,
  // Starts with the same letters, but stands at another address.
  ["/api/staffing"],
];

test.each([
  {
    name: "the lists and every record",
    paths: ["/api/staff"],
    reached: [firstPage, allStaff, oneProfile],
  },
  {
    name: "what belongs to one outlet",
    paths: ["/api/outlets"],
    reached: [outlets, settingsOfOutlet],
  },
  {
    name: "several addresses at once",
    paths: ["/api/stock-alerts", "/api/staff/rina"],
    reached: [oneProfile, alerts],
  },
])("reaches $name", async ({ paths, reached }) => {
  const client = new QueryClient();
  for (const key of everything) client.setQueryData(key, "answer");

  await invalidateReads(client, ...paths);

  expect(
    everything.filter((key) => client.getQueryState(key)?.isInvalidated),
  ).toEqual(reached);
});

test("reads at once what is on the screen", async () => {
  const client = new QueryClient();
  const queryFn = vi.fn(() => Promise.resolve("answer"));
  const observer = new QueryObserver(client, {
    queryKey: oneProfile,
    queryFn,
    staleTime: Infinity,
  });
  onTestFinished(observer.subscribe(() => {}));
  await vi.waitFor(() =>
    expect(observer.getCurrentResult().data).toBe("answer"),
  );

  await invalidateReads(client, "/api/staff");

  expect(queryFn).toHaveBeenCalledTimes(2);
});
