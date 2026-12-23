import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import { useWorksInAllOutlets } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";

/** The parts of the catalogue, each with a tab of its own. */
export const partNames = defineMessages({
  products: { id: "products.part.products", defaultMessage: "Produk" },
  categories: { id: "products.part.categories", defaultMessage: "Kategori" },
});

const sharedMessage = defineMessage<{ part: string }>({
  id: "products.access.shared",
  defaultMessage:
    "{part} berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
});

/** Why somebody who works in some of the outlets can only read. */
export function sharedReason(
  intl: IntlShape,
  part: keyof typeof partNames,
): string {
  return intl.formatMessage(sharedMessage, {
    part: intl.formatMessage(partNames[part]),
  });
}

/**
 * Whether the person may change the catalogue. All outlets share it, so the API
 * refuses a change by somebody who works in some of them.
 */
export function useCatalogueAccess(session: Session) {
  const worksInAllOutlets = useWorksInAllOutlets(session);
  const isManager = session.permissions.includes("catalogue.manage");
  const lacksOutlets = isManager && worksInAllOutlets === false;
  return { canManage: isManager && !lacksOutlets, lacksOutlets };
}
