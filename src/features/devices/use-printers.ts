import {
  useGetOutletReceiptSettings,
  useListDevicePrinters,
} from "../../lib/api/generated/endpoints.ts";
import type {
  Device,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { hasFailed, isLoading, useRetry } from "../../lib/query-state.ts";

export type Printers = ReturnType<typeof usePrinters>;

/**
 * The printers of a device, and the paper of its outlet. It asks for nothing
 * when the role may not see them, nor for a device whose access was revoked.
 */
export function usePrinters(
  deviceId: string,
  device: Device | undefined,
  session: Session,
) {
  const isShown =
    device !== undefined &&
    device.state !== "revoked" &&
    session.permissions.includes("selling-settings.view");
  const list = useListDevicePrinters(deviceId, undefined, {
    query: { enabled: isShown, staleTime: 60_000 },
  });
  const receipts = useGetOutletReceiptSettings(device?.outletId ?? "", {
    query: { enabled: isShown, staleTime: 5 * 60_000 },
  });
  const { titleRef, retry } = useRetry([list]);
  return {
    isShown,
    /** The oldest first. Undefined until they are read. */
    all: list.data?.result,
    isLoading: isShown && isLoading(list),
    hasFailed: hasFailed(list),
    isRetrying: list.isFetching,
    onRetry: () => void retry(),
    /** Undefined as long as nobody knows it. */
    outletPaper: receipts.data?.result.paperWidth,
    /** The title of the section. */
    titleRef,
  };
}
