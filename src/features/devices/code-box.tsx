import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef } from "react";
import { VisuallyHidden } from "react-aria-components";
import { defineMessage, defineMessages, useIntl } from "react-intl";
import type { Device } from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { formatCountdown } from "../../lib/use-countdown.ts";
import styles from "./code-box.module.css";

const messages = defineMessages<
  Record<"forNew" | "forDevice", { time: string; name: string }>
>({
  forNew: {
    id: "devices.code.forNew",
    defaultMessage: "Berlaku {time} lagi · hanya untuk satu perangkat",
  },
  forDevice: {
    id: "devices.code.forDevice",
    defaultMessage: "Berlaku {time} lagi · hanya untuk {name}",
  },
});
const expiredMessage = defineMessage({
  id: "devices.code.expired",
  defaultMessage: "Tidak berlaku lagi",
});

type CodeBoxProps = {
  /** As the API sends it, without a hyphen. */
  code: string;
  /** The only one that can use it. Without it any new device can. */
  device: Device | undefined;
  /** Zero when the code has expired. */
  secondsLeft: number;
};

/** The code that somebody types on the tablet. */
export function CodeBox({ code, device, secondsLeft }: CodeBoxProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const ref = useRef<HTMLDivElement>(null);
  const nameId = useId();
  const isExpired = secondsLeft === 0;

  // The button that made it is gone, and with it the focus.
  useEffect(() => ref.current?.focus(), [code, isExpired]);

  // Nothing tells the page that a tablet has connected. It can have done so by
  // the time the code goes away, whatever takes it away.
  useEffect(
    () => () => void invalidateReads(queryClient, "/api/devices"),
    [queryClient],
  );

  return (
    <div
      ref={ref}
      role="group"
      tabIndex={-1}
      aria-labelledby={nameId}
      aria-disabled={isExpired || undefined}
      className={styles.box}
    >
      {/* Read letter by letter, and not as a word. */}
      <VisuallyHidden id={nameId}>{[...code].join(" ")}</VisuallyHidden>
      <p
        aria-hidden
        className={`lumio-text-display ${styles.code} ${isExpired ? styles.expired : ""}`}
      >
        {code.slice(0, 4)}-<wbr />
        {code.slice(4)}
      </p>
      <p className={`lumio-text-caption ${styles.validity}`}>
        {isExpired
          ? intl.formatMessage(expiredMessage)
          : intl.formatMessage(device ? messages.forDevice : messages.forNew, {
              // With a dot, as a time stands in Indonesian.
              time: formatCountdown(secondsLeft).replace(":", "."),
              name: device?.name ?? "",
            })}
      </p>
    </div>
  );
}
