import type { ReactNode } from "react";

/** Quiet full-page message used for errors and empty states. */
export function MessagePage({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center bg-paper px-6 text-ink">
      <div className="max-w-lg text-center">
        <h1 className="font-serif text-4xl font-normal leading-tight sm:text-5xl">{title}</h1>
        {children && <div className="mt-5 text-[15px] leading-relaxed text-ink/70">{children}</div>}
        {actions && <div className="mt-9 flex flex-wrap justify-center gap-3">{actions}</div>}
      </div>
    </main>
  );
}

export const linkButton =
  "inline-flex items-center gap-2 border border-ink/20 px-5 py-2.5 text-[11px] uppercase tracking-[0.2em] text-ink no-underline transition hover:border-ink/50 hover:bg-ink/[0.03]";
