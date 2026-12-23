import { CaretDownIcon, CaretUpIcon } from "@phosphor-icons/react";
import { useLayoutEffect, useRef } from "react";
import { defineMessage, useIntl } from "react-intl";
import { speak } from "../../speak.ts";
import { Button } from "../button/button.tsx";

const upMessage = defineMessage<{ name: string }>({
  id: "ui.reorderButtons.up",
  defaultMessage: "Naikkan {name}",
});
const downMessage = defineMessage<{ name: string }>({
  id: "ui.reorderButtons.down",
  defaultMessage: "Turunkan {name}",
});
const movedMessage = defineMessage<{
  name: string;
  position: number;
  total: number;
}>({
  id: "ui.reorderButtons.moved",
  defaultMessage: "{name} sekarang urutan {position} dari {total}.",
});

type ReorderButtonsProps = {
  /** What stands in the row. */
  name: string;
  /** The place of the row, counted from 1. */
  position: number;
  total: number;
  isDisabled?: boolean;
  /** Moves the row by one place. Its key has to stay the same. */
  onMove: (step: -1 | 1) => void;
};

/** At the end of a row that the person can move up and down. */
export function ReorderButtons({
  name,
  position,
  total,
  isDisabled = false,
  onMove,
}: ReorderButtonsProps) {
  const intl = useIntl();
  const upRef = useRef<HTMLButtonElement>(null);
  const downRef = useRef<HTMLButtonElement>(null);
  // The row that makes room changes its place too, and says nothing.
  const wantedPosition = useRef<number>(undefined);

  useLayoutEffect(() => {
    if (position !== wantedPosition.current) return;
    wantedPosition.current = undefined;
    // The pressed button is off at the end of the list, and would lose the
    // focus.
    if (position === 1) downRef.current?.focus();
    if (position === total) upRef.current?.focus();
    speak(intl.formatMessage(movedMessage, { name, position, total }));
  });

  const move = (step: -1 | 1) => {
    wantedPosition.current = position + step;
    onMove(step);
  };

  return (
    <>
      <Button
        ref={upRef}
        variant="ghost"
        size="small"
        icon={<CaretUpIcon />}
        isIconOnly
        isDisabled={isDisabled || position === 1}
        onPress={() => move(-1)}
      >
        {intl.formatMessage(upMessage, { name })}
      </Button>
      <Button
        ref={downRef}
        variant="ghost"
        size="small"
        icon={<CaretDownIcon />}
        isIconOnly
        isDisabled={isDisabled || position === total}
        onPress={() => move(1)}
      >
        {intl.formatMessage(downMessage, { name })}
      </Button>
    </>
  );
}
