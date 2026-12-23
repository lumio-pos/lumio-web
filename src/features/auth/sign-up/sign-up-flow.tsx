import {
  createContext,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
  use,
  useRef,
  useState,
} from "react";
import { startRegistration } from "../../../lib/api/generated/endpoints.ts";
import { createRequestLimit } from "../request-limit.ts";
import type { refusedFieldMessages } from "../validation.ts";

export type SignUpDetails = {
  businessName: string;
  email: string;
  password: string;
};

/** What both pages of the sign-up share. */
type SignUpFlow = {
  /** Set once a code was asked for. */
  details?: SignUpDetails;
  /** The verify page was opened without the details, as after a reload. */
  isRestarted?: boolean;
  /** Why the API refused the details, which it checks only with the code. */
  refusal?: keyof typeof refusedFieldMessages;
};

type SignUpFlowState = [
  flow: SignUpFlow,
  setFlow: Dispatch<SetStateAction<SignUpFlow>>,
  /**
   * The codes that made the account, or may have: their answer is missing. A
   * ref, because no page shows them.
   */
  spentCodesRef: RefObject<Set<string>>,
];

const SignUpFlowContext = createContext<SignUpFlowState | null>(null);

/** Outlives the flow: the server counts on when a person leaves and comes back. */
export const codeRequests = createRequestLimit(60 * 60 * 1000);

const openRequests = new Map<string, Promise<void>>();

/** Sends nothing while the wait of the address runs. */
export function askForCode(email: string): Promise<void> {
  // The wait begins with the answer, so until then another press gets the same
  // request, also from a page that was opened again.
  const key = email.toLowerCase();
  const request =
    openRequests.get(key) ??
    sendRequest(email).finally(() => openRequests.delete(key));
  openRequests.set(key, request);
  return request;
}

async function sendRequest(email: string) {
  if (codeRequests.opensAt(email) > Date.now()) return;
  await startRegistration({ email });
  codeRequests.record(email);
}

/** Holds the password in React state only, so leaving the flow drops it. */
export function SignUpFlowProvider({ children }: { children: ReactNode }) {
  const [flow, setFlow] = useState<SignUpFlow>({});
  const spentCodesRef = useRef(new Set<string>());
  return (
    <SignUpFlowContext value={[flow, setFlow, spentCodesRef]}>
      {children}
    </SignUpFlowContext>
  );
}

export function useSignUpFlow(): SignUpFlowState {
  const state = use(SignUpFlowContext);
  if (state === null) throw new Error("Not inside SignUpFlowProvider");
  return state;
}
