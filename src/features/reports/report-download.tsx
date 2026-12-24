import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { defineMessages, FormattedMessage } from "react-intl";
import { FailureBanner } from "../../components/failure-banner.tsx";
import { StatusBanner } from "../../components/ui/status-banner/status-banner.tsx";
import { getExportReportUrl } from "../../lib/api/generated/endpoints.ts";
import type {
  ExportReportParams,
  ReportKind,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError, type CsvFile, requestCsv } from "../../lib/api/request.ts";

const messages = defineMessages({
  busy: {
    id: "reports.download.busy",
    defaultMessage: "Unduhan lain masih berjalan. Coba lagi sebentar lagi.",
  },
  broken: {
    id: "reports.download.broken",
    defaultMessage: "Unduhan terputus. Coba lagi.",
  },
});

type Download = { report: ReportKind; params: ExportReportParams };
type Started = Download & { signal: AbortSignal };

/** Saves a report as a CSV file. */
export function useReportDownload() {
  const controllerRef = useRef<AbortController>(undefined);
  // Who leaves the page gives the file up. The API makes one at a time, and the
  // next one would wait for it.
  useEffect(() => () => controllerRef.current?.abort(), []);
  const { mutate, error, isPending } = useMutation({
    mutationFn: async ({ report, params, signal }: Started) => {
      const url = getExportReportUrl(report, params);
      save(await requestCsv(url, signal));
    },
    onSettled: () => {
      controllerRef.current = undefined;
    },
  });
  return { start, error, isPending };

  function start(download: Download) {
    // The second press of a double click comes before the button is busy.
    if (controllerRef.current) return;
    controllerRef.current = new AbortController();
    mutate({ ...download, signal: controllerRef.current.signal });
  }
}

function save({ name, content }: CsvFile) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(content);
  link.download = name;
  link.click();
  // The browser still reads the content for a moment after the press.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** Says why there is no file. */
export function DownloadFailed({ error }: { error: Error | null }) {
  const isBusy = error instanceof ApiError && error.hasCode("E-600003");
  const isBroken = error instanceof ApiError && error.status === null;
  if (!isBusy && !isBroken) return <FailureBanner error={error} />;
  return (
    <StatusBanner tone="error">
      <FormattedMessage {...(isBusy ? messages.busy : messages.broken)} />
    </StatusBanner>
  );
}
