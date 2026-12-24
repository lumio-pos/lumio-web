import { defineMessage, type IntlShape } from "react-intl";
import type {
  Device,
  Outlet,
} from "../../lib/api/generated/model/index.valibot.ts";

const letterMessage = defineMessage<{ letter: string }>({
  id: "devices.place.letter",
  defaultMessage: "Huruf nota {letter}",
});

export function formatLetter(intl: IntlShape, { deviceLetter }: Device) {
  return intl.formatMessage(letterMessage, { letter: deviceLetter });
}

/**
 * "Kopi Senja · Sudirman · Huruf nota A". It tells devices apart that have the
 * same name, because the API calls the first one of every outlet "Till A".
 */
export function formatPlace(
  intl: IntlShape,
  device: Device,
  outlet: Outlet | undefined,
): string {
  const letter = formatLetter(intl, device);
  return outlet ? `${outlet.name} · ${letter}` : letter;
}
