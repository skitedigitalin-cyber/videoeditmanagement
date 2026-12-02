import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/form";
import { createUser, resetPassword, setActive } from "@/lib/actions/users";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/requests";
import { PageHeader } from "@/components/shell";

export const metadata: Metadata = { title: "Team and creators" };

export default async function UsersPage() {
  const me = await requireRole("admin");
  const supabase = await createClient();
  const { data: people } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, is_active, must_change_password, created_at")
    .order("role")
    .order("full_name");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader center label="Team" title="Editors and creators" lead="Add people, reset passwords, switch accounts off. Nobody signs up on their own." />

      <section className="panel flex flex-col gap-4 p-4 md:p-6" aria-labelledby="add-title">
        <div>
          <h2 id="add-title" className="section-title">Add a person</h2>
          <p className="text-muted">We make a temporary password. Send it to them privately; they pick their own on first login.</p>
        </div>
        <ActionForm action={createUser} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <label className="field">
            <span>Full name</span>
            <input name="full_name" className="input" required maxLength={120} autoComplete="off" />
          </label>
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" className="input" required autoComplete="off" />
          </label>
          <label className="field">
            <span>Phone (optional)</span>
            <input name="phone" type="tel" className="input" maxLength={20} autoComplete="off" />
          </label>
          <label className="field">
            <span>Role</span>
            <select name="role" className="input" defaultValue="influencer">
              <option value="influencer">Creator: files videos</option>
              <option value="admin">Editor: sees and edits everything</option>
            </select>
          </label>
          <div className="md:col-span-2">
            <SubmitButton pending="Adding…">Add person</SubmitButton>
          </div>
        </ActionForm>
      </section>

      <section aria-labelledby="people-title" className="flex flex-col gap-3">
        <h2 id="people-title" className="section-title">Everyone</h2>
        <ul className="panel divide-y divide-rule">
          {(people ?? []).map((p) => (
            <li key={p.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <p className="font-semibold">
                  <span className={p.is_active ? "" : "text-muted line-through"}>{p.full_name}</span>
                  <span className="ml-2 text-sm font-normal text-muted">{p.role === "admin" ? "Editor" : "Creator"}</span>
                </p>
                <p className="break-all text-sm text-muted">{p.email}{p.phone ? `, ${p.phone}` : ""}</p>
                <p className="text-sm text-muted">
                  Added {formatDate(p.created_at)}
                  {!p.is_active && ", switched off"}
                  {p.is_active && p.must_change_password && ", hasn't set a password yet"}
                </p>
              </div>
              {p.id !== me.id && (
                <div className="flex flex-col gap-2 md:items-end">
                  <div className="flex flex-wrap gap-2">
                    <ActionForm action={resetPassword}>
                      <input type="hidden" name="user_id" value={p.id} />
                      <SubmitButton className="btn btn-quiet" pending="Resetting…">Reset password</SubmitButton>
                    </ActionForm>
                    <ActionForm action={setActive}>
                      <input type="hidden" name="user_id" value={p.id} />
                      <input type="hidden" name="active" value={String(!p.is_active)} />
                      <SubmitButton className={p.is_active ? "btn btn-danger" : "btn btn-quiet"} pending="Saving…">
                        {p.is_active ? "Switch off" : "Switch on"}
                      </SubmitButton>
                    </ActionForm>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
