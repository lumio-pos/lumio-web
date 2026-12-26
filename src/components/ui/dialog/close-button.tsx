import { type ReactNode, useEffect, useRef } from "react";
import { Button } from "../button/button.tsx";
import { useLayer } from "./layer.tsx";

type CloseButtonProps = { autoFocus?: boolean; children: ReactNode };

/** Closes the drawer or dialog around it, the way Escape does. */
export function CloseButton({ autoFocus = false, children }: CloseButtonProps) {
  const { isBusy, close } = useLayer();
  const ref = useRef<HTMLButtonElement>(null);

  // Not earlier: a layer below takes the focus back until React Aria knows of
  // this one.
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  return (
    <Button ref={ref} variant="secondary" isDisabled={isBusy} onPress={close}>
      {children}
    </Button>
  );
}
