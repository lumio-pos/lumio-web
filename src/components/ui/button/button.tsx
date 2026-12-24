import { CircleNotchIcon } from "@phosphor-icons/react";
import { type ReactNode, type Ref, useEffect, useId, useState } from "react";
import {
  Button as RacButton,
  TooltipTrigger,
  VisuallyHidden,
} from "react-aria-components";
import { defineMessages, useIntl } from "react-intl";
import { Tooltip } from "../tooltip/tooltip.tsx";
import styles from "./button.module.css";

const messages = defineMessages({
  pending: { id: "ui.button.pending", defaultMessage: "Memuat" },
});

export type ButtonProps = {
  /** Danger only for what cannot be undone. */
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "medium" | "small";
  isFullWidth?: boolean;
  icon?: ReactNode;
  /** Shows the icon alone. The label stays as the spoken name. */
  isIconOnly?: boolean;
  isPending?: boolean;
  /** There is nothing to do. For what the person may want to know, give a reason. */
  isDisabled?: boolean;
  /** Why this cannot be done now. The button keeps the focus and does nothing. */
  unavailableReason?: string;
  /** Looks disabled and keeps the focus. The press still arrives. */
  "aria-disabled"?: boolean;
  /** The id of a text that tells buttons with the same label apart. */
  "aria-describedby"?: string;
  /** For a button that opens a dialog, with `aria-expanded`. */
  "aria-haspopup"?: "dialog";
  "aria-expanded"?: boolean;
  children: ReactNode;
  ref?: Ref<HTMLButtonElement>;
} & (
  | { type?: "button"; form?: undefined; onPress?: () => void }
  // A press runs before the submit. One that turns pending on would cancel the
  // submit, so the form does its work in onSubmit.
  | {
      type: "submit";
      /** The id of the form, for a button that does not stand in it. */
      form?: string;
      onPress?: undefined;
    }
);

export function Button({
  variant = "primary",
  size = "medium",
  isFullWidth = false,
  icon,
  isIconOnly = false,
  isPending = false,
  isDisabled,
  unavailableReason,
  "aria-disabled": ariaDisabled,
  "aria-describedby": describedBy,
  "aria-haspopup": hasPopup,
  "aria-expanded": isExpanded,
  type,
  form,
  onPress,
  children,
  ref,
}: ButtonProps) {
  const intl = useIntl();
  const reasonId = useId();
  const [isFocused, setIsFocused] = useState(false);
  const [isReasonOpen, setIsReasonOpen] = useState(false);
  const isUnavailable = unavailableReason !== undefined;

  return (
    // Around every button, or one that becomes unavailable would lose the focus.
    // Hover and the keyboard open the tooltip. A tap does not, so the press does.
    <TooltipTrigger
      isDisabled={!isUnavailable}
      isOpen={isUnavailable && isReasonOpen}
      onOpenChange={setIsReasonOpen}
      shouldCloseOnPress={false}
      delay={0}
    >
      <RacButton
        ref={ref}
        type={isUnavailable ? "button" : type}
        form={form}
        isPending={isPending}
        isDisabled={isDisabled}
        aria-disabled={isUnavailable || ariaDisabled || undefined}
        aria-describedby={
          [describedBy, isUnavailable && reasonId].filter(Boolean).join(" ") ||
          undefined
        }
        aria-haspopup={hasPopup}
        aria-expanded={isExpanded}
        onPress={isUnavailable ? () => setIsReasonOpen(true) : onPress}
        onFocusChange={setIsFocused}
        className={`lumio-text-label ${styles.button} ${styles[variant]} ${styles[size]} ${isFullWidth ? styles.fullWidth : ""} ${isIconOnly ? styles.iconOnly : ""}`}
      >
        {isPending ? (
          <span className={`${styles.icon} ${styles.spinner}`}>
            <CircleNotchIcon
              role="img"
              aria-label={intl.formatMessage(messages.pending)}
            />
          </span>
        ) : (
          icon && (
            <span className={styles.icon} aria-hidden>
              {icon}
            </span>
          )
        )}
        {isIconOnly ? (
          <VisuallyHidden>{children}</VisuallyHidden>
        ) : (
          <span>{children}</span>
        )}
      </RacButton>
      {isUnavailable && (
        <>
          {/* The description is there from the start, the tooltip is not. */}
          <span id={reasonId} hidden>
            {unavailableReason}
          </span>
          {/* React Aria leaves a closed one in the page after a press. */}
          {isReasonOpen && <Reason>{unavailableReason}</Reason>}
        </>
      )}
      {type === "submit" && (
        <>
          {/* React Aria announces pending only while the button has the focus.
              After Enter in a field the focus is still in that field. */}
          <VisuallyHidden role="status">
            {isPending && !isFocused && intl.formatMessage(messages.pending)}
          </VisuallyHidden>
          {/* A pending or unavailable submit button is a plain one. A form with
              one field and no submit button still submits on Enter, and a
              disabled submit button is what stops the browser from doing that. */}
          {(isPending || isUnavailable) && (
            <button type="submit" form={form} disabled hidden />
          )}
        </>
      )}
    </TooltipTrigger>
  );
}

function Reason({ children }: { children: string }) {
  const [isStill, setIsStill] = useState(false);

  // A scroll closes a tooltip of React Aria, and so did the one that brings the
  // button into view when it gets the focus. Safari scrolls only after the
  // focus event, so the event of that scroll can miss the first frame.
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => setIsStill(true));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return isStill && <Tooltip placement="bottom end">{children}</Tooltip>;
}
