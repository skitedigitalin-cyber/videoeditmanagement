import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/form";
import { createUser, editUser, removeUser, resetPassword, setActive } from "@/lib/actions/users";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/requests";
import { PageHeader } from "@/components/shell";
import { Pager } from "@/components/request-ui";

export const metadata: Metadata = { title: "Team and creators" };

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireRole("admin");
  const supabase = await createClient();
  const params = await searchParams;
  const requested = typeof params.page === "string" ? Number(params.page) : 1;
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, 1000000) : 1;
  const pageSize = 25;
  const { data: people, count, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, is_active, must_change_password, created_at", { count: "exact" })
    .order("role")
    .order("full_name")
    .order("id")
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error) throw new Error("Could not load team accounts.");

  return (
    <div className="flex flex-col gap-8">
      <PageHeader center label="Team" title="Editors and creators" lead="Add people, reset passwords, switch accounts off. Nobody signs up on their own." />

      <section className="panel flex flex-col gap-4 p-4 md:p-6" aria-labelledby="add-title">
        <div>
          <h2 id="add-title" className="section-title">Add a person</h2>
          <p className="text-muted">Choose their temporary password and share it privately. They change it on first login.</p>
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
              <option value="editor">Editor: works on assigned requests</option>
            </select>
          </label>
          <div className="md:col-span-2">
            <label className="field mb-4">
              <span>Temporary password</span>
              <input name="password" type="password" className="input" autoComplete="new-password" minLength={10} maxLength={128} required />
              <small>At least 10 characters.</small>
            </label>
            <SubmitButton pending="Adding…">Add person</SubmitButton>
          </div>
        </ActionForm>
      </section>

      <section aria-labelledby="people-title" className="flex flex-col gap-3">
        <h2 id="people-title" className="section-title">Everyone</h2>
        <ul className="panel divide-y divide-rule">
          {(people ?? []).map((p) => (
            <li key={p.id} className="flex flex-col gap-6 p-5 md:p-8">
              <div className="min-w-0">
                <p className="font-semibold">
                  <span className={p.is_active ? "" : "text-muted line-through"}>{p.full_name}</span>
                  <span className="ml-2 text-sm font-normal text-muted">
                    {p.role === "admin" ? "Admin" : p.role === "editor" ? "Editor" : "Creator"}
                  </span>
                </p>
                <p className="break-all text-sm text-muted">{p.email}{p.phone ? `, ${p.phone}` : ""}</p>
                <p className="text-sm text-muted">
                  Added {formatDate(p.created_at)}
                  {!p.is_active && ", switched off"}
                  {p.is_active && p.must_change_password && ", hasn't set a password yet"}
                </p>
              </div>
              {p.id !== me.id && (
                <div className="flex min-w-0 flex-col gap-6">
                  {p.role !== "admin" && (
                    <details className="w-full rounded-xl border border-rule p-4 md:p-5">
                      <summary className="cursor-pointer font-semibold">Edit details</summary>
                      <ActionForm action={editUser} className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                        <input type="hidden" name="user_id" value={p.id} />
                        <label className="field">
                          <span>Full name</span>
                          <input name="full_name" className="input" defaultValue={p.full_name} required maxLength={120} />
                        </label>
                        <label className="field">
                          <span>Login email</span>
                          <input name="email" type="email" className="input" defaultValue={p.email} required />
                          <small>Changing this also changes the address they use to log in.</small>
                        </label>
                        <label className="field">
                          <span>Phone (optional)</span>
                          <input name="phone" type="tel" className="input" defaultValue={p.phone ?? ""} maxLength={20} />
                        </label>
                        <label className="field">
                          <span>Role</span>
                          <select name="role" className="input" defaultValue={p.role}>
                            <option value="influencer">Creator</option>
                            <option value="editor">Editor</option>
                          </select>
                        </label>
                        <div className="md:col-span-2">
                          <SubmitButton pending="Saving…">Save details</SubmitButton>
                        </div>
                      </ActionForm>
                    </details>
                  )}
                  <div className="grid grid-cols-1 gap-6 border-t border-rule pt-6 md:grid-cols-2">
                    {p.role !== "admin" && <ActionForm action={resetPassword} className="flex min-w-0 flex-col items-start gap-4">
                      <input type="hidden" name="user_id" value={p.id} />
                      <SubmitButton className="btn btn-quiet" pending="Resetting…">Reset password</SubmitButton>
                    </ActionForm>}
                    <ActionForm action={setActive} className="flex min-w-0 flex-col items-start gap-4">
                      <input type="hidden" name="user_id" value={p.id} />
                      <input type="hidden" name="active" value={String(!p.is_active)} />
                      <SubmitButton className={p.is_active ? "btn btn-danger" : "btn btn-quiet"} pending="Saving…">
                        {p.is_active ? "Switch off" : "Switch on"}
                      </SubmitButton>
                    </ActionForm>
                  </div>
                  {p.role !== "admin" && (
                    <details className="w-full border-t border-rule pt-5">
                      <summary className="cursor-pointer text-sm text-red-600">Remove account</summary>
                      <ActionForm action={removeUser} className="mt-4 flex max-w-xl flex-col items-start gap-4">
                        <input type="hidden" name="user_id" value={p.id} />
                        <p className="text-sm text-muted">Permanently removes an unused login. Accounts linked to requests or history must be switched off to preserve records.</p>
                        <label className="field">
                          <span>Type {p.email} to confirm</span>
                          <input name="confirm_email" type="email" className="input" autoComplete="off" required />
                        </label>
                        <SubmitButton className="btn btn-danger" pending="Removing…">Permanently remove account</SubmitButton>
                      </ActionForm>
                    </details>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
        <Pager base="/admin/users" params={{}} page={page} total={count ?? 0} pageSize={pageSize} />
      </section>
    </div>
  );
}
