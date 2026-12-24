import type { QueryClient } from "@tanstack/react-query";

// Apart from item-photo.ts, because the route takes this file into the part of
// the app that every page loads.

export const photoKey = (itemId: string) => ["itemPhoto", itemId];

/** A photo that is still being sent stays, and can fail after this. */
export function forgetFailedPhoto(queryClient: QueryClient, itemId: string) {
  const mutations = queryClient.getMutationCache();
  mutations
    .findAll({ mutationKey: photoKey(itemId), status: "error" })
    .forEach((mutation) => mutations.remove(mutation));
}
