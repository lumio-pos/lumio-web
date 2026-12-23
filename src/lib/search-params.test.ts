import { defaultParseSearch } from "@tanstack/react-router";
import * as v from "valibot";
import { expect, test } from "vitest";
import { choiceParam, idParam, pageParam, textParam } from "./search-params.ts";

const Search = v.object({
  staffId: idParam,
  page: pageParam,
  search: textParam,
  status: choiceParam("active", "archived"),
});

const id = "0196a3f0-7b3c-7d2e-9c1a-5e4f6a7b8c9d";

test.each([
  { address: `?staffId=${id}`, read: { staffId: id } },
  { address: `?staffId=${id.toUpperCase()}`, read: { staffId: id } },
  { address: "?staffId=rina", read: {} },
  { address: "?page=2", read: { page: 2 } },
  { address: "?page=1", read: {} },
  { address: "?page=-2", read: {} },
  { address: "?page=2.5", read: {} },
  { address: "?page=dua", read: {} },
  { address: "?page=1e300", read: {} },
  { address: "?search=es+kopi", read: { search: "es kopi" } },
  { address: "?search=%20es%20", read: { search: "es" } },
  { address: "?search=8991234567890", read: { search: "8991234567890" } },
  { address: "?search=%2208991234%22", read: { search: "08991234" } },
  {
    address: `?search=${encodeURIComponent("🍵".repeat(121))}`,
    read: { search: "🍵".repeat(120) },
  },
  { address: "?search=%20", read: {} },
  { address: "?search=a&search=b", read: {} },
  { address: "?status=archived", read: { status: "archived" } },
  { address: "?status=closed", read: {} },
  {
    address: "?page=dua&status=active&utm_source=email",
    read: { status: "active" },
  },
])("reads $read from $address", ({ address, read }) => {
  expect(v.parse(Search, defaultParseSearch(address))).toEqual(read);
});
