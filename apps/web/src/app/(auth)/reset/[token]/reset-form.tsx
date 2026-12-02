"use client";

import { useActionState } from "react";

import { resetPassword, type FormState } from "@/app/actions/auth";
import { Field, FormError, Submit } from "@/components/app/field";

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState<FormState | undefined, FormData>(
    resetPassword,
    undefined,
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <FormError>{state?.error}</FormError>

      {/* Which account, and the proof. Nothing about who this is comes from
          the form — an email field here would let anybody holding one link
          set anybody else's password. */}
      <input type="hidden" name="token" value={token} />

      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        error={state?.fields?.password}
        hint="At least 10 characters."
      />

      <Submit pendingLabel="Setting it…">Set password and sign in</Submit>
    </form>
  );
}
