import { ActionForm, SubmitButton } from "@/components/form";
import { advanceRequest } from "@/lib/actions/requests";
import type { RequestDetail } from "@/lib/queries";

export function WorkflowFields({ r, intent, deliveryId }: {
  r: RequestDetail;
  intent: string;
  deliveryId?: string;
}) {
  return (
    <>
      <input type="hidden" name="request_id" value={r.id} />
      <input type="hidden" name="current_status" value={r.status} />
      <input type="hidden" name="updated_at" value={r.updated_at} />
      <input type="hidden" name="intent" value={intent} />
      {r.assigned_editor_id && <input type="hidden" name="current_editor_id" value={r.assigned_editor_id} />}
      {deliveryId && <input type="hidden" name="delivery_id" value={deliveryId} />}
    </>
  );
}

export function ReasonAction({ r, intent, label, deliveryId }: {
  r: RequestDetail;
  intent: "cancel" | "reopen" | "revise";
  label: string;
  deliveryId?: string;
}) {
  return (
    <details className="panel p-4">
      <summary className="cursor-pointer font-semibold">{label}</summary>
      <ActionForm action={advanceRequest} className="mt-3 flex flex-col gap-3">
        <WorkflowFields r={r} intent={intent} deliveryId={deliveryId} />
        <label className="field">
          <span>{intent === "revise" ? "What should change?" : "Reason"}</span>
          <textarea name="note" className="input" rows={3} maxLength={4000} required />
        </label>
        <SubmitButton className={intent === "cancel" ? "btn btn-danger" : "btn btn-primary"}>
          {label}
        </SubmitButton>
      </ActionForm>
    </details>
  );
}
