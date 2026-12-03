import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { ActionForm, SubmitButton } from "@/components/form";
import { changePassword } from "@/lib/actions/auth";
import { getProfile } from "@/lib/auth";

export const metadata: Metadata = { title: "Choose a password" };

export default async function ChangePasswordPage() {
  const profile = await getProfile();
  if (!profile?.is_active) redirect("/login");

  return (
    <AuthFrame
      title={`Welcome, ${profile.full_name.split(" ")[0]}`}
      lead="You logged in with a temporary password. Pick your own to continue."
    >
      <ActionForm action={changePassword} className="flex flex-col gap-4">
        <label className="field">
          <span>New password</span>
          <input className="input" type="password" name="password" autoComplete="new-password" minLength={10} required />
          <small>At least 10 characters.</small>
        </label>
        <label className="field">
          <span>Type it again</span>
          <input className="input" type="password" name="confirm" autoComplete="new-password" minLength={10} required />
        </label>
        <SubmitButton pending="Saving…">Save password</SubmitButton>
      </ActionForm>
    </AuthFrame>
  );
}
