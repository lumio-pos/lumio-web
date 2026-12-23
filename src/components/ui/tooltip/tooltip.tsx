import {
  Tooltip as RacTooltip,
  type TooltipProps as RacTooltipProps,
} from "react-aria-components";
import styles from "./tooltip.module.css";

type TooltipProps = Pick<RacTooltipProps, "placement" | "triggerRef"> & {
  children: string;
};

/**
 * Only for the eyes: what it belongs to names the same text in its
 * description. It needs a TooltipTrigger around it.
 */
export function Tooltip({ children, ...position }: TooltipProps) {
  return (
    <RacTooltip
      {...position}
      offset={8}
      className={`lumio-text-body-m ${styles.tooltip}`}
    >
      {children}
    </RacTooltip>
  );
}
