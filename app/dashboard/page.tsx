import type { Metadata } from "next";
import Link from "next/link";
import { RequestList } from "@/components/request-list";
import { EmptyState } from "@/components/request-ui";
import { PageHeader } from "@/components/shell";
import { requireRole } from "@/lib/auth";

export const metadata: Metadata = { title: "My videos" };

export default async function CreatorHome({ searchParams }: PageProps<"/dashboard">) {
  const me = await requireRole("influencer");
  const sp = await searchParams;
  const filter = {
    status: typeof sp.status === "string" ? sp.status : undefined,
    q: typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : undefined,
    page: typeof sp.page === "string" ? sp.page : undefined,
  };

  return (
    <div className="flex flex-col gap-10">
      {/* "New request" lives in the top bar; on phones the bar has no room for it, so it shows here instead (never both). */}
      <PageHeader center label="My videos" title="From raw footage to finished cut" lead="Every video you have sent to the editors, and where it stands right now.">
        <Link className="btn btn-primary sm:hidden" href="/dashboard/new">New request</Link>
      </PageHeader>
      <RequestList
        base="/dashboard"
        filter={filter}
        me={me}
        showCreator={false}
        chips={[
          { label: "All" },
          { key: "open", label: "In the edit" },
          { key: "review", label: "Ready to watch" },
          { key: "done", label: "Completed" },
          { key: "cancelled", label: "Cancelled" },
        ]}
        empty={
          <EmptyState title="No videos yet">
            <p className="max-w-[55ch] text-muted">
              Upload your raw footage to Google Drive, share it with your editor, then file a request with the link.
            </p>
            <Link className="btn btn-primary" href="/dashboard/new">File your first request</Link>
          </EmptyState>
        }
      />
    </div>
  );
}
