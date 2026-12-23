import type { ReactNode, Ref } from "react";
import { defineMessages, useIntl } from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { partNames, sharedReason } from "./catalogue-access.ts";

const messages = defineMessages({
  subtitle: {
    id: "products.header.subtitle",
    defaultMessage:
      "Produk yang dijual kasir. Perubahan sampai ke tablet saat sinkron.",
  },
});

type CatalogueHeaderProps = {
  /** The part that the open tab shows. */
  part: keyof typeof partNames;
  titleId?: string;
  /** The person may change the catalogue, only not from some of the outlets. */
  lacksOutlets: boolean;
  actions?: ReactNode;
  ref: Ref<HTMLHeadingElement>;
};

/** Stands above the list of every tab. */
export function CatalogueHeader({
  part,
  titleId,
  lacksOutlets,
  actions,
  ref,
}: CatalogueHeaderProps) {
  const intl = useIntl();
  return (
    <PageHeader
      ref={ref}
      titleId={titleId}
      title={intl.formatMessage(partNames.products)}
      subtitle={
        lacksOutlets
          ? sharedReason(intl, part)
          : intl.formatMessage(messages.subtitle)
      }
      actions={actions}
    />
  );
}
