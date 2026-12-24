import { type ReactNode, type RefObject, useState } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { SaveFailed } from "../../components/save-failed.tsx";
import { ConfirmDialog } from "../../components/ui/dialog/confirm-dialog.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { useToast } from "../../components/ui/toast/toast.tsx";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";
import type { StatusChange } from "./archive-dialog.tsx";
import { type CataloguePart, sharedReason } from "./catalogue-access.ts";

const textsOf = {
  products: defineMessages({
    consequences: {
      id: "products.turnOn.product",
      defaultMessage: "Produk muncul lagi di kasir setelah tablet sinkron.",
    },
    failed: {
      id: "products.turnOn.productFailed",
      defaultMessage: "Produk belum diaktifkan",
    },
  }),
  ingredients: defineMessages({
    consequences: {
      id: "products.turnOn.ingredient",
      defaultMessage: "Bahan ini bisa dipilih lagi di resep produk.",
    },
    failed: {
      id: "products.turnOn.ingredientFailed",
      defaultMessage: "Bahan baku belum diaktifkan",
    },
  }),
  categories: defineMessages({
    consequences: {
      id: "products.turnOn.category",
      defaultMessage: "Tab ini muncul lagi di kasir setelah tablet sinkron.",
    },
    failed: {
      id: "products.turnOn.categoryFailed",
      defaultMessage: "Kategori belum diaktifkan",
    },
  }),
  optionGroups: defineMessages({
    consequences: {
      id: "products.turnOn.optionGroup",
      defaultMessage:
        "Grup ini muncul lagi di kasir setelah tablet sinkron, juga di produk yang memakainya.",
    },
    failed: {
      id: "products.turnOn.optionGroupFailed",
      defaultMessage: "Grup pilihan belum diaktifkan",
    },
  }),
};
const confirmMessage = defineMessage({
  id: "products.turnOn.confirm",
  defaultMessage: "Aktifkan lagi",
});
const messagesWithName = defineMessages<{
  title: { name: string };
  done: { name: string };
}>({
  title: {
    id: "products.turnOn.title",
    defaultMessage: "Aktifkan {name} lagi?",
  },
  done: {
    id: "products.turnOn.done",
    defaultMessage: "{name} diaktifkan lagi",
  },
});

type CatalogueRecord = { id: string; name: string };
/** Kept here, because the mutation forgets the one before the last. */
type Refusal = { record: CatalogueRecord; error: Error };

type TurnOnOptions = {
  session: Session;
  part: CataloguePart;
  change: StatusChange;
  returnFocusTo: RefObject<HTMLElement | null>;
  /** What is in the way of a record, and the way to change it. */
  findObstacle?: (
    refusal: Refusal,
  ) => { text: string; action?: ReactNode } | undefined;
  onDone?: () => void;
};

/**
 * Turns an archived record on again without a question. Only a failure opens a
 * dialog, which says why and tries once more.
 */
export function useTurnOn({
  session,
  part,
  change,
  returnFocusTo,
  findObstacle,
  onDone,
}: TurnOnOptions) {
  const intl = useIntl();
  const showToast = useToast();
  const [refusal, setRefusal] = useState<Refusal>();

  async function turnOn(record: CatalogueRecord) {
    try {
      await change.mutateAsync({ id: record.id, changes: { isActive: true } });
    } catch (error) {
      setRefusal({ record, error: error as Error });
      return;
    }
    setRefusal(undefined);
    showToast(intl.formatMessage(messagesWithName.done, { name: record.name }));
    onDone?.();
  }

  const failureDialog = refusal && (
    <ConfirmDialog
      title={intl.formatMessage(messagesWithName.title, {
        name: refusal.record.name,
      })}
      confirmLabel={intl.formatMessage(confirmMessage)}
      tone="primary"
      isPending={change.isPending}
      failure={!change.isPending && renderFailure(refusal)}
      onConfirm={() => void turnOn(refusal.record)}
      onClose={() => setRefusal(undefined)}
      returnFocusTo={returnFocusTo}
    >
      <FormattedMessage {...textsOf[part].consequences} />
    </ConfirmDialog>
  );
  return {
    turnOn: (record: CatalogueRecord) => void turnOn(record),
    failureDialog,
  };

  function renderFailure(failed: Refusal) {
    const title = intl.formatMessage(textsOf[part].failed);
    const obstacle = findObstacle?.(failed);
    if (obstacle) {
      return (
        <StatusBanner tone="error" title={title} action={obstacle.action}>
          {obstacle.text}
        </StatusBanner>
      );
    }
    return (
      <SaveFailed
        error={failed.error}
        session={session}
        title={title}
        messages={{ "E-180002": sharedReason(intl, part) }}
      />
    );
  }
}
