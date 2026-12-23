import type { CSSProperties } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import {
  formatCompactRupiah,
  formatDay,
  formatRupiah,
  formatShortDay,
} from "../../lib/format.ts";
import styles from "./sales-chart.module.css";

const messages = defineMessages({
  today: { id: "home.salesChart.today", defaultMessage: "Hari ini" },
});
const barMessage = defineMessage<{ day: string; amount: string }>({
  id: "home.salesChart.bar",
  defaultMessage: "{day}: {amount}",
});

type SalesChartProps = {
  /** Seven of them, today last. */
  days: { date: string; netAmount: number }[];
};

export function SalesChart({ days }: SalesChartProps) {
  const intl = useIntl();
  const ticks = ticksFor(Math.max(...days.map(({ netAmount }) => netAmount)));
  const top = Math.max(...ticks);
  // A day below zero has no bar. Its tooltip shows the figure.
  const shareOf = (amount: number) => (top > 0 ? Math.max(0, amount) / top : 0);
  const isToday = (index: number) => index === days.length - 1;
  return (
    <div className={styles.chart}>
      <div className={styles.plot}>
        {ticks.map((tick) => (
          <Line key={tick} share={shareOf(tick)}>
            {intl.formatNumber(tick, { notation: "compact" })}
          </Line>
        ))}
        <ul className={styles.columns}>
          {days.map(({ date, netAmount }, index) => {
            const label = intl.formatMessage(barMessage, {
              day: formatDay(intl, date),
              amount: formatRupiah(intl, netAmount),
            });
            return (
              <li
                key={date}
                style={variables({ index, share: shareOf(netAmount) })}
              >
                <button
                  type="button"
                  aria-label={label}
                  aria-current={isToday(index) ? "date" : undefined}
                  className={styles.band}
                >
                  <span className={styles.bar} />
                </button>
                {isToday(index) && (
                  <span
                    aria-hidden
                    className={`lumio-text-label ${styles.floating} ${styles.value}`}
                  >
                    {formatCompactRupiah(intl, netAmount)}
                  </span>
                )}
                {/* The button says the same to a screen reader. */}
                <span
                  aria-hidden
                  className={`lumio-text-body-m ${styles.floating} ${styles.tooltip}`}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <div aria-hidden className={`lumio-text-caption ${styles.days}`}>
        {days.map(({ date }, index) =>
          isToday(index) ? (
            <span key={date} className={styles.today}>
              <FormattedMessage {...messages.today} />
            </span>
          ) : (
            <span key={date}>{formatShortDay(intl, date)}</span>
          ),
        )}
      </div>
    </div>
  );
}

/** The lines and seven equal bars, until the figures are there. */
export function SalesChartSkeleton() {
  return (
    <div className={styles.chart}>
      <div className={styles.plot}>
        {[0, 1 / 3, 2 / 3, 1].map((share) => (
          <Line key={share} share={share} />
        ))}
        <div className={styles.columns}>
          {[0, 1, 2, 3, 4, 5, 6].map((index) => (
            <span
              key={index}
              className={styles.band}
              style={variables({ index, share: 0.6 })}
            >
              <span className={`${styles.bar} ${styles.skeleton}`} />
            </span>
          ))}
        </div>
      </div>
      <div className={styles.days} />
    </div>
  );
}

function Line({ share, children }: { share: number; children?: string }) {
  return (
    <div aria-hidden className={styles.line} style={variables({ share })}>
      <span className={`lumio-text-caption ${styles.tick}`}>{children}</span>
    </div>
  );
}

/** Hands numbers to the stylesheet, which has the sizes. */
function variables({ share, index }: { share: number; index?: number }) {
  return { "--share": share, "--index": index } as CSSProperties;
}

/**
 * Zero and three equal steps, which are round numbers and reach the highest
 * day. Zero alone when nothing was sold.
 */
function ticksFor(highest: number): number[] {
  if (highest <= 0) return [0];
  const power = 10 ** Math.floor(Math.log10(highest / 3));
  const factor = [1, 2, 2.5, 5].find((n) => n * power * 3 >= highest) ?? 10;
  return [0, 1, 2, 3].map((step) => step * factor * power);
}
