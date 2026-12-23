import { createContext, type ReactNode, use, useState } from "react";

const RequestedEmailContext = createContext<
  [email: string, setEmail: (email: string) => void]
>(["", () => {}]);

/** Holds the address between the form and the sent page. A reload drops it. */
export function ForgotPasswordFlow({ children }: { children: ReactNode }) {
  return (
    <RequestedEmailContext value={useState("")}>
      {children}
    </RequestedEmailContext>
  );
}

export function useRequestedEmail() {
  return use(RequestedEmailContext);
}
