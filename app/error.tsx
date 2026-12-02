"use client";

import Link from "next/link";

// Catches unexpected failures (DB down, network) so the user gets a way forward, not a blank page.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="page-title">Something went wrong</h1>
      <p className="text-muted">
        We couldn&rsquo;t load this page. If the app hasn&rsquo;t been used for a week, the free database may be waking up;
        try again in a minute.
      </p>
      {error.digest && <p className="num text-sm text-muted">Error code {error.digest}</p>}
      <div className="flex gap-2">
        <button className="btn btn-primary" onClick={reset}>Try again</button>
        <Link className="btn btn-quiet" href="/">Go home</Link>
      </div>
    </main>
  );
}
