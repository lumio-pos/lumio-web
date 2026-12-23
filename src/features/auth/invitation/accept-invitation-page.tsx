import { useState } from "react";
import { AuthLayout } from "../components/auth-layout.tsx";
import { useLinkToken } from "../use-link-token.ts";
import { AcceptInvitationForm } from "./accept-invitation-form.tsx";
import {
  RefusedInvitation,
  type RefusalReason,
} from "./refused-invitation.tsx";

export function AcceptInvitationPage() {
  const token = useLinkToken();
  return (
    <AuthLayout panel="invitation">
      {token === null ? (
        <RefusedInvitation reason="link-not-valid" />
      ) : (
        <Invitation key={token} token={token} />
      )}
    </AuthLayout>
  );
}

function Invitation({ token }: { token: string }) {
  const [refusal, setRefusal] = useState<RefusalReason | null>(null);
  return refusal === null ? (
    <AcceptInvitationForm token={token} onRefused={setRefusal} />
  ) : (
    <RefusedInvitation reason={refusal} />
  );
}
