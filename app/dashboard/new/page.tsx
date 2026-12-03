import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/form";
import { createRequest } from "@/lib/actions/requests";
import { PageHeader } from "@/components/shell";

export const metadata: Metadata = { title: "New request" };

// Plain server-rendered form; the only client code is the shared ActionForm.
export default function NewRequestPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <PageHeader
        label="New request"
        title="Send footage to the edit"
        lead="Upload the raw footage to Google Drive first, then share it with your editor (or set it to anyone with the link). Otherwise they cannot open it."
      />

      <div className="panel p-5 md:p-8">

      <ActionForm action={createRequest} className="flex flex-col gap-5">
        <label className="field">
          <span>Title</span>
          <input name="title" className="input" required maxLength={150} placeholder="Monsoon street-food reel" />
        </label>
        <label className="field">
          <span>Raw footage link</span>
          <input name="raw_drive_link" type="url" className="input" required placeholder="https://drive.google.com/…" />
          <small>A file or a folder link from Google Drive.</small>
        </label>
        <label className="field">
          <span>What should the video be?</span>
          <textarea name="description" className="input" maxLength={4000} placeholder="The story, the hook, what to cut, what must stay." />
        </label>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
          <label className="field">
            <span>Platform</span>
            <select name="platform" className="input" defaultValue="Instagram Reel">
              <option>Instagram Reel</option>
              <option>YouTube Shorts</option>
              <option>YouTube video</option>
              <option>Instagram post</option>
              <option>Other</option>
            </select>
          </label>
          <label className="field">
            <span>Format</span>
            <select name="aspect_ratio" className="input" defaultValue="9:16">
              <option value="9:16">9:16 vertical</option>
              <option value="16:9">16:9 wide</option>
              <option value="1:1">1:1 square</option>
              <option value="4:5">4:5 portrait</option>
            </select>
          </label>
          <label className="field">
            <span>Length</span>
            <input name="target_duration" className="input" maxLength={40} placeholder="30–45 s" />
          </label>
        </div>

        <label className="field">
          <span>Style notes (optional)</span>
          <textarea name="style_notes" className="input" maxLength={4000} placeholder="Music, captions, pace, colour, brand rules." />
        </label>
        <label className="field">
          <span>Reference links (optional)</span>
          <textarea name="reference_links" className="input" maxLength={2000} placeholder="Reels or videos you like the edit of, one per line." />
        </label>
        <label className="field sm:max-w-xs">
          <span>Expected date (optional)</span>
          <input name="deadline" type="date" className="input" />
        </label>

        <div>
          <SubmitButton pending="Sending…">Send to editors</SubmitButton>
        </div>
      </ActionForm>
      </div>
    </div>
  );
}
