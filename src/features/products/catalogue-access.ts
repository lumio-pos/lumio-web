import { useState } from "react";
import { defineMessage, defineMessages, type IntlShape } from "react-intl";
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
export function catalogueAccess(
  { permissions, hasAllOutlets }: Session,
  permission: ManagePermission = "catalogue.manage",
) {
  const mayManage = permissions.includes(permission);
  return {
    canManage: mayManage && hasAllOutlets,
    lacksOutlets: mayManage && !hasAllOutlets,
  };
}

/**
 * The same as the page of a form knew it first. A refused save reads the rights
 * again, and with the new ones the form would go away with all that is typed.
 */
export function useAccessAtOpening(
  session: Session,
  permission?: ManagePermission,
) {
  const [access] = useState(() => catalogueAccess(session, permission));
  return access;
}

/** Recipes have one of their own. A role can have either without the other. */
type ManagePermission = "catalogue.manage" | "recipes.manage";
