import type { ReactNode, Ref } from "react";
import { defineMessages, useIntl } from "react-intl";
import { PageHeader } from "../../components/layout/page-header.tsx";
import { TabLinks } from "../../components/ui/tab-links/tab-links.tsx";
import {
  type CataloguePart,
  partNames,
  sharedReason,
} from "./catalogue-access.ts";

const messages = defineMessages({
  subtitle: {
    id: "products.header.subtitle",
    defaultMessage:
      "Produk yang dijual kasir. Perubahan sampai ke tablet saat sinkron.",
  },
  tabs: { id: "products.header.tabs", defaultMessage: "Bagian produk" },
});

type CatalogueHeaderProps = {
  /** The part that the open tab shows. */
  part: CataloguePart;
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
    <>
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
      <TabLinks
        label={intl.formatMessage(messages.tabs)}
        tabs={[
          {
            id: "products",
            name: intl.formatMessage(partNames.products),
            to: "/products",
          },
          {
            id: "ingredients",
            name: intl.formatMessage(partNames.ingredients),
            to: "/products/ingredients",
          },
          {
            id: "categories",
            name: intl.formatMessage(partNames.categories),
            to: "/products/categories",
          },
          {
            id: "optionGroups",
            name: intl.formatMessage(partNames.optionGroups),
            to: "/products/option-groups",
          },
        ]}
      />
    </>
  );
}
