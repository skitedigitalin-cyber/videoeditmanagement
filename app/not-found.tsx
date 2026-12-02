import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <p className="label label-dot">Skite Studio</p>
      <h1 className="page-title">We can&rsquo;t find that page</h1>
      <p className="text-muted">The request may not exist, or it belongs to someone else.</p>
      <Link className="btn btn-primary w-fit" href="/">Go to my home</Link>
    </main>
  );
}
