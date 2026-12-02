// Loading state shaped like the list that's coming (title, chips, rows).
export function ListSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-8 w-48" />
      <div className="flex gap-2">
        {[80, 110, 90, 120].map((w) => <div key={w} className="skeleton h-9" style={{ width: w }} />)}
      </div>
      <div className="panel flex flex-col gap-px overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-12 rounded-none" />)}
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-4 w-32" />
      <div className="skeleton h-48 rounded-lg" />
      <div className="skeleton h-6" />
      <div className="skeleton h-64 rounded-lg" />
    </div>
  );
}
