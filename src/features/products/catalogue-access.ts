import { useState } from "react";
import { defineMessage, defineMessages, type IntlShape } from "react-intl";
import { useWorksInAllOutlets } from "../../lib/access.ts";
import type { Session } from "../../lib/api/generated/model/index.valibot.ts";

/** The parts of the catalogue, each with a tab of its own. */
export const partNames = defineMessages({
  products: { id: "products.part.products", defaultMessage: "Produk" },
  ingredients: {
    id: "products.part.ingredients",
    defaultMessage: "Bahan baku",
  },
  categories: { id: "products.part.categories", defaultMessage: "Kategori" },
  optionGroups: {
    id: "products.part.optionGroups",
    defaultMessage: "Grup pilihan",
  },
});
export type CataloguePart = keyof typeof partNames;

const sharedMessage = defineMessage<{ part: string }>({
  id: "products.access.shared",
  defaultMessage:
    "{part} berlaku di semua outlet, jadi hanya bisa diubah oleh orang yang mengelola semua outlet.",
});

/** Why somebody who works in some of the outlets can only read. */
export function sharedReason(intl: IntlShape, part: CataloguePart): string {
  return intl.formatMessage(sharedMessage, {
    part: intl.formatMessage(partNames[part]),
  });
}

/**
 * Whether the person may change the catalogue. All outlets share it, so the API
 * refuses a change by somebody who works in some of them.
 */
export function useCatalogueAccess(session: Session) {
  return toAccess(isManager(session), useWorksInAllOutlets(session));
}

/**
 * The same as the page of a form knew it first. A refused save reads the rights
 * again, and with the new ones the form would go away with all that is typed.
 */
export function useAccessAtOpening(
  session: Session,
  permission: ManagePermission = "catalogue.manage",
) {
  const [mayManage] = useState(() => isManager(session, permission));
  const worksInAllOutlets = useWorksInAllOutlets(session);
  const [firstAnswer, setFirstAnswer] = useState(worksInAllOutlets);
  if (firstAnswer === undefined && worksInAllOutlets !== undefined) {
    setFirstAnswer(worksInAllOutlets);
  }
  return toAccess(mayManage, firstAnswer);
}

/** Recipes have one of their own. A role can have either without the other. */
type ManagePermission = "catalogue.manage" | "recipes.manage";

function isManager(
  { permissions }: Session,
  permission: ManagePermission = "catalogue.manage",
): boolean {
  return permissions.includes(permission);
}

function toAccess(mayManage: boolean, worksInAllOutlets: boolean | undefined) {
  const lacksOutlets = mayManage && worksInAllOutlets === false;
  return { canManage: mayManage && !lacksOutlets, lacksOutlets };
}
