import { expect, test } from "vitest";
import { type LogFilters, toParams } from "./log-query.ts";

const id = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c9d";

test.each<[string, LogFilters, object]>([
  ["nothing", {}, {}],
  [
    "whole days in the zone",
    { from: "2026-12-19", to: "2026-12-20" },
    { from: "2026-12-18T16:00:00.000Z", to: "2026-12-20T16:00:00.000Z" },
  ],
  ["a range that is not complete", { from: "2026-12-19" }, {}],
  [
    "a range that ends before it starts",
    { from: "2026-12-20", to: "2026-12-19" },
    {},
  ],
  ["a person", { staffId: id }, { actorStaffId: id }],
  ["a tablet", { deviceId: id }, { actorDeviceId: id }],
  // Both at once would only find what the person did on that tablet.
  [
    "a person and a tablet",
    { staffId: id, deviceId: id },
    { actorStaffId: id },
  ],
  [
    "data with several activities",
    { entityType: "role" },
    { entityType: "role" },
  ],
  [
    "data with one activity",
    { entityType: "waste_entry" },
    { action: "waste_entry.create" },
  ],
  ["an activity", { action: "role.update" }, { action: "role.update" }],
  [
    "all but the sales",
    { excludeAction: "sale.create" },
    { excludeAction: "sale.create" },
  ],
  [
    "data without sales, which leaves none out",
    { entityType: "staff", excludeAction: "sale.create" },
    { entityType: "staff" },
  ],
  [
    "the sales, also when they should be left out",
    { action: "sale.create", excludeAction: "sale.create" },
    { action: "sale.create" },
  ],
  ["one record", { entityType: "item", entityId: id }, { entityId: id }],
  [
    "an activity of one record",
    { action: "item.update", entityId: id },
    { action: "item.update", entityId: id },
  ],
])("asks for %s", (_, filters, params) => {
  expect(toParams(filters, "Asia/Makassar")).toEqual(params);
});
