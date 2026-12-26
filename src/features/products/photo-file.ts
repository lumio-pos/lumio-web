import { defineMessages, type IntlShape } from "react-intl";
import { ApiError } from "../../lib/api/request.ts";
import { sharedReason } from "./catalogue-access.ts";

const messages = defineMessages({
  wrongType: {
    id: "products.photo.wrongType",
    defaultMessage: "Pakai foto JPG, PNG, atau WebP.",
  },
  tooManyBytes: {
    id: "products.photo.tooManyBytes",
    defaultMessage: "Foto terlalu besar. Pakai file maksimal 5 MB.",
  },
  tooManyPixels: {
    id: "products.photo.tooManyPixels",
    defaultMessage:
      "Ukuran foto terlalu besar. Pakai foto maksimal 16 megapiksel dan 8.000 piksel per sisi.",
  },
  unreadable: {
    id: "products.photo.unreadable",
    defaultMessage: "File ini bukan foto yang bisa dibaca. Pilih foto lain.",
  },
  noStorage: {
    id: "products.photo.noStorage",
    defaultMessage: "Foto belum bisa disimpan sekarang. Coba lagi nanti.",
  },
  tooManyUploads: {
    id: "products.photo.tooManyUploads",
    defaultMessage: "Foto lain masih dikirim. Coba lagi sebentar lagi.",
  },
});

/** What the API can refuse about a photo, by its code. */
export function describePhotoRefusals(
  intl: IntlShape,
  error: Error | null = null,
) {
  // Only the limit on uploads at once says how long to wait. It ends soon, and a
  // missing photo storage does not.
  const isUploadLimit =
    error instanceof ApiError && error.retryAfterSeconds !== undefined;
  return {
    "E-210010": intl.formatMessage(messages.wrongType),
    "E-100006": intl.formatMessage(messages.tooManyBytes),
    "E-210018": intl.formatMessage(messages.tooManyPixels),
    "E-210011": intl.formatMessage(messages.unreadable),
    "E-210019": intl.formatMessage(
      isUploadLimit ? messages.tooManyUploads : messages.noStorage,
    ),
    "E-180002": sharedReason(intl, "products"),
  };
}

// The limits of the API.
export const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const maxBytes = 5 * 1024 * 1024;
const maxPixels = 16 * 1024 * 1024;
const maxSide = 8_000;

export type PhotoFault = "E-210010" | "E-100006" | "E-210011" | "E-210018";

/**
 * Finds what the API would refuse about a file, so that nobody waits for the
 * end of an upload to read it.
 */
export async function checkPhoto(file: File): Promise<PhotoFault | undefined> {
  if (!photoTypes.includes(file.type)) return "E-210010";
  if (file.size > maxBytes) return "E-100006";
  const size = await readSize(file);
  if (!size) return "E-210011";
  const { width, height } = size;
  if (Math.max(width, height) > maxSide || width * height > maxPixels) {
    return "E-210018";
  }
  return undefined;
}

type Size = { width: number; height: number };

/** Undefined for a file that the browser cannot show. */
async function readSize(file: File): Promise<Size | undefined> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  const size = await new Promise<Size | undefined>((resolve) => {
    image.onload = () =>
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(undefined);
    image.src = url;
  });
  URL.revokeObjectURL(url);
  return size;
}
