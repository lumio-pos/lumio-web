import type { Ref } from "react";
import {
  Tooltip as RacTooltip,
  type TooltipProps as RacTooltipProps,
} from "react-aria-components";
import styles from "./tooltip.module.css";

type TooltipProps = Pick<
  RacTooltipProps,
  "placement" | "offset" | "triggerRef"
> & {
  children: string;
  ref?: Ref<HTMLDivElement>;
};

/**
 * Only for the eyes: what it belongs to names the same text in its
 * description. It needs a TooltipTrigger around it.
 */
export function Tooltip({ children, offset = 8, ...position }: TooltipProps) {
  return (
    <RacTooltip
      {...position}
      offset={offset}
      className={`lumio-text-body-m ${styles.tooltip}`}
    >
      {children}
    </RacTooltip>
  );
}
