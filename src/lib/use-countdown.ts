import { useSyncExternalStore } from "react";

/** Whole seconds left until a time in milliseconds, 0 when it is over. */
export function useCountdown(until: number): number {
  // Read from the clock at every tick, because timers stop while a computer
  // sleeps.
  return useSyncExternalStore(subscribeToClock, () =>
    Math.max(0, Math.ceil((until - Date.now()) / 1000)),
  );
}

// More often than once a second, so that a late tick never skips a number.
function subscribeToClock(onTick: () => void) {
  const timer = setInterval(onTick, 250);
  return () => clearInterval(timer);
}

export function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
