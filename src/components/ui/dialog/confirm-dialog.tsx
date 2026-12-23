import { type ReactNode, useEffect, useRef } from "react";
import { defineMessage, FormattedMessage } from "react-intl";
import { Button } from "../button/button.tsx";
import { CloseButton } from "./close-button.tsx";
import { Dialog } from "./dialog.tsx";
import type { LayerProps } from "./layer.tsx";

const cancelMessage = defineMessage({
  id: "ui.confirmDialog.cancel",
  defaultMessage: "Batal",
});

type ConfirmDialogProps = Pick<
  LayerProps,
  "title" | "onClose" | "returnFocusTo"
> & {
  confirmLabel: string;
  cancelLabel?: string;
  tone: "primary" | "danger";
  isPending?: boolean;
  /** Says why the last try failed, between the text and the buttons. */
  failure?: ReactNode;
  /** Takes the place of the question when something else has to go first. */
  refusal?: Pick<LayerProps, "title" | "subtitle" | "children" | "footer">;
  onConfirm: () => void;
  children: ReactNode;
};

/** A question before something happens. The first focus is on the way out. */
export function ConfirmDialog({
  title,
  confirmLabel,
  cancelLabel,
  tone,
  isPending = false,
  failure,
  refusal,
  onConfirm,
  children,
  ...layerProps
}: ConfirmDialogProps) {
  // A second press can come before the parent has rendered isPending.
  const isConfirmed = useRef(false);
  useEffect(() => {
    if (!isPending) isConfirmed.current = false;
  });
  const confirmOnce = () => {
    if (isConfirmed.current) return;
    isConfirmed.current = true;
    onConfirm();
  };

  // The same part as below, because React then keeps the layer, and only that
  // one knows what opened the question.
  if (refusal) return <Dialog {...layerProps} {...refusal} />;
  return (
    <Dialog
      {...layerProps}
      role="alertdialog"
      title={title}
      subtitle={children}
      banner={failure}
      isBusy={isPending}
      footer={
        <>
          <CloseButton autoFocus>
            {cancelLabel ?? <FormattedMessage {...cancelMessage} />}
          </CloseButton>
          <Button variant={tone} isPending={isPending} onPress={confirmOnce}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
