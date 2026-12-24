import type { ComponentProps } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import { type CataloguePart, sharedReason } from "./catalogue-access.ts";

const textsOf = {
  products: defineMessages({
    consequences: {
      id: "products.archive.product",
      defaultMessage:
        "Produk hilang dari kasir setelah tablet sinkron. Riwayat penjualan dan laporan tetap ada, dan kamu bisa mengaktifkannya lagi.",
    },
    failed: {
      id: "products.archive.productFailed",
      defaultMessage: "Produk belum diarsipkan",
    },
  }),
  ingredients: defineMessages({
    consequences: {
      id: "products.archive.ingredient",
      defaultMessage:
        "Bahan ini tidak bisa dipilih lagi. Resep yang memakainya tetap berjalan.",
    },
    failed: {
      id: "products.archive.ingredientFailed",
      defaultMessage: "Bahan baku belum diarsipkan",
    },
  }),
  categories: defineMessages({
    consequences: {
      id: "products.archive.category",
      defaultMessage:
        "Tab ini hilang dari kasir setelah tablet sinkron. Kamu bisa mengaktifkannya lagi.",
    },
    failed: {
      id: "products.archive.categoryFailed",
      defaultMessage: "Kategori belum diarsipkan",
    },
  }),
  optionGroups: defineMessages({
    consequences: {
      id: "products.archive.optionGroup",
      defaultMessage:
        "Grup ini hilang dari kasir setelah tablet sinkron, juga di produk yang memakainya.",
    },
    failed: {
      id: "products.archive.optionGroupFailed",
      defaultMessage: "Grup pilihan belum diarsipkan",
    },
  }),
};
const confirmMessage = defineMessage({
  id: "products.archive.confirm",
  defaultMessage: "Arsipkan",
});
const messagesWithName = defineMessages<{
  title: { name: string };
  done: { name: string };
}>({
  title: { id: "products.archive.title", defaultMessage: "Arsipkan {name}?" },
  done: { id: "products.archive.done", defaultMessage: "{name} diarsipkan" },
});

/** The write that archives a record of the catalogue or turns it on again. */
export type StatusChange = {
  mutateAsync: (change: {
    id: string;
    changes: { isActive: boolean };
  }) => Promise<unknown>;
  isPending: boolean;
  error: Error | null;
};

type ArchiveDialogProps = Pick<
  ComponentProps<typeof ConfirmDialog>,
  "refusal" | "onClose" | "returnFocusTo"
> & {
  session: Session;
  part: CataloguePart;
  record: { id: string; name: string };
  change: StatusChange;
};

/** Changes nothing but the status, whatever is typed on the page below. */
export function ArchiveDialog({
  session,
  part,
  record: { id, name },
  change,
  onClose,
  ...dialogProps
}: ArchiveDialogProps) {
  const intl = useIntl();
  const showToast = useToast();

  async function archive() {
    try {
      await change.mutateAsync({ id, changes: { isActive: false } });
    } catch {
      // The mutation keeps the error, and the question shows it.
      return;
    }
    showToast(intl.formatMessage(messagesWithName.done, { name }));
    onClose();
  }

  return (
    <ConfirmDialog
      {...dialogProps}
      title={intl.formatMessage(messagesWithName.title, { name })}
      confirmLabel={intl.formatMessage(confirmMessage)}
      tone="primary"
      isPending={change.isPending}
      failure={
        <SaveFailed
          error={change.error}
          session={session}
          title={intl.formatMessage(textsOf[part].failed)}
          messages={{ "E-180002": sharedReason(intl, part) }}
        />
      }
      onConfirm={() => void archive()}
      onClose={onClose}
    >
      <FormattedMessage {...textsOf[part].consequences} />
    </ConfirmDialog>
  );
}
