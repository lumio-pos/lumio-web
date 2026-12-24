import type { ComponentProps } from "react";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  useIntl,
} from "react-intl";
import { ButtonLink } from "../../components/ui/button/button-link.tsx";
import { CloseButton } from "../../components/ui/dialog/close-button.tsx";
import type { Category } from "../../lib/api/generated/model/index.valibot.ts";
import { ArchiveDialog } from "./archive-dialog.tsx";
import { CategoryInUseError, useChangeCategory } from "./category-writes.ts";

const messages = defineMessages({
  whatFirst: {
    id: "products.categoryInUse.whatFirst",
    defaultMessage:
      "Pindahkan produknya ke kategori lain atau arsipkan dulu. Setelah itu kategori ini bisa diarsipkan.",
  },
  close: { id: "products.categoryInUse.close", defaultMessage: "Tutup" },
  show: { id: "products.categoryInUse.show", defaultMessage: "Lihat produk" },
});
const titleMessage = defineMessage<{ name: string; count?: number }>({
  id: "products.categoryInUse.title",
  defaultMessage:
    "{name} masih punya {count, plural, =0 {} other {# }}produk aktif",
});

type ArchiveCategoryProps = Pick<
  ComponentProps<typeof ArchiveDialog>,
  "session" | "onClose" | "returnFocusTo"
> & {
  category: Category;
  /** Undefined when it is not known. */
  activeProducts: number | undefined;
};

/** A category goes only when no active product is left in it. */
export function ArchiveCategory({
  category,
  activeProducts = 0,
  ...props
}: ArchiveCategoryProps) {
  const intl = useIntl();
  const change = useChangeCategory();
  const { error } = change;
  const isInUse = activeProducts > 0 || error instanceof CategoryInUseError;
  const count =
    error instanceof CategoryInUseError ? error.activeProducts : activeProducts;
  return (
    <ArchiveDialog
      {...props}
      part="categories"
      record={category}
      change={change}
      refusal={
        isInUse
          ? {
              title: intl.formatMessage(titleMessage, {
                name: category.name,
                count: count ?? 0,
              }),
              subtitle: <FormattedMessage {...messages.whatFirst} />,
              footer: (
                <>
                  <CloseButton>
                    <FormattedMessage {...messages.close} />
                  </CloseButton>
                  <ButtonLink
                    to="/products"
                    search={{ categoryId: category.id, status: "active" }}
                  >
                    <FormattedMessage {...messages.show} />
                  </ButtonLink>
                </>
              ),
            }
          : undefined
      }
    />
  );
}
