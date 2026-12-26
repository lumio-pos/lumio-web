import {
  type CalendarDate,
  getLocalTimeZone,
  parseDate,
  today,
} from "@internationalized/date";
import {
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import {
  type RefObject,
  useContext,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from "react";
import {
  Button as AriaButton,
  Calendar,
  CalendarCell,
  CalendarGrid,
  CalendarGridBody,
  CalendarGridHeader,
  CalendarHeaderCell,
  Dialog,
  DialogTrigger,
  Heading,
  Popover,
  RangeCalendar,
  RangeCalendarStateContext,
  VisuallyHidden,
} from "react-aria-components";
import { defineMessages, FormattedMessage, useIntl } from "react-intl";
import type { FieldProps } from "../../components/form/field-props.ts";
import { datePart, focusField } from "../../components/form/focus-field.ts";
import { Button } from "../../components/ui/button/button.tsx";
import { Checkbox } from "../../components/ui/checkbox/checkbox.tsx";
import { DateField } from "../../components/ui/date-field/date-field.tsx";
import { Layer } from "../../components/ui/dialog/layer.tsx";
import menuStyles from "../../components/ui/menu/menu.module.css";
import selectStyles from "../../components/ui/select-field/select-field.module.css";
import fieldStyles from "../../components/ui/text-field/text-field.module.css";
import styles from "./discount-days-field.module.css";
import { type Days, formatDiscountDays } from "./discount-days.ts";
import { reversedDaysMessage } from "./discount-input.ts";

const messages = defineMessages({
  label: { id: "discounts.daysField.label", defaultMessage: "Masa berlaku" },
  helper: {
    id: "discounts.daysField.helper",
    defaultMessage: "Hari berganti mengikuti jam pergantian hari tiap outlet.",
  },
  always: {
    id: "discounts.daysField.always",
    defaultMessage: "Selalu berlaku",
  },
  from: { id: "discounts.daysField.from", defaultMessage: "Dari" },
  to: { id: "discounts.daysField.to", defaultMessage: "Sampai" },
  noFirstDay: {
    id: "discounts.daysField.noFirstDay",
    defaultMessage: "Langsung berlaku",
  },
  noLastDay: {
    id: "discounts.daysField.noLastDay",
    defaultMessage: "Tanpa batas",
  },
  unfinished: {
    id: "discounts.daysField.unfinished",
    defaultMessage: "Lengkapi tanggalnya.",
  },
  cancel: { id: "discounts.daysField.cancel", defaultMessage: "Batal" },
  apply: { id: "discounts.daysField.apply", defaultMessage: "Terapkan" },
});

type DiscountDaysFieldProps = Pick<
  FieldProps<Days>,
  "name" | "value" | "onChange" | "error" | "isReadOnly"
>;

/**
 * Where the panel has no room beside the field, or a keyboard can come up. The
 * field can lie behind that one.
 */
const layerWindow =
  "(max-width: 599px), (max-height: 479px), (any-pointer: coarse)";

/** The first and the last day of a discount, and each of them can be missing. */
export function DiscountDaysField({
  name,
  value,
  onChange,
  error,
  isReadOnly = false,
}: DiscountDaysFieldProps) {
  const intl = useIntl();
  const labelId = useId();
  const valueId = useId();
  const helpId = useId();
  // Undefined until it opens for the first time.
  const [isOpen, setIsOpen] = useState<boolean>();
  // Stays while the panel is open. Another container would start it again and
  // lose the days.
  const [isInLayer, setIsInLayer] = useState(false);
  const close = () => setIsOpen(false);
  const label = intl.formatMessage(messages.label);
  const panel = <Panel value={value} onChange={onChange} onClose={close} />;
  return (
    <div
      data-field={name}
      data-invalid={Boolean(error) || undefined}
      data-readonly={isReadOnly || undefined}
      // Pale text is allowed only on a field that says it is disabled.
      aria-disabled={isReadOnly || undefined}
      className={`${fieldStyles.field} ${fieldStyles.medium} ${selectStyles.field}`}
    >
      <span id={labelId} className={`lumio-text-body-m ${fieldStyles.label}`}>
        {label}
      </span>
      <DialogTrigger
        isOpen={isOpen ?? false}
        onOpenChange={(isAsked) => {
          if (isAsked && isReadOnly) return;
          if (isAsked) setIsInLayer(window.matchMedia(layerWindow).matches);
          setIsOpen(isAsked);
        }}
      >
        <AriaButton
          aria-labelledby={`${valueId} ${labelId}`}
          aria-describedby={helpId}
          aria-disabled={isReadOnly || undefined}
          className={`lumio-text-body-l ${selectStyles.trigger}`}
        >
          <span id={valueId} className={selectStyles.text}>
            {formatDiscountDays(intl, value) ??
              intl.formatMessage(messages.always)}
          </span>
          <CaretDownIcon aria-hidden className={selectStyles.icon} />
        </AriaButton>
        {!isInLayer && (
          <Popover
            offset={4}
            placement="bottom start"
            className={`${menuStyles.menu} ${styles.popover}`}
          >
            <Dialog aria-label={label} className={styles.dialog}>
              {panel}
            </Dialog>
          </Popover>
        )}
      </DialogTrigger>
      {isOpen && isInLayer && (
        <Layer className={styles.layer} isClosedByPressOutside onClose={close}>
          <VisuallyHidden>
            <Heading slot="title">{label}</Heading>
          </VisuallyHidden>
          {panel}
        </Layer>
      )}
      {isOpen === false && (
        <div
          aria-hidden
          className={styles.shield}
          onMouseDown={(event) => event.preventDefault()}
        />
      )}
      {error ? (
        <div id={helpId} className={`lumio-text-body-m ${fieldStyles.error}`}>
          <WarningCircleIcon aria-hidden className={fieldStyles.errorIcon} />
          <span className={fieldStyles.errorText}>{error}</span>
        </div>
      ) : (
        <div id={helpId} className={`lumio-text-body-m ${fieldStyles.helper}`}>
          <FormattedMessage {...messages.helper} />
        </div>
      )}
    </div>
  );
}

/** One end of the days while the panel is open. */
type End = {
  /**
   * Null when there is no such day. Else as DateField gives it: "" while empty,
   * undefined while it is no date.
   */
  date: string | null | undefined;
  /** Another one makes the typed field start again with the date. */
  version: number;
};

const restart = (end: End, date: string | null): End => ({
  date,
  version: end.version + 1,
});

const toTyped = ({ date }: End) => (date === null ? "" : date);

type PanelProps = Pick<DiscountDaysFieldProps, "value" | "onChange"> & {
  onClose: () => void;
};

/** Mounted each time the field opens, so it starts with the value. */
function Panel({ value, onChange, onClose }: PanelProps) {
  const intl = useIntl();
  const formId = useId();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [first, setFirst] = useState<End>({ date: value.startsOn, version: 0 });
  const [last, setLast] = useState<End>({ date: value.endsOn, version: 0 });
  const [isChecked, setIsChecked] = useState(false);
  // The first of two days is pressed in the calendar, and the second is not.
  const [isPicking, setIsPicking] = useState(false);
  // The day that the arrow keys are on. Its month shows.
  const [focusedDay, setFocusedDay] = useState(() => {
    const day = value.startsOn ?? value.endsOn;
    return day ? parseDate(day) : today(getLocalTimeZone());
  });
  const wrong = findWrong(first, last);
  const errors: Partial<typeof wrong> = isChecked ? wrong : {};

  const oneEnd = isPicking ? undefined : findOneEnd(first, last);
  const isRange = oneEnd === undefined;
  // Not autoFocus: a choice below the calendar can change its kind, and it must
  // not take the focus then.
  const takesFocus = useRef(true);
  useEffect(() => {
    if (!takesFocus.current) return;
    takesFocus.current = false;
    bodyRef.current?.querySelector<HTMLElement>("td [tabindex='0']")?.focus();
  }, [isRange]);

  const ends = [
    {
      name: "from",
      label: messages.from,
      noneLabel: messages.noFirstDay,
      end: first,
      setEnd: setFirst,
      error: errors.first,
    },
    {
      name: "to",
      label: messages.to,
      noneLabel: messages.noLastDay,
      end: last,
      setEnd: setLast,
      error: errors.last,
    },
  ];

  /** At once, so that nobody applies a last day that was not picked. */
  const pickFirst = (day: string | undefined) => {
    setIsPicking(day !== undefined);
    if (day === undefined) {
      // Somebody who comes back from another window goes on where they were. A
      // press elsewhere in the panel moves the focus itself.
      if (isPicking && !last.date) takesFocus.current = !document.hasFocus();
      return;
    }
    setFirst(restart(first, day));
    setLast(restart(last, ""));
  };

  const submit = () => {
    if (!wrong.first && !wrong.last) {
      onChange({ startsOn: first.date || null, endsOn: last.date || null });
      onClose();
      return;
    }
    setIsChecked(true);
    const field = bodyRef.current?.querySelector(
      `[data-field=${wrong.first ? "from" : "to"}]`,
    );
    const error = wrong.first ?? wrong.last;
    if (!field || !error) return;
    focusField(
      field,
      field.querySelector<HTMLElement>(datePart),
      intl.formatMessage(error),
    );
  };

  return (
    <>
      <div ref={bodyRef} className={styles.body}>
        {/* Not in the form: React Aria hides a button in it that would send it. */}
        {renderCalendar()}
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            // React hands the event on to the form of the drawer.
            event.stopPropagation();
            submit();
          }}
          className={styles.ends}
        >
          {ends.map(({ name, label, noneLabel, end, setEnd, error }) => (
            <div key={name}>
              <DateField
                key={end.version}
                name={name}
                size="small"
                label={intl.formatMessage(label)}
                value={toTyped(end)}
                onChange={(date) => {
                  // The field also says its date when nobody has typed.
                  if (date === toTyped(end)) return;
                  setEnd({ ...end, date: date === "" ? null : date });
                  if (date) setFocusedDay(parseDate(date));
                }}
                error={error && intl.formatMessage(error)}
                isOptional
              />
              <Checkbox
                label={intl.formatMessage(noneLabel)}
                value={end.date === null}
                onChange={(hasNone) =>
                  setEnd(hasNone ? restart(end, null) : { ...end, date: "" })
                }
              />
            </div>
          ))}
        </form>
      </div>
      <div className={styles.actions}>
        <Button variant="secondary" size="small" onPress={onClose}>
          <FormattedMessage {...messages.cancel} />
        </Button>
        <Button type="submit" form={formId} size="small">
          <FormattedMessage {...messages.apply} />
        </Button>
      </div>
    </>
  );

  function renderCalendar() {
    const shared = {
      focusedValue: focusedDay,
      onFocusChange: setFocusedDay,
      // The locale of Indonesia starts it on Sunday.
      firstDayOfWeek: "mon",
    } as const;
    if (oneEnd) {
      const { label, end, setEnd } = ends[oneEnd === "first" ? 0 : 1];
      return (
        <Calendar
          {...shared}
          className={`${styles.calendar} ${styles.oneDay}`}
          aria-label={intl.formatMessage(label)}
          value={end.date ? parseDate(end.date) : null}
          onChange={(day) => {
            const other = oneEnd === "first" ? last.date : first.date;
            // With both days there, the calendar of a range takes its place.
            takesFocus.current = Boolean(other);
            if (!other) {
              setEnd(restart(end, day.toString()));
              return;
            }
            // In their order, as the calendar of a range gives them.
            const [start, stop] = [day.toString(), other].sort();
            setFirst(restart(first, start));
            setLast(restart(last, stop));
          }}
        >
          <Month />
        </Calendar>
      );
    }
    return (
      <RangeCalendar
        {...shared}
        className={styles.calendar}
        // Otherwise the day under the mouse becomes the last one when the person
        // leaves the calendar after the first press.
        commitBehavior="reset"
        aria-label={intl.formatMessage(messages.label)}
        value={toRange(first.date, last.date)}
        onChange={({ start, end }) => {
          setFirst(restart(first, start.toString()));
          setLast(restart(last, end.toString()));
        }}
      >
        <Month />
        <PressedDay bodyRef={bodyRef} onChange={pickFirst} />
      </RangeCalendar>
    );
  }
}

