import type {
  Turnstile,
  TurnstileOptions,
} from "../features/auth/sign-up/turnstile.ts";

/** Stands in for the script of Cloudflare, with one widget at a time. */
export function fakeTurnstile() {
  let widget: TurnstileOptions | null = null;
  let tokens = 0;
  let isPassing = true;

  const pass = () => widget?.callback(`token-${++tokens}`);
  const begin = () => {
    if (isPassing) queueMicrotask(pass);
  };
  const turnstile: Turnstile = {
    render: (_container, options) => {
      widget = options;
      begin();
      return "widget";
    },
    reset: begin,
    remove: () => {
      widget = null;
    },
  };
  return {
    turnstile,
    hasWidget: () => widget !== null,
    /** From now on the test says how a challenge ends. Until then all pass. */
    takeOver: () => {
      isPassing = false;
    },
    pass,
    expire: () => widget?.["expired-callback"](),
    fail: () => widget?.["error-callback"](),
    askPerson: () => widget?.["before-interactive-callback"](),
  };
}
