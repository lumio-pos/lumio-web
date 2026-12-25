import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { readAllPages } from "../../lib/api/all-pages.ts";
import { importItems, listItems } from "../../lib/api/generated/endpoints.ts";
import type {
  ItemImportRowOutcome,
  Session,
} from "../../lib/api/generated/model/index.valibot.ts";
import { ApiError } from "../../lib/api/request.ts";
import {
  type FileRow,
  type ImportFile,
  openImportFile,
} from "./import-file.ts";

// The API takes 500 rows and 256 KiB in one call. This many always fit, however
// long their texts are.
const rowsPerCall = 250;
// Enough for one call over a slow connection.
const callTimeoutMs = 90_000;

/** As the refetch of a query answers, for `useRetry`. */
export type RunResult = { isSuccess: boolean };

/** What a new product can repeat, although the API takes it. */
export type ProductsBefore = {
  /** In lower case. */
  activeNames: ReadonlySet<string>;
  archivedBarcodes: ReadonlySet<string>;
};

type OpenFile = {
  name: string;
  /** Undefined while the browser opens it. */
  content?: ImportFile;
};

/** How far the rows of a file have come, and what the API has said about them. */
export type ProductImport = {
  phase: "checking" | "checked" | "importing" | "imported";
  rows: FileRow[];
  /** Whether those come in whose barcode seems to lack its zero. */
  takesShortBarcodes: boolean;
  /** How many rows the last run sends. */
  total: number;
  /** Those of them that have no answer yet. */
  left: FileRow[];
  /** By the line in the file. */
  outcomes: ReadonlyMap<number, ItemImportRowOutcome>;
  newCategories: string[];
  /** Of the time before the import. Undefined when the file has nothing new. */
  productsBefore: ProductsBefore | undefined;
};

/**
 * Opens a file, checks its rows and imports them, one call after another. A run
 * that failed goes on with the rows that have no answer: the API makes nothing
 * twice.
 */
export function useProductImport(session: Session) {
  /** Of the run that has not ended yet. */
  const controllerRef = useRef<AbortController>(undefined);
  const [file, setFile] = useState<OpenFile>();
  const [current, setCurrent] = useState<ProductImport>();
  const { mutateAsync, reset, error } = useMutation({
    // By default the whole file would outlive the page by five minutes.
    gcTime: 0,
    mutationFn: async (run: { from: ProductImport; signal: AbortSignal }) => {
      let state = run.from;
      while (state.phase === "checking" || state.phase === "importing") {
        state = await advance(state, run.signal);
        run.signal.throwIfAborted();
        setCurrent(state);
      }
    },
  });
  useEffect(() => () => controllerRef.current?.abort(), []);

  /** Whatever ran before stops. */
  function begin(): AbortController {
    controllerRef.current?.abort();
    controllerRef.current = new AbortController();
    return controllerRef.current;
  }

  async function run(
    from: ProductImport,
    controller: AbortController,
  ): Promise<RunResult> {
    setCurrent(from);
    try {
      await mutateAsync({ from, signal: controller.signal });
      return { isSuccess: true };
    } catch {
      return { isSuccess: false };
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = undefined;
      }
    }
  }

  async function goOn(from: ProductImport | undefined): Promise<RunResult> {
    // The second press of a double click comes before the page shows the first.
    if (!from || controllerRef.current) return { isSuccess: false };
    return run(from, begin());
  }

  return {
    file,
    current,
    /** Why the last run has stopped. */
    error,
    isChecking: current?.phase === "checking" && !error,
    isImporting: current?.phase === "importing" && !error,
    /** Takes the place of the file before, and asks the API about this one. */
    openFile: async (chosen: File) => {
      const controller = begin();
      reset();
      setCurrent(undefined);
      setFile({ name: chosen.name });
      const content = await openImportFile(
        chosen,
        session.permissions.includes("costs.view"),
      );
      // Another file can have been chosen in the meantime.
      if (controller.signal.aborted) return;
      setFile({ name: chosen.name, content });
      if ("problem" in content) return;
      const left = content.rows.filter(({ fault }) => !fault);
      await run(
        {
          phase: "checking",
          rows: content.rows,
          takesShortBarcodes: false,
          total: left.length,
          left,
          outcomes: new Map(),
          newCategories: [],
          productsBefore: undefined,
        },
        controller,
      );
    },
    takeShortBarcodes: (takesShortBarcodes: boolean) =>
      setCurrent((state) => state && { ...state, takesShortBarcodes }),
    /** Imports these rows of the file that was checked. */
    importRows: (left: FileRow[]) =>
      goOn(
        current && { ...current, phase: "importing", total: left.length, left },
      ),
    /** Goes on where the last run has stopped. */
    resume: () => goOn(current),
  };
}

