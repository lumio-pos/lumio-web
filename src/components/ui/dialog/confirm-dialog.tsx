import type { ReactNode } from "react";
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
  onConfirm,
  children,
  ...layerProps
}: ConfirmDialogProps) {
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
          <Button variant={tone} isPending={isPending} onPress={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    />
  );
}