type PressedDayProps = {
  /** In the dialog that keeps its height during a touch. */
  bodyRef: RefObject<HTMLElement | null>;
  onChange: (day: string | undefined) => void;
};

/** Tells the first of the two days, which React Aria keeps for itself. */
function PressedDay({ bodyRef, onChange }: PressedDayProps) {
  const state = useContext(RangeCalendarStateContext);
  const isPointerDown = useRef(false);
  const isTouch = useRef(false);
  const isDragging = state?.isDragging;
  const anchor = state?.anchorDate;
  // The drag of an end starts from the other end of the range.
  const draggedFrom = useRef<typeof anchor>(null);
  const endDrag = useEffectEvent(() => {
    if (!isPointerDown.current) state?.setDragging(false);
  });
  useEffect(() => {
    let timer: number | undefined;
    const dialog = bodyRef.current?.closest<HTMLElement>("[role=dialog]");
    const press = ({ pointerType }: PointerEvent) => {
      window.clearTimeout(timer);
      isPointerDown.current = true;
      isTouch.current = pointerType === "touch";
      // A day that is held takes the focus from a typed field. The keyboard goes
      // away then, and with more room another day would come under the finger.
      if (dialog && isTouch.current)
        dialog.style.maxHeight = `${dialog.offsetHeight}px`;
    };
    // React Aria ends a drag itself, but not when the browser takes over the
    // touch, for example to scroll. It goes first, and it can wait 80 ms for the
    // click.
    const release = () => {
      isPointerDown.current = false;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        dialog?.style.removeProperty("max-height");
        endDrag();
      }, 100);
    };
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    return () => {
      window.clearTimeout(timer);
      dialog?.style.removeProperty("max-height");
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
    };
  }, [bodyRef]);
  const settle = useEffectEvent(() => {
    if (isDragging) {
      // On touch React Aria starts a drag late, on a slow phone even after the
      // finger has left.
      endDrag();
      const { start, end } = state?.value ?? {};
      const isEnd =
        anchor && (start?.compare(anchor) === 0 || end?.compare(anchor) === 0);
      if (!isEnd) return;
      // A finger that starts on an end wants to scroll more often than to drag,
      // and React Aria would not wait to find out. A tap still starts a range.
      if (isTouch.current) {
        state?.setDragging(false);
        state?.setAnchorDate(null);
      } else draggedFrom.current ??= anchor;
      return;
    }
    // It has no result when it stops on the arrow of a month. A press on an end
    // sets an anchor of its own, also when that is the same day.
    if (anchor && anchor === draggedFrom.current) state?.setAnchorDate(null);
    else onChange(anchor?.toString());
    draggedFrom.current = null;
  });
  useEffect(() => {
    settle();
  }, [isDragging, anchor]);
  return null;
}

