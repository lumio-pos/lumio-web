import { useBlocker } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import { pageTitle } from "./layout/page-title.ts";
import { ConfirmDialog } from "./ui/dialog/confirm-dialog.tsx";

const messages = defineMessages({
  title: { id: "app.discard.title", defaultMessage: "Buang perubahan?" },
  description: {
    id: "app.discard.description",
    defaultMessage: "Perubahan yang belum disimpan akan hilang.",
  },
  keep: { id: "app.discard.keep", defaultMessage: "Lanjut mengisi" },
  discard: { id: "app.discard.discard", defaultMessage: "Buang" },
});

type DiscardQuestionOptions = {
  isDirty: boolean;
  /** A request runs. Nobody can tell what would be lost, so nothing leaves. */
  isBusy?: boolean;
  /**
   * Empties the form. A way that leads back to the same page, such as a
   * redirect or another address of it, leaves the form where it is.
   */
  onDiscard?: () => void;
};

/**
 * Asks before typed input is lost: by itself when a link, Back or a change of
 * the address leads away, and through `ask` for every other way.
 */
export function useDiscardQuestion({
  isDirty,
  isBusy = false,
  onDiscard,
}: DiscardQuestionOptions) {
  const intl = useIntl();
  const [answer, setAnswer] = useState<(isDiscarded: boolean) => void>();
  const returnFocusTo = useRef<HTMLElement>(null);

  // Back while the question is open asks once more. The last one asked counts.
  const ask = () =>
    new Promise<boolean>((resolve) => {
      setAnswer(() => (isDiscarded: boolean) => {
        // The link can be gone, such as one in a menu that closes with it. After
        // "Buang" the focus belongs to the next page, or to what opened the
        // drawer.
        returnFocusTo.current = isDiscarded ? null : pageTitle.current;
        setAnswer(undefined);
        resolve(isDiscarded);
      });
    });

  useBlocker({
    shouldBlockFn: async () => {
      if (isBusy || !(await ask())) return true;
      onDiscard?.();
      return false;
    },
    disabled: !isDirty,
  });

  const question = answer && (
    <ConfirmDialog
      title={intl.formatMessage(messages.title)}
      cancelLabel={intl.formatMessage(messages.keep)}
      confirmLabel={intl.formatMessage(messages.discard)}
      tone="danger"
      onClose={() => answer(false)}
      onConfirm={() => answer(true)}
      returnFocusTo={returnFocusTo}
    >
      <FormattedMessage {...messages.description} />
    </ConfirmDialog>
  );
  return { ask, question };
}

/**
 * For a form on a page, against a link, Back, a change of the address and a
 * reload. A Drawer has it inside.
 */
export function DiscardGuard(props: DiscardQuestionOptions) {
  return useDiscardQuestion(props).question;
}
