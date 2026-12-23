import { screen } from "@testing-library/react";
import { expect, test } from "vitest";
import type { Device } from "../../lib/api/generated/model/index.valibot.ts";
import {
  bintaro,
  denpasar,
  device,
  kemang,
  minutesAgo,
  now,
  outlets,
  sudirman,
} from "../../testing/home.ts";
import { renderPart } from "../../testing/render-part.tsx";
import { LastSync } from "./last-sync.tsx";
import type { HomeOutlet } from "./outlets.ts";

/** Renders what stands in the column for each of the outlets. */
function renderLastSync(rows: Device[], inView: HomeOutlet[] = [kemang]) {
  renderPart(
    <ul>
      {inView.map((outlet) => (
        <li key={outlet.id}>
          <LastSync
            devices={{ rows, isComplete: true }}
            outlet={outlet}
            now={now}
          />
        </li>
      ))}
    </ul>,
  );
  return screen.getAllByRole("listitem").map(({ textContent }) => textContent);
}

const hour = 60;
const day = 24 * hour;

test.each([
  [0, "Baru saja", "neutral"],
  [0.9, "Baru saja", "neutral"],
  // The till synced after the moment that the page goes by.
  [-3, "Baru saja", "neutral"],
  [1, "1 menit lalu", "neutral"],
  [59.9, "59 menit lalu", "neutral"],
  [hour, "1 jam lalu", "neutral"],
  [day - 1, "23 jam lalu", "neutral"],
  [day, "24 jam lalu", "warning"],
  [26 * hour, "26 jam lalu", "warning"],
  [2 * day - 1, "47 jam lalu", "warning"],
  [2 * day, "2 hari lalu", "warning"],
  [1234 * day, "1.234 hari lalu", "warning"],
])("a sync %d minutes ago reads %s, %s", (minutes, text, tone) => {
  renderLastSync([
    device(kemang, {
      enrolledAt: "2020-01-01T00:00:00.000Z",
      lastSyncAt: minutesAgo(minutes),
    }),
  ]);

  // Only the badge that warns has an icon.
  expect(screen.getByText(text).querySelectorAll("svg")).toHaveLength(
    tone === "warning" ? 1 : 0,
  );
});

test("goes by the till that waits the longest and is not revoked", () => {
  expect(
    renderLastSync([
      device(kemang, { name: "Kasir A", lastSyncAt: minutesAgo(2) }),
      device(kemang, { name: "Kasir B", lastSyncAt: minutesAgo(5) }),
      device(kemang, {
        name: "Kasir C",
        lastSyncAt: minutesAgo(9 * day),
        state: "revoked",
      }),
      device(sudirman, { lastSyncAt: minutesAgo(26 * hour) }),
    ]),
  ).toEqual(["5 menit lalu"]);
});

test("each outlet goes by its own tills", () => {
  expect(
    renderLastSync(
      [
        device(bintaro, { lastSyncAt: minutesAgo(2) }),
        device(denpasar, { lastSyncAt: minutesAgo(1) }),
        device(kemang, { state: "revoked" }),
        device(sudirman, { lastSyncAt: minutesAgo(26 * hour) }),
      ],
      outlets,
    ),
  ).toEqual(["2 menit lalu", "1 menit lalu", "Belum ada", "26 jam lalu"]);
});

test.each([
  ["never synced", { lastSyncAt: null }],
  [
    "was enrolled again and has not synced since",
    { lastSyncAt: minutesAgo(3 * day) },
  ],
])("says so when a till %s", (_case, changes) => {
  renderLastSync(
    [
      device(kemang, { enrolledAt: minutesAgo(hour), ...changes }),
      device(sudirman, { enrolledAt: minutesAgo(day), lastSyncAt: null }),
    ],
    [kemang, sudirman],
  );

  const [fresh, silent] = screen.getAllByText("Belum pernah");

  expect(fresh.querySelector("svg")).not.toBeInTheDocument();
  expect(silent.querySelector("svg")).toBeInTheDocument();
});

test.each([
  { name: "the list failed", devices: undefined },
  {
    name: "not every till was read",
    devices: { rows: [device(kemang)], isComplete: false },
  },
])("claims nothing when $name", ({ devices }) => {
  const { container } = renderPart(
    <LastSync devices={devices} outlet={kemang} now={now} />,
  );

  expect(container).toHaveTextContent(/^–$/);
});