/** What stands in a calendar of one day and in one of a range. */
function Month() {
  const range = useContext(RangeCalendarStateContext);
  const isFirstOfPen = useRef(false);
  // React Aria marks the days up to the mouse or the focus as if they were
  // picked, also after a turn of the month.
  const picked = range?.isDragging ? null : range?.anchorDate;
  return (
    <>
      <div className={styles.head}>
        <AriaButton slot="previous" className={styles.turn}>
          <CaretLeftIcon aria-hidden className={styles.turnIcon} />
        </AriaButton>
        <Heading className={`lumio-text-label ${styles.month}`} />
        <AriaButton slot="next" className={styles.turn}>
          <CaretRightIcon aria-hidden className={styles.turnIcon} />
        </AriaButton>
      </div>
      <div className={styles.weeks}>
        <CalendarGrid weekdayStyle="short" className={styles.grid}>
          <CalendarGridHeader>
            {(day) => (
              <CalendarHeaderCell
                className={`lumio-text-caption ${styles.weekday}`}
              >
                {day}
              </CalendarHeaderCell>
            )}
          </CalendarGridHeader>
          <CalendarGridBody>
            {(date) => (
              <CalendarCell
                date={date}
                className={`lumio-text-body-m ${styles.day} ${picked && picked.compare(date) !== 0 ? styles.preview : ""}`}
                // React Aria starts a range with every pointer but a pen.
                onPointerDown={({ pointerType }) => {
                  isFirstOfPen.current =
                    pointerType === "pen" && range?.anchorDate === null;
                }}
                onClick={() => {
                  if (!isFirstOfPen.current) return;
                  isFirstOfPen.current = false;
                  range?.selectDate(date);
                  range?.setFocusedDate(date);
                  range?.setFocused(true);
                }}
              />
            )}
          </CalendarGridBody>
        </CalendarGrid>
      </div>
    </>
  );
}

/** The end that the next press in the calendar sets, or none when it is both. */
function findOneEnd(first: End, last: End): "first" | "last" | undefined {
  const hasNoFirst = first.date === null;
  if (hasNoFirst !== (last.date === null)) return hasNoFirst ? "last" : "first";
  if (Boolean(first.date) === Boolean(last.date)) return undefined;
  return first.date ? "last" : "first";
}

function toRange(
  start: End["date"],
  end: End["date"],
): { start: CalendarDate; end: CalendarDate } | null {
  if (!start || !end || start > end) return null;
  return { start: parseDate(start), end: parseDate(end) };
}

function findWrong(first: End, last: End) {
  const findUnfinished = ({ date }: End) =>
    date || date === null ? undefined : messages.unfinished;
  const isReversed = first.date && last.date && first.date > last.date;
  return {
    first: findUnfinished(first),
    last: isReversed ? reversedDaysMessage : findUnfinished(last),
  };
}
