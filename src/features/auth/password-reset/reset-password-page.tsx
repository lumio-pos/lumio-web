import { useState } from "react";
import { AuthLayout } from "../components/auth-layout.tsx";
import { useLinkToken } from "../use-link-token.ts";
import { DeadLink } from "./dead-link.tsx";
import { ResetPasswordForm } from "./reset-password-form.tsx";

export function ResetPasswordPage() {
  const token = useLinkToken();
  const [deadToken, setDeadToken] = useState<string | null>(null);

  return (
    <AuthLayout panel="back-office">
      {token === null || token === deadToken ? (
        <DeadLink />
      ) : (
        <ResetPasswordForm
          key={token}
          token={token}
          onDeadLink={() => setDeadToken(token)}
        />
      )}
    </AuthLayout>
  );
}
