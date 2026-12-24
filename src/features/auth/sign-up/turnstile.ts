const scriptUrl =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// A release is built with the key of app.lumiopos.com (docs/deploy.md). This one
// is for tests and local work, and lets everybody pass.
const siteKey =
  import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "1x00000000000000000000AA";
// As long as a request to the API.
const longestWaitMs = 30_000;

type Appearance = "always" | "interaction-only";

/** The part of the script of Cloudflare that the app uses. */
export type Turnstile = {
  render(container: HTMLElement, options: TurnstileOptions): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
};
export type TurnstileOptions = {
  sitekey: string;
  appearance: Appearance;
  language: string;
  theme: "light";
  size: "flexible" | "compact";
  "response-field": boolean;
  callback(token: string): void;
  "expired-callback"(): void;
  "error-callback"(): void;
  "before-interactive-callback"(): void;
  "after-interactive-callback"(): void;
};

declare global {
  interface ImportMetaEnv {
    readonly VITE_TURNSTILE_SITE_KEY?: string;
  }
  interface Window {
    turnstile?: Turnstile;
  }
}

/** Why there is no token. */
export class ChallengeError extends Error {
  readonly reason: "unavailable" | "unsolved" | "failed";

  constructor(reason: ChallengeError["reason"]) {
    super(`The Turnstile challenge is ${reason}`);
    this.name = "ChallengeError";
    this.reason = reason;
  }
}

/** The token, or why there is none. */
type Outcome = string | ChallengeError;

let loading: Promise<Turnstile | undefined> | undefined;
let failures = 0;

/** Resolves without the script when something keeps it away. */
function loadTurnstile(): Promise<Turnstile | undefined> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve) => {
    const script = document.createElement("script");
    const finish = () => {
      clearTimeout(timer);
      loading = undefined;
      // What an ad blocker or the sign-in page of a network puts in its place
      // loads without an error.
      if (!window.turnstile) {
        failures += 1;
        script.remove();
      }
      resolve(window.turnstile);
    };
    // Without an answer from the network neither event comes.
    const timer = setTimeout(finish, longestWaitMs);
    // With the same address the browser gives the next script the request that
    // still hangs.
    script.src = failures === 0 ? scriptUrl : `${scriptUrl}&retry=${failures}`;
    script.onload = finish;
    script.onerror = finish;
    document.head.append(script);
  });
  return loading;
}

export type Challenge = ReturnType<typeof createChallenge>;

/**
 * Asks Cloudflare whether a person is at the page. The answer is a token that
 * works once and for 5 minutes, so each request needs a new one. With the
 * appearance "always" the challenge shows from the start. The other one begins
 * when a request needs it, and shows only to a person who has to act.
 */
export function createChallenge(
  appearance: Appearance,
  onUnavailable?: (error: ChallengeError) => void,
) {
  let container: HTMLElement | null = null;
  let widgetId: string | null = null;
  // Null while the challenge runs.
  let outcome: Outcome | null = null;
  let waiting: ((outcome: Outcome) => void) | null = null;

  function end(newOutcome: Outcome) {
    outcome = newOutcome;
    waiting?.(newOutcome);
  }

  async function start() {
    outcome = null;
    if (widgetId !== null) {
      window.turnstile?.reset(widgetId);
      return;
    }
    const turnstile = await loadTurnstile();
    if (!turnstile) {
      const error = new ChallengeError("unavailable");
      end(error);
      onUnavailable?.(error);
      return;
    }
    // The page may be gone by now, or an earlier start has made the widget.
    if (container === null || widgetId !== null) return;
    widgetId = turnstile.render(container, {
      sitekey: siteKey,
      appearance,
      language: "id",
      theme: "light",
      // The other size needs a width of 300 pixels.
      size: container.clientWidth < 300 ? "compact" : "flexible",
      "response-field": false,
      callback: end,
      // The widget gets the next one by itself.
      "expired-callback": () => {
        outcome = null;
      },
      // Returns nothing, so that Cloudflare writes its code to the console.
      "error-callback": () => end(new ChallengeError("failed")),
      "before-interactive-callback": () => end(new ChallengeError("unsolved")),
      // The token can be there already.
      "after-interactive-callback": () => {
        if (outcome instanceof ChallengeError) outcome = null;
      },
    });
  }

  function remove() {
    if (widgetId !== null) window.turnstile?.remove(widgetId);
    widgetId = null;
  }

  /** The ref of the element that gets the widget. */
  function show(element: HTMLDivElement) {
    container = element;
    if (appearance === "always") void start();
    return () => {
      container = null;
      remove();
      end(new ChallengeError("unavailable"));
    };
  }

  async function nextToken(): Promise<string> {
    const hasFailed =
      outcome instanceof ChallengeError && outcome.reason !== "unsolved";
    if (widgetId === null || hasFailed) void start();
    const timer = setTimeout(
      () => end(new ChallengeError("unavailable")),
      longestWaitMs,
    );
    const result =
      outcome ??
      (await new Promise<Outcome>((resolve) => {
        waiting = resolve;
      }));
    clearTimeout(timer);
    waiting = null;
    if (result instanceof ChallengeError) throw result;
    return result;
  }

  /** Sends a request as soon as there is a token for it. */
  async function withToken(send: (token: string) => Promise<unknown>) {
    const token = await nextToken();
    try {
      await send(token);
    } catch (error) {
      // For the next try. After a success nobody needs the widget any more.
      void start();
      throw error;
    }
    remove();
  }

  return { show, start, withToken };
}
