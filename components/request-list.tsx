import Link from "next/link";
import { EmptyState, Pager, RequestTable, withParams } from "@/components/request-ui";
import { PAGE_SIZE, chipCounts, listRequests, type ListFilter } from "@/lib/queries";

// The filterable request list. Editors and creators both use it; filters live in the URL
// so a filtered view can be bookmarked or shared.
export async function RequestList({
  base,
  filter,
  me,
  chips,
  showCreator,
  empty,
}: {
  base: string;
  filter: ListFilter;
  me: { id: string; role?: string };
  chips: { key?: string; label: string }[];
  showCreator: boolean;
  empty: React.ReactNode;
}) {
  const [{ rows, total, page }, counts] = await Promise.all([listRequests(filter, me), chipCounts()]);
  const keep = { mine: filter.mine, q: filter.q };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Filter by status" className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {[...chips, { key: "archived", label: "Archived" }].map((c) => (
            <Link
              key={c.label}
              href={withParams(base, { ...keep, status: c.key })}
              className="chip"
              aria-current={(filter.status ?? undefined) === c.key ? "page" : undefined}
            >
              {c.label}
              {c.key && c.key !== "archived" && <span className="num opacity-75">{counts[c.key as keyof typeof counts] ?? 0}</span>}
            </Link>
          ))}
        </nav>
        <form role="search" action={base} className="flex gap-2">
          {filter.status && <input type="hidden" name="status" value={filter.status} />}
          {filter.mine && <input type="hidden" name="mine" value={filter.mine} />}
          <label className="sr-only" htmlFor="q">Search by title</label>
          <input id="q" name="q" type="search" defaultValue={filter.q} placeholder="Search titles" className="input md:w-56" />
          <button className="btn btn-quiet" type="submit">Search</button>
        </form>
      </div>

      {rows.length === 0 ? (
        filter.status || filter.q || filter.mine ? (
          <EmptyState title="Nothing matches these filters">
            <Link className="btn btn-quiet" href={base}>Clear filters</Link>
          </EmptyState>
        ) : (
          empty
        )
      ) : (
        <>
          <RequestTable rows={rows} hrefBase={`${base}/requests`} showCreator={showCreator} canDelete={me.role === "admin"} />
          <Pager base={base} params={{ ...keep, status: filter.status }} page={page} total={total} pageSize={PAGE_SIZE} />
        </>
      )}
    </div>
  );
}
