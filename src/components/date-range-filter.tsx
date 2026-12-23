import { endOfMonth, parseDate, startOfMonth } from "@internationalized/date";
import {
  CaretDownIcon,
  CheckIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { type Ref, useEffect, useRef, useState } from "react";
import {
  Button as AriaButton,
  DateField,
  type DateFieldRenderProps,
  DateInput,
  DateSegment,
  type DateValue,
  Dialog,
  DialogTrigger,
  FieldError,
  Label,
  Popover,
  Toolbar,
  VisuallyHidden,
} from "react-aria-components";
import {
  defineMessage,
  defineMessages,
  FormattedMessage,
  type IntlShape,
  useIntl,
} from "react-intl";
import { addDays } from "../lib/business-date.ts";
import { formatDates } from "../lib/format.ts";
import styles from "./date-range-filter.module.css";
import { Button } from "./ui/button/button.tsx";
import menuStyles from "./ui/menu/menu.module.css";

const messages = defineMessages({
  presets: {
    id: "app.dateRange.presets",
    defaultMessage: "Pilihan cepat",
  },
  today: { id: "app.dateRange.today", defaultMessage: "Hari ini" },
  yesterday: { id: "app.dateRange.yesterday", defaultMessage: "Kemarin" },
  last7Days: {
    id: "app.dateRange.last7Days",
    defaultMessage: "7 hari terakhir",
  },
  last30Days: {
    id: "app.dateRange.last30Days",
    defaultMessage: "30 hari terakhir",
  },
  thisMonth: { id: "app.dateRange.thisMonth", defaultMessage: "Bulan ini" },
  lastMonth: { id: "app.dateRange.lastMonth", defaultMessage: "Bulan lalu" },
  from: { id: "app.dateRange.from", defaultMessage: "Dari" },
  to: { id: "app.dateRange.to", defaultMessage: "Sampai" },
  cancel: { id: "app.dateRange.cancel", defaultMessage: "Batal" },
  apply: { id: "app.dateRange.apply", defaultMessage: "Terapkan" },
  missing: { id: "app.dateRange.missing", defaultMessage: "Isi tanggalnya." },
  reversed: {
    id: "app.dateRange.reversed",
    defaultMessage: "Tanggal awal tidak boleh setelah tanggal akhir.",
  },
  afterToday: {
    id: "app.dateRange.afterToday",
    defaultMessage: "Pilih tanggal sampai hari ini.",
  },
});
const daysMessage = defineMessage<{ days: number }>({
  id: "app.dateRange.days",
  defaultMessage: "{days, number} hari",
});
const tooLongMessage = defineMessage<{ days: number }>({
  id: "app.dateRange.tooLong",
  defaultMessage: "Maksimal {days, number} hari dalam satu laporan.",
});

/** Business dates such as "2026-12-20", both ends included. */
export type DateRange = { from: string; to: string };

type DateRangeFilterProps = {
  /** Read by screen readers only. */
  label: string;
  /** None means all dates, and needs `allLabel`. */
  value?: DateRange;
  onChange: (range: DateRange | undefined) => void;
  /**
   * The first and the last date that the outlets call today. They differ while
   * a new day has started in some of them only.
   */
  today: DateRange;
  /** Both ends count. */
  maxDays?: number;
  /** Adds the choice of no limit, such as "Semua tanggal". */
  allLabel?: string;
  /** What to know about the dates, under the fields. */
  hint?: string;
  /** The button, so that another part of the page can open the filter. */
  ref?: Ref<HTMLButtonElement>;
};

/** As wide as the element around it. */
export function DateRangeFilter({
  label,
  value,
  allLabel,
  ref,
  ...panelProps
}: DateRangeFilterProps) {
  const intl = useIntl();
  return (
    <DialogTrigger>
      <div className={styles.box}>
        <AriaButton ref={ref} className={`lumio-text-body-l ${styles.field}`}>
          <span className={styles.text}>
            {value ? formatDates(intl, value.from, value.to) : allLabel}
            {value && (
              <span className={styles.days}>
                {" · "}
                {intl.formatMessage(daysMessage, { days: countDays(value) })}
              </span>
            )}
          </span>
          <VisuallyHidden>{label}</VisuallyHidden>
          <CaretDownIcon aria-hidden className={styles.icon} />
        </AriaButton>
      </div>
      <Popover
        offset={4}
        placement="bottom start"
        className={`${menuStyles.menu} ${styles.popover}`}
      >
        <Dialog aria-label={label} className={styles.dialog}>
          {({ close }) => (
            <Panel
              {...panelProps}
              value={value}
              allLabel={allLabel}
              onClose={close}
            />
          )}
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

type PanelProps = Omit<DateRangeFilterProps, "label" | "ref"> & {
  onClose: () => void;
};

/** Mounted each time the filter opens, so its fields start with the value. */
function Panel({
  value,
  onChange,
  today,
  maxDays,
  allLabel,
  hint,
  onClose,
}: PanelProps) {
  const intl = useIntl();
  const formRef = useRef<HTMLFormElement>(null);
  const [from, setFrom] = useState(value?.from);
  const [to, setTo] = useState(value?.to);
  const [isChecked, setIsChecked] = useState(false);
  const errors = isChecked
    ? findErrors(intl, { from, to, today, maxDays })
    : undefined;

  const presets = [
    ...(allLabel ? [{ name: allLabel, range: undefined }] : []),
    ...presetRanges(today).map(({ id, range }) => ({
      name: intl.formatMessage(messages[id]),
      range,
    })),
  ];
  // Only one of them: on the first of a month two have the same dates.
  const chosen = presets.find(
    ({ range }) => range?.from === value?.from && range?.to === value?.to,
  );

  const apply = (range: DateRange | undefined) => {
    onChange(range);
    onClose();
  };
  const submit = () => {
    const wrong = findErrors(intl, { from, to, today, maxDays });
    if (from && to && !wrong.from && !wrong.to) {
      apply({ from, to });
      return;
    }
    setIsChecked(true);
    const fields = formRef.current?.querySelectorAll("[role=group]");
    const firstWrong = fields?.[wrong.from ? 0 : 1];
    firstWrong?.querySelector<HTMLElement>("[role=spinbutton]")?.focus();
  };

  return (
    <>
      <Toolbar
        orientation="vertical"
        aria-label={intl.formatMessage(messages.presets)}
        className={styles.presets}
      >
        {presets.map((preset) => (
          <AriaButton
            key={preset.name}
            autoFocus={preset === (chosen ?? presets[0])}
            aria-pressed={preset === chosen}
            data-selected={preset === chosen || undefined}
            onPress={() => apply(preset.range)}
            className={`lumio-text-body-m ${menuStyles.item} ${styles.preset}`}
          >
            <span className={menuStyles.text}>{preset.name}</span>
            {preset === chosen && (
              <CheckIcon aria-hidden className={menuStyles.icon} />
            )}
          </AriaButton>
        ))}
      </Toolbar>
      <form
        ref={formRef}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        className={styles.custom}
      >
        <DateInputField
          label={intl.formatMessage(messages.from)}
          defaultValue={value?.from}
          onChange={setFrom}
          onEnter={submit}
          error={errors?.from}
        />
        <DateInputField
          label={intl.formatMessage(messages.to)}
          defaultValue={value?.to}
          onChange={setTo}
          onEnter={submit}
          error={errors?.to}
        />
        {hint && <p className={`lumio-text-caption ${styles.hint}`}>{hint}</p>}
        <div className={styles.actions}>
          <Button variant="secondary" size="small" onPress={onClose}>
            <FormattedMessage {...messages.cancel} />
          </Button>
          <Button type="submit" size="small">
            <FormattedMessage {...messages.apply} />
          </Button>
        </div>
      </form>
    </>
  );
}

type DateInputFieldProps = {
  label: string;
  defaultValue?: string;
  /** Gets the date that the field shows, or nothing while that is none. */
  onChange: (date: string | undefined) => void;
  onEnter: () => void;
  error?: string;
};

function DateInputField({
  label,
  defaultValue,
  onChange,
  onEnter,
  error,
}: DateInputFieldProps) {
  const typedIn = useRef<EventTarget>(null);
  return (
    <DateField
      defaultValue={defaultValue ? parseDate(defaultValue) : undefined}
      // The parts of a date are no inputs, so Enter does not send the form.
      onKeyDown={(event) => {
        if (event.key === "Enter") onEnter();
        else if (/^\d$/.test(event.key)) typedIn.current = event.target;
        // Not after a part that was full and has moved on by itself.
        else if (event.key === "/" && typedIn.current === event.target) {
          const slash = (event.target as Element).nextElementSibling;
          const nextPart = slash?.nextElementSibling;
          if (nextPart instanceof HTMLElement) nextPart.focus();
        }
        // Otherwise React Aria keeps Escape from the panel.
        else event.continuePropagation();
      }}
      isInvalid={Boolean(error)}
      validationBehavior="aria"
      className={styles.dateField}
    >
      {({ state }) => (
        <>
          <ShownDate state={state} onChange={onChange} />
          <Label className="lumio-text-body-m">{label}</Label>
          <DateInput className={`lumio-text-body-l ${styles.dateInput}`}>
            {(segment) => (
              <DateSegment segment={segment} className={styles.segment} />
            )}
          </DateInput>
          <FieldError className={`lumio-text-body-m ${styles.error}`}>
            <WarningCircleIcon aria-hidden className={styles.errorIcon} />
            {error}
          </FieldError>
        </>
      )}
    </DateField>
  );
}

type ShownDateProps = Pick<DateFieldRenderProps, "state"> &
  Pick<DateInputFieldProps, "onChange">;

/**
 * React Aria itself keeps the date from before, and says nothing, while a part
 * is empty or the month has no such day.
 */
function ShownDate({ state: { segments, value }, onChange }: ShownDateProps) {
  const isShown = segments.every(
    ({ type, text }) =>
      (type !== "day" && type !== "month" && type !== "year") ||
      Number(text) === value?.[type],
  );
  const date = isShown && value ? toBusinessDate(value) : undefined;
  useEffect(() => onChange(date), [date, onChange]);
  return null;
}

function presetRanges({ from, to }: DateRange) {
  const lastDay = parseDate(to);
  const firstOfMonth = startOfMonth(lastDay);
  const lastMonth = firstOfMonth.subtract({ months: 1 });
  return [
    { id: "today", range: { from, to } },
    {
      id: "yesterday",
      range: { from: addDays(from, -1), to: addDays(to, -1) },
    },
    { id: "last7Days", range: { from: addDays(from, -6), to } },
    { id: "last30Days", range: { from: addDays(from, -29), to } },
    { id: "thisMonth", range: { from: firstOfMonth.toString(), to } },
    {
      id: "lastMonth",
      range: {
        from: lastMonth.toString(),
        to: endOfMonth(lastMonth).toString(),
      },
    },
  ] as const;
}

type Entry = Partial<DateRange> & {
  today: DateRange;
  maxDays?: number;
};

function findErrors(
  intl: IntlShape,
  { from, to, today, maxDays }: Entry,
): { from?: string; to?: string } {
  if (!from || !to) {
    const missing = intl.formatMessage(messages.missing);
    return { from: from ? undefined : missing, to: to ? undefined : missing };
  }
  if (from > to) {
    return { from: intl.formatMessage(messages.reversed) };
  }
  if (to > today.to) {
    return { to: intl.formatMessage(messages.afterToday) };
  }
  if (maxDays !== undefined && countDays({ from, to }) > maxDays) {
    return { to: intl.formatMessage(tooLongMessage, { days: maxDays }) };
  }
  return {};
}

/**
 * Somebody who types 14/12/26 means 2026, and not a year of the Romans. A year
 * like 202 is not finished.
 */
function toBusinessDate(date: DateValue): string | undefined {
  const year = date.year < 100 ? date.year + 2000 : date.year;
  return year < 2000 ? undefined : date.set({ year }).toString();
}

function countDays({ from, to }: DateRange): number {
  return parseDate(to).compare(parseDate(from)) + 1;
}
