import {
  type MutationState,
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  deleteItemPhoto,
  uploadItemPhoto,
} from "../../lib/api/generated/endpoints.ts";
import type { ItemPhoto } from "../../lib/api/generated/model/index.valibot.ts";
import { invalidateReads } from "../../lib/api/invalidate.ts";
import { photoKey } from "./failed-photo.ts";
import { itemQuery } from "./queries.ts";

// Enough for 5 MB over a slow connection.
const uploadTimeoutMs = 3 * 60 * 1000;

/** What takes the place of the photo. Null takes it away. */
type NextPhoto = File | null;

/**
 * Changes the photo of a product at once, apart from its form. How the last
 * change went is the same on every page: a new product sends its photo on one
 * page, and the next one says that it failed.
 */
export function useItemPhoto(itemId: string) {
  const queryClient = useQueryClient();
  const { history } = useRouter();
  const mutationKey = photoKey(itemId);
  const { mutate, mutateAsync } = useMutation({
    mutationKey,
    mutationFn: async (file: NextPhoto) => {
      if (!file) {
        await deleteItemPhoto(itemId);
        return null;
      }
      const { result } = await uploadItemPhoto(itemId, file, {
        headers: { "Content-Type": file.type },
        timeoutMs: uploadTimeoutMs,
      });
      return result;
    },
    // One after the other, or the one before could arrive last and stay.
    scope: { id: `photo of ${itemId}` },
    // A link in the app lets the upload go on. A reload would break it off, so
    // the browser asks before that, on whatever page the person is by then.
    onMutate: (file) =>
      file &&
      history.block({ blockerFn: () => false, enableBeforeUnload: true }),
    onSuccess: (photo) =>
      queryClient.setQueryData(
        itemQuery(itemId).queryKey,
        (item) => item && { ...item, photo },
      ),
    onSettled: (_photo, _error, _file, unblock) => {
      unblock?.();
      // After a failure too: it can be stored although its answer got lost.
      void invalidateReads(queryClient, "/api/items");
    },
  });
  const last = useMutationState<
    MutationState<ItemPhoto | null, Error, NextPhoto>
  >({ filters: { mutationKey } }).at(-1);
  const isRemoval = last?.variables === null;
  const isPending = last?.status === "pending";
  return {
    changePhoto: mutate,
    changePhotoAsync: mutateAsync,
    isSending: isPending && !isRemoval,
    isRemoving: isPending && isRemoval,
    sendError: isRemoval ? null : (last?.error ?? null),
    removeError: isRemoval ? last.error : null,
  };
}

/**
 * Asks again while the API makes the small pictures, which takes some minutes.
 * Five at most, because every request keeps the session alive. The query of the
 * product asks by itself when the person comes back to the tab.
 */
export function usePhotoWait(
  photo: ItemPhoto | null | undefined,
  refetch: () => Promise<unknown>,
): void {
  const waitsSince =
    photo?.status === "processing" ? photo.updatedAt : undefined;
  useEffect(() => {
    if (waitsSince === undefined) return undefined;
    let left = 15;
    const timer = setInterval(() => {
      left -= 1;
      if (left === 0) clearInterval(timer);
      if (document.visibilityState === "visible") void refetch();
    }, 20_000);
    return () => clearInterval(timer);
  }, [waitsSince, refetch]);
}
