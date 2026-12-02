// Login + change-password share this frame: the reference site's sky on the left, the form on the right.
export function AuthFrame({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="sky flex flex-col justify-between gap-10 p-6 md:p-12" aria-label="Skite Studio">
        <p className="inline-flex items-center gap-3 text-lg font-semibold tracking-tight">
          <span className="brand-mark" aria-hidden="true">S</span>Skite Studio
        </p>
        <p className="max-w-[14ch] text-[clamp(2.25rem,1.4rem+3vw,4rem)] font-light leading-[1.05] tracking-[-0.04em]">
          Raw footage in. Finished cuts out.
        </p>
      </section>
      <section className="flex items-center p-6 md:p-12">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-3">
            <p className="label label-dot">Skite Studio</p>
            <h1 className="page-title">{title}</h1>
            <p className="text-muted">{lead}</p>
          </div>
          {children}
        </div>
      </section>
    </main>
  );
}
