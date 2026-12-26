type Values = Record<string, string | number | boolean>;
type Text = string | ((values: Values) => string);

// React Aria has no Indonesian texts and would speak English. It looks here
// before it takes its own. A package that is missing here throws at the first
// render, and a missing text only when it is needed. So whoever adds a part of
// React Aria adds all texts of its package.
const texts: Record<string, Record<string, Text>> = {
  // The hidden button that closes a menu or a drawer. Not "Tutup", because the
  // visible button of the drawer has that name.
  "@react-aria/overlays": { dismiss: "Kembali ke halaman" },
  "@react-aria/menu": {
    longPressMessage:
      "Tekan lama, atau tekan Alt dan panah bawah, untuk membuka menu",
  },
  "@react-aria/searchfield": { "Clear search": "Hapus pencarian" },
  "@react-aria/combobox": {
    buttonLabel: "Tampilkan pilihan",
    listboxLabel: "Pilihan",
    countAnnouncement: ({ optionCount }) => `${optionCount} pilihan.`,
    selectedAnnouncement: ({ optionText }) => `${optionText}, terpilih`,
    focusAnnouncement: ({
      isGroupChange,
      groupTitle,
      groupCount,
      optionText,
      isSelected,
    }) =>
      (isGroupChange ? `Masuk ke ${groupTitle}, ${groupCount} pilihan. ` : "") +
      optionText +
      (isSelected ? ", terpilih" : ""),
  },
  "@react-aria/datepicker": {
    era: "era",
    year: "tahun",
    month: "bulan",
    day: "tanggal",
    hour: "jam",
    minute: "menit",
    second: "detik",
    dayPeriod: "AM/PM",
    calendar: "Kalender",
    startDate: "Tanggal awal",
    endDate: "Tanggal akhir",
    weekday: "hari",
    timeZoneName: "zona waktu",
    selectedDateDescription: ({ date }) => `Tanggal terpilih: ${date}`,
    selectedRangeDescription: ({ startDate, endDate }) =>
      `Rentang terpilih: ${startDate} sampai ${endDate}`,
    selectedTimeDescription: ({ time }) => `Jam terpilih: ${time}`,
  },
  "@react-aria/calendar": {
    previous: "Bulan sebelumnya",
    next: "Bulan berikutnya",
    selectedDateDescription: ({ date }) => `Tanggal terpilih: ${date}`,
    selectedRangeDescription: ({ dateRange }) =>
      `Rentang terpilih: ${dateRange}`,
    todayDate: ({ date }) => `Hari ini, ${date}`,
    todayDateSelected: ({ date }) => `Hari ini, ${date}, terpilih`,
    dateSelected: ({ date }) => `${date}, terpilih`,
    startRangeSelectionPrompt: "Tekan untuk mulai memilih rentang tanggal",
    finishRangeSelectionPrompt: "Tekan untuk selesai memilih rentang tanggal",
    minimumDate: "Tanggal pertama yang bisa dipilih",
    maximumDate: "Tanggal terakhir yang bisa dipilih",
    dateRange: ({ startDate, endDate }) => `${startDate} sampai ${endDate}`,
  },
  "@react-aria/spinbutton": { Empty: "Kosong" },
  "@react-stately/datepicker": {
    rangeUnderflow: ({ minValue }) =>
      `Pilih tanggal ${minValue} atau sesudahnya.`,
    rangeOverflow: ({ maxValue }) =>
      `Pilih tanggal ${maxValue} atau sebelumnya.`,
    rangeReversed: "Tanggal awal tidak boleh setelah tanggal akhir.",
    unavailableDate: "Tanggal ini tidak bisa dipilih.",
  },
  // The others in this package belong to a table with resizable columns, a drop
  // zone, colours and a list of steps.
  "react-aria-components": { selectPlaceholder: "Pilih" },
};

Object.assign(window, {
  [Symbol.for("react-aria.i18n.locale")]: "id-ID",
  [Symbol.for("react-aria.i18n.strings")]: texts,
});

// Without an import or an export its types would be global.
export {};
