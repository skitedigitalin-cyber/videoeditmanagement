import type { Metadata } from "next";
import Link from "next/link";
import { RequestList } from "@/components/request-list";
import { EmptyState, withParams } from "@/components/request-ui";
import { PageHeader } from "@/components/shell";
import { requireRole } from "@/lib/auth";
import { adminKpis } from "@/lib/queries";

export const metadata: Metadata = { title: "Dashboard" };

// One KPI card. Tone picks the reference's card colours (white, grey, lime, black).
function Kpi({ label, value, note, tone }: { label: string; value: number; note: string; tone?: "grey" | "lime" | "night" }) {
  return (
    <div className="kpi" data-tone={tone}>
      <p className="label">{label}</p>
      <div className="flex flex-col gap-2">
        <p className="kpi-value num">{value}</p>
        <p className="kpi-note">{note}</p>
      </div>
    </div>
  );
}

export default async function AdminDashboard({ searchParams }: PageProps<"/admin">) {
  const me = await requireRole("admin", "editor");
  const sp = await searchParams;
  const filter = {
    status: typeof sp.status === "string" ? sp.status : undefined,
    mine: sp.mine === "1" ? "1" : undefined,
    q: typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : undefined,
    page: typeof sp.page === "string" ? sp.page : undefined,
  };
  if (me.role === "editor") {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader label="Editor dashboard" title="My assignments" />
        <RequestList
          base="/admin"
          filter={filter}
          me={me}
          showCreator
          chips={[
            { label: "All" },
            { key: "editing", label: "Editing" },
            { key: "review", label: "With creator" },
            { key: "done", label: "Completed" },
            { key: "cancelled", label: "Cancelled" },
          ]}
          empty={<EmptyState title="No assignments yet">Requests appear here when an admin assigns them to you.</EmptyState>}
        />
      </div>
    );
  }
  const k = await adminKpis();

  return (
    <div className="flex flex-col gap-12">
      <PageHeader
        center
        label="Dashboard"
        title={`Every video, one queue, ${me.full_name.split(" ")[0]}`}
        lead={k.unassigned ? `${k.unassigned} waiting for an editor. Take one to get it moving.` : "Nothing is waiting. Every request has an editor."}
      />

      <section aria-label="Key numbers" className="kpis">
        <Kpi label="Creators" value={k.creators} note="Active accounts" />
        <Kpi label="Video uploads" value={k.videos} note={`${k.thisMonth} filed this month`} tone="grey" />
        <Kpi label="In the edit" value={k.editing} note={`${k.unassigned} still unassigned`} tone="lime" />
        <Kpi label="Delivered" value={k.delivered} note={`${k.review} waiting on the creator`} tone="night" />
      </section>

      <section aria-labelledby="queue-title" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <p className="label label-dot">Requests</p>
            <h2 id="queue-title" className="text-3xl font-normal tracking-tight">{filter.mine ? "Assigned to me" : "All requests"}</h2>
          </div>
          <Link
            className="btn btn-quiet"
            href={withParams("/admin", { status: filter.status, q: filter.q, mine: filter.mine ? undefined : "1" })}
            aria-pressed={!!filter.mine}
          >
            {filter.mine ? "Show everyone's" : "Only mine"}
          </Link>
        </div>
        <RequestList
          base="/admin"
          filter={filter}
          me={me}
          showCreator
          chips={[
            { label: "All" },
            { key: "unassigned", label: "Unassigned" },
            { key: "editing", label: "Editing" },
            { key: "review", label: "With creator" },
            { key: "done", label: "Completed" },
            { key: "cancelled", label: "Cancelled" },
          ]}
          empty={
            <EmptyState title="No requests yet">
              <p className="text-muted">When a creator files a video, it lands here. Add creators on the Team page first.</p>
              <Link className="btn btn-primary" href="/admin/users">Add a creator</Link>
            </EmptyState>
          }
        />
      </section>
    </div>
  );
}
