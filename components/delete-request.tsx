"use client";

import { useActionState, useEffect, useRef } from "react";
import { deleteRequest } from "@/lib/actions/requests";
import { SubmitButton } from "@/components/form";

export function DeleteRequest({ id, number, title }: { id: string; number: number; title: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(deleteRequest, undefined);
  const taskNo = `SK-${String(number).padStart(4, "0")}`;
  useEffect(() => {
    if (state?.ok) dialog.current?.close();
  }, [state]);
  return (
    <>
      <button type="button" className="btn btn-danger" aria-label={`Delete ${taskNo}`}
        onClick={() => dialog.current?.showModal()}>Delete</button>
        <dialog ref={dialog} className="delete-task-dialog" aria-labelledby={`delete-${id}`}
          onCancel={(event) => { if (pending) event.preventDefault(); }}>
          <form action={action} className="flex flex-col gap-5">
            <h2 id={`delete-${id}`} className="section-title">Delete {taskNo}?</h2>
            <p className="break-words font-semibold">{title}</p>
            <p className="text-muted">This permanently deletes the task, delivered cut records, comments, and status history. Files in Google Drive stay available.</p>
            <input type="hidden" name="request_id" value={id} />
            <input type="hidden" name="number" value={number} />
            <label className="field">
              <span>Type {taskNo} to confirm</span>
              <input name="confirmation" className="input" required autoComplete="off" />
            </label>
            {state?.error && <p role="alert" className="notice notice-error">{state.error}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="button" className="btn btn-quiet" disabled={pending}
                onClick={() => dialog.current?.close()}>Keep task</button>
              <SubmitButton className="btn btn-danger" pending="Deleting…">Delete permanently</SubmitButton>
            </div>
          </form>
        </dialog>
    </>
  );
}
