import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth-frame";
import { ActionForm, SubmitButton } from "@/components/form";
import { login } from "@/lib/actions/auth";
import { getProfile, homeFor } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage() {
  const profile = await getProfile();
  if (profile?.is_active) redirect(profile.must_change_password ? "/change-password" : homeFor(profile.role));
  return (
    <AuthFrame title="Log in" lead="Use the email and password your admin gave you.">
      <ActionForm action={login} className="flex flex-col gap-4">
        <label className="field">
          <span>Email</span>
          <input className="input" type="email" name="email" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Password</span>
          <input className="input" type="password" name="password" autoComplete="current-password" required />
        </label>
        <SubmitButton pending="Logging in…">Log in</SubmitButton>
      </ActionForm>
    </AuthFrame>
  );
}
