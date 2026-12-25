import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type MessageDescriptor,
  useIntl,
} from "react-intl";
import { SaveFailed } from "../../../components/save-failed.tsx";
import { ConfirmDialog } from "../../../components/ui/dialog/confirm-dialog.tsx";
import type { LayerProps } from "../../../components/ui/dialog/layer.tsx";
import { useToast } from "../../../components/ui/toast/toast.tsx";
import type {
  Expense,
  Session,
} from "../../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../../lib/api/request.ts";
import { formatDate, formatRupiah } from "../../../lib/format.ts";
import { kindMessages } from "./expense-input.ts";
import { useDeleteExpense } from "./expense-writes.ts";

const messages = defineMessages({
  title: {
    id: "reports.expenses.delete.title",
    defaultMessage: "Hapus biaya ini?",
  },
  confirm: { id: "reports.expenses.delete.confirm", defaultMessage: "Hapus" },
  done: {
    id: "reports.expenses.delete.done",
    defaultMessage: "Biaya dihapus",
  },
  notFound: {
    id: "reports.expenses.delete.notFound",
    defaultMessage: "Biaya ini tidak ditemukan lagi",
  },
  failed: {
    id: "reports.expenses.delete.failed",
    defaultMessage: "Biaya belum dihapus",
  },
});
const consequencesMessage = defineMessage<{
  kind: string;
  amount: string;
  date: string;
}>({
  id: "reports.expenses.delete.consequences",
  defaultMessage:
    "{kind} {amount} pada {date} hilang dari daftar, dan laba di tanggal itu berubah. Biaya yang dihapus tidak bisa dikembalikan.",
});

type DeleteExpenseProps = Pick<LayerProps, "onClose" | "returnFocusTo"> & {
  session: Session;
  expense: Expense;
};

export function DeleteExpense({
  session,
  expense: { id, kind, amount, businessDate },
  onClose,
  returnFocusTo,
}: DeleteExpenseProps) {
  const intl = useIntl();
  const showToast = useToast();
  const remove = useDeleteExpense();
  const finish = (message: MessageDescriptor) => {
    showToast(intl.formatMessage(message));
    onClose();
  };

  return (
    <ConfirmDialog
      title={intl.formatMessage(messages.title)}
      confirmLabel={intl.formatMessage(messages.confirm)}
      tone="danger"
      isPending={remove.isPending}
      onClose={onClose}
      returnFocusTo={returnFocusTo}
      failure={
        <SaveFailed
          error={remove.error}
          session={session}
          title={intl.formatMessage(messages.failed)}
        />
      }
      onConfirm={() =>
        remove.mutate(
          { expenseId: id },
          {
            onSuccess: () => finish(messages.done),
            onError: (error) => {
              // Deleted before, or now of an outlet that is not the person's.
              if (error instanceof ApiError && error.hasCode("E-600005")) {
                finish(messages.notFound);
              }
            },
          },
        )
      }
    >
      <FormattedMessage
        {...consequencesMessage}
        values={{
          kind: intl.formatMessage(kindMessages[kind]),
          amount: formatRupiah(intl, amount),
          date: formatDate(intl, businessDate),
        }}
      />
    </ConfirmDialog>
  );
}
