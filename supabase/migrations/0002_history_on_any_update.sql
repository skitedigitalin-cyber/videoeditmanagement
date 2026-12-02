-- Fix: "after update OF status" only fires when the UPDATE statement names the status column.
-- Assigning an editor flips status inside the guard trigger, so that change was never logged.
-- Fire on every update instead; log_status_change() already skips rows whose status didn't change.
drop trigger video_requests_history on public.video_requests;

create trigger video_requests_history
  after insert or update on public.video_requests
  for each row execute function public.log_status_change();
