import { createLink } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { Button, type ButtonProps } from "./button.tsx";
import styles from "./button.module.css";

type ButtonAnchorProps = Pick<
  ButtonProps,
  | "variant"
  | "size"
  | "isFullWidth"
  | "icon"
  | "isDisabled"
  | "unavailableReason"
  | "children"
> &
  Omit<ComponentProps<"a">, "className" | "style" | "children"> & {
    // Set by the router, also when it refuses the address.
    disabled?: boolean;
  };

function ButtonAnchor({
  variant = "primary",
  size = "medium",
  isFullWidth = false,
  icon,
  isDisabled,
  disabled,
  unavailableReason,
  children,
  ...anchorProps
}: ButtonAnchorProps) {
  // A link without an address takes no focus, so nobody would learn the reason.
  if (unavailableReason !== undefined) {
    return (
      <Button {...{ variant, size, isFullWidth, icon, unavailableReason }}>
        {children}
      </Button>
    );
  }
  return (
    <a
      {...anchorProps}
      // Firefox keeps :active, and so the pressed look, after a link is dragged.
      draggable={false}
      {...(isDisabled && {
        href: undefined,
        onClick: undefined,
        role: "link",
        "aria-disabled": true,
      })}
      className={`lumio-text-label ${styles.button} ${styles[variant]} ${styles[size]} ${isFullWidth ? styles.fullWidth : ""}`}
    >
      {icon && (
        <span className={styles.icon} aria-hidden>
          {icon}
        </span>
      )}
      <span>{children}</span>
    </a>
  );
}

export const ButtonLink = createLink(ButtonAnchor);
