import {
  ArrowRightIcon,
  DeviceTabletIcon,
  type Icon,
  MoneyIcon,
  WarningCircleIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { Link, linkOptions, type LinkProps } from "@tanstack/react-router";
import { defineMessages, type IntlShape, useIntl } from "react-intl";
import { addDays } from "../../lib/business-date.ts";
import { formatRupiah } from "../../lib/format.ts";
import styles from "./attention-item.module.css";
import type { AttentionFinding } from "./attention.ts";
import { ageOf, waitsSince } from "./devices.ts";
import type { HomeOutlet } from "./outlets.ts";

const messages = defineMessages<{
  lowStock: { count: string };
  negativeStock: { count: string };
  lowIngredients: { count: string };
  negativeIngredients: { count: string };
  stockDetail: { item: string; outlet: string };
  silentForHours: { device: string; count: number };
  silentForDays: { device: string; count: number };
  silentDevices: { count: string };
  cashShort: { amount: string };
  cashOver: { amount: string };
  shiftDetail: { name: string; outlet: string };
  shiftWithoutName: { outlet: string };
  cashDifferences: { count: string };
  outlets: { count: string };
  outletAndOthers: { outlet: string; count: string };
}>({
  lowStock: {
    id: "home.attention.lowStock",
    defaultMessage: "{count} stok menipis",
  },
  negativeStock: {
    id: "home.attention.negativeStock",
    defaultMessage: "{count} stok minus",
  },
  lowIngredients: {
    id: "home.attention.lowIngredients",
    defaultMessage: "{count} bahan baku menipis",
  },
  negativeIngredients: {
    id: "home.attention.negativeIngredients",
    defaultMessage: "{count} bahan baku minus",
  },
  stockDetail: {
    id: "home.attention.stockDetail",
    defaultMessage: "{item} di {outlet}",
  },
  silentForHours: {
    id: "home.attention.silentForHours",
    defaultMessage: "{device} belum sinkron {count, number} jam",
  },
  silentForDays: {
    id: "home.attention.silentForDays",
    defaultMessage: "{device} belum sinkron {count, number} hari",
  },
  silentDevices: {
    id: "home.attention.silentDevices",
    defaultMessage: "{count} perangkat belum sinkron",
  },
  cashShort: {
    id: "home.attention.cashShort",
    defaultMessage: "Kas shift kurang {amount}",
  },
  cashOver: {
    id: "home.attention.cashOver",
    defaultMessage: "Kas shift lebih {amount}",
  },
  shiftDetail: {
    id: "home.attention.shiftDetail",
    defaultMessage: "Shift {name}, {outlet}",
  },
  shiftWithoutName: {
    id: "home.attention.shiftWithoutName",
    defaultMessage: "Shift di {outlet}",
  },
  cashDifferences: {
    id: "home.attention.cashDifferences",
    defaultMessage: "Selisih kas di {count} shift",
  },
  outlets: {
    id: "home.attention.outlets",
    defaultMessage: "{count} outlet",
  },
  outletAndOthers: {
    id: "home.attention.outletAndOthers",
    defaultMessage: "{outlet} dan {count} outlet lain",
  },
});

const looks: Record<
  AttentionFinding["kind"],
  { icon: Icon; tone: "warning" | "error" }
> = {
  lowStock: { icon: WarningIcon, tone: "warning" },
  negativeStock: { icon: WarningCircleIcon, tone: "error" },
  silentDevice: { icon: DeviceTabletIcon, tone: "warning" },
  cashDifference: { icon: MoneyIcon, tone: "warning" },
};

const ingredientMessages = {
  lowStock: messages.lowIngredients,
  negativeStock: messages.negativeIngredients,
};

type AttentionItemProps = {
  /** With at least one row. */
  finding: AttentionFinding;
  outlets: HomeOutlet[];
  now: Date;
  /** Whether the role may open the business days of an outlet. */
  canViewDays: boolean;
};

export function AttentionItem(props: AttentionItemProps) {
  const intl = useIntl();
  const { icon: KindIcon, tone } = looks[props.finding.kind];
  const { title, detail, target } = describe(intl, props);
  const content = (
    <>
      <KindIcon aria-hidden className={`${styles.icon} ${styles[tone]}`} />
      <div className={styles.text}>
        <div className="lumio-text-label">{title}</div>
        <div className={`lumio-text-caption ${styles.detail}`}>{detail}</div>
      </div>
    </>
  );
  return (
    <li className={styles.item}>
      {target ? (
        <Link
          {...target}
          // Firefox keeps :active, and so the pressed look, after a link is
          // dragged.
          draggable={false}
          className={`${styles.row} ${styles.link}`}
        >
          {content}
          <ArrowRightIcon aria-hidden className={styles.arrow} />
        </Link>
      ) : (
        <div className={styles.row}>{content}</div>
      )}
    </li>
  );
}

type Description = {
  title: string;
  detail: string;
  /** The page with the records of the row, when the role may open it. */
  target?: LinkProps;
};

function describe(
  intl: IntlShape,
  { finding, outlets, now, canViewDays }: AttentionItemProps,
): Description {
  const { rows, isComplete } = finding;
  const atLeast = (count: number) =>
    `${intl.formatNumber(count)}${isComplete ? "" : "+"}`;
  const count = atLeast(rows.length);
  const outletIds = new Set(rows.map(({ outletId }) => outletId));
  const { outletId } = rows[0];
  const firstOutlet = outlets.find(({ id }) => id === outletId);
  const outlet = firstOutlet?.name ?? "";
  // The rows that were not read can be from other outlets.
  const isOneOutlet =
    outletIds.size === 1 && (isComplete || outlets.length === 1);
  const where = isOneOutlet
    ? outlet
    : intl.formatMessage(messages.outlets, { count: atLeast(outletIds.size) });
  const isOne = rows.length === 1 && isComplete;
  // For a link that opens the first of the outlets, so the others are told too.
  const whereOpened =
    outletIds.size > 1
      ? intl.formatMessage(messages.outletAndOthers, {
          outlet,
          count: atLeast(outletIds.size - 1),
        })
      : where;

  switch (finding.kind) {
    case "lowStock":
    case "negativeStock": {
      const item = finding.rows[0].itemName;
      // A row that was not read can be a product.
      const areIngredients =
        isComplete && finding.rows.every(({ isIngredient }) => isIngredient);
      const texts = areIngredients ? ingredientMessages : messages;
      return {
        title: intl.formatMessage(texts[finding.kind], { count }),
        detail: isOne
          ? intl.formatMessage(messages.stockDetail, { item, outlet })
          : whereOpened,
        // Stok shows one outlet at a time.
        target: linkOptions({
          to: "/stock",
          search: {
            outletId,
            status: finding.kind === "lowStock" ? "low" : "negative",
          },
        }),
      };
    }
    case "silentDevice": {
      if (!isOne) {
        return {
          title: intl.formatMessage(messages.silentDevices, { count }),
          detail: where,
          target: linkOptions({
            to: "/devices",
            search: { outletId: isOneOutlet ? outletId : undefined },
          }),
        };
      }
      const [device] = finding.rows;
      const wait = ageOf(waitsSince(device), now);
      const message =
        wait.unit === "days" ? messages.silentForDays : messages.silentForHours;
      return {
        title: intl.formatMessage(message, {
          device: device.name,
          count: wait.count,
        }),
        detail: outlet,
        target: linkOptions({
          to: "/devices",
          search: { outletId, deviceId: device.id },
        }),
      };
    }
    case "cashDifference": {
      if (!isOne) {
        // One outlet at a time here too. The shifts are of its last two days.
        const target =
          canViewDays && firstOutlet
            ? linkOptions({
                to: "/reports/day-close",
                search: {
                  outletId,
                  from: addDays(firstOutlet.today, -1),
                  to: firstOutlet.today,
                },
              })
            : undefined;
        return {
          title: intl.formatMessage(messages.cashDifferences, { count }),
          detail: target ? whereOpened : where,
          target,
        };
      }
      const [{ id: shiftId, cashDifference, openedBy }] = finding.rows;
      const difference = cashDifference ?? 0;
      return {
        title: intl.formatMessage(
          difference < 0 ? messages.cashShort : messages.cashOver,
          { amount: formatRupiah(intl, Math.abs(difference)) },
        ),
        detail: openedBy.name
          ? intl.formatMessage(messages.shiftDetail, {
              name: openedBy.name,
              outlet,
            })
          : intl.formatMessage(messages.shiftWithoutName, { outlet }),
        target: linkOptions({
          to: "/reports/shifts/$shiftId",
          params: { shiftId },
        }),
      };
    }
  }
}