async function advance(
  state: ProductImport,
  signal: AbortSignal,
): Promise<ProductImport> {
  if (state.left.length > 0) return sendNext(state, signal);
  if (state.phase === "importing") return { ...state, phase: "imported" };
  const hasNew = [...state.outcomes.values()].some(
    ({ status }) => status === "created",
  );
  return {
    ...state,
    phase: "checked",
    productsBefore: hasNew ? await readProductsBefore(signal) : undefined,
  };
}

async function sendNext(
  state: ProductImport,
  signal: AbortSignal,
): Promise<ProductImport> {
  const rows = state.left.slice(0, rowsPerCall);
  try {
    const { result } = await importItems(
      {
        isDryRun: state.phase === "checking",
        rows: rows.map(({ fields }) => fields),
      },
      { signal, timeoutMs: callTimeoutMs },
    );
    return withOutcomes(state, rows, result.rows, result.newCategories);
  } catch (error) {
    const refused = findRefused(error, rows);
    if (!refused) throw error;
    // The API stored none of the others either. They go again without it.
    return {
      ...state,
      rows: state.rows.map((row) =>
        row.line === refused.line
          ? { ...row, fault: { reason: "refused" } }
          : row,
      ),
      left: state.left.filter(({ line }) => line !== refused.line),
    };
  }
}

/** The row that made the API refuse the whole call. */
function findRefused(error: unknown, rows: FileRow[]): FileRow | undefined {
  if (!(error instanceof ApiError)) return undefined;
  for (const { code, field } of error.errors) {
    const [, index] = /^rows\.(\d+)\./.exec(field) ?? [];
    if (code === "E-100005" && index) return rows.at(Number(index));
  }
  return undefined;
}

function withOutcomes(
  state: ProductImport,
  rows: FileRow[],
  answers: ItemImportRowOutcome[],
  newCategories: string[],
): ProductImport {
  const outcomes = new Map(state.outcomes);
  rows.forEach(({ line }, index) => {
    const answer = answers[index];
    const checked = outcomes.get(line);
    // What the check has shown stays. A row whose first answer got lost would
    // turn from new into unchanged.
    const isAsShown = checked && answer.status !== "skipped";
    outcomes.set(
      line,
      isAsShown ? { ...checked, itemId: answer.itemId } : answer,
    );
  });
  const answered = new Set(rows.map(({ line }) => line));
  // Each call names those that are new to it. Letter case is ignored.
  const known = new Set(state.newCategories.map((name) => name.toLowerCase()));
  return {
    ...state,
    outcomes,
    left: state.left.filter(({ line }) => !answered.has(line)),
    newCategories: [
      ...state.newCategories,
      ...newCategories.filter((name) => !known.has(name.toLowerCase())),
    ],
  };
}

async function readProductsBefore(
  signal: AbortSignal,
): Promise<ProductsBefore> {
  const { rows } = await readAllPages(
    (page) =>
      // By name, a new one could move a product to another page.
      listItems(
        { isIngredient: false, sort: "createdAt", ...page },
        { signal },
      ),
    { maxPages: Infinity },
  );
  return {
    activeNames: new Set(
      rows.flatMap(({ isActive, name }) =>
        isActive ? [name.toLowerCase()] : [],
      ),
    ),
    archivedBarcodes: new Set(
      rows.flatMap(({ isActive, barcode }) =>
        !isActive && barcode ? [barcode] : [],
      ),
    ),
  };
}
