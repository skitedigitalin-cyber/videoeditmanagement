"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/requests";

type Action = (state: ActionState, form: FormData) => Promise<ActionState>;

// The one client piece every form shares: runs a server action, shows its error/ok message,
// and disables the button while it runs. Works without JS too (plain form POST).
export function ActionForm({
  action,
  children,
  className,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.error && <p role="alert" className="notice notice-error w-full min-w-0 col-span-full">{state.error}</p>}
      {state?.ok && <p role="status" className="notice notice-ok w-full min-w-0 col-span-full">{state.ok}</p>}
    </form>
  );
}

export function SubmitButton({
  children,
  pending: pendingText,
  className = "btn btn-primary",
  name,
  value,
}: {
  children: React.ReactNode;
  pending?: string;
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-disabled={pending} name={name} value={value}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}
