import { ArrowRight, FolderOpen, PenLine } from "lucide-react";
import { useState, type FormEvent } from "react";
import { DEMO_GALLERIES } from "../demo/data";
import { buildPageUrl, parseDriveFolderInput } from "../drive/url";
import { hasDriveApiKey } from "../sources/load";

const base = import.meta.env.BASE_URL;
const origin = window.location.origin;

/** Start page: open a gallery, launch the editor, or browse the demos. */
export function HomePage() {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const open = (event: FormEvent) => {
    event.preventDefault();
    const ref = parseDriveFolderInput(value);
    if (!ref) {
      setError("Paste a Google Drive folder link or folder ID.");
      return;
    }
    window.location.href = buildPageUrl("gallery", { kind: "drive", access: "public", ...ref }, origin, base);
  };

  return (
    <div className="min-h-svh bg-paper text-ink">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <span className="font-serif text-2xl">Photo Galleries</span>
        <a href={`${base}editor/`} className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-ink/70 no-underline hover:text-ink">
          <PenLine size={14} aria-hidden /> Editor
        </a>
      </header>

      <main className="mx-auto max-w-6xl px-6">
        <section className="py-16 text-center sm:py-24">
          <h1 className="mx-auto max-w-3xl font-serif text-5xl leading-[1.05] font-normal sm:text-7xl">
            Beautiful galleries from a Google Drive folder.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-[15px] leading-relaxed text-ink/65">
            Upload photos to Drive, design the gallery visually, drop a <code className="text-[13px]">config.json</code> into the folder
            and share one link — publicly, or privately with chosen Google accounts. No server, no database, no subscription.
          </p>

          <form onSubmit={open} className="mx-auto mt-10 flex max-w-xl flex-col gap-3 sm:flex-row">
            <label htmlFor="folder" className="sr-only">
              Google Drive folder link
            </label>
            <input
              id="folder"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              placeholder="https://drive.google.com/drive/folders/…"
              className="min-w-0 flex-1 border border-ink/20 bg-white px-4 py-3 text-sm outline-none focus:border-ink/60"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "folder-error" : undefined}
            />
            <button type="submit" className="inline-flex items-center justify-center gap-2 bg-ink px-5 py-3 text-[11px] uppercase tracking-[0.2em] text-paper">
              <FolderOpen size={15} aria-hidden /> Open gallery
            </button>
          </form>
          {error && (
            <p id="folder-error" role="alert" className="mt-3 text-sm text-red-700">
              {error}
            </p>
          )}
          {!hasDriveApiKey() && (
            <p className="mx-auto mt-4 max-w-xl text-xs text-ink/50">
              No Google Drive API key is configured for this deployment yet, so only the demo galleries below can be opened.
            </p>
          )}
          <p className="mt-6 text-sm">
            <a href={`${base}editor/`} className="inline-flex items-center gap-1.5 text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
              Create or edit a gallery <ArrowRight size={14} aria-hidden />
            </a>
          </p>
        </section>

        <section className="pb-24" aria-labelledby="demos">
          <h2 id="demos" className="mb-8 text-center text-[11px] font-normal uppercase tracking-[0.24em] text-ink/55">
            Demo galleries
          </h2>
          <ul className="grid gap-8 sm:grid-cols-3">
            {DEMO_GALLERIES.map((demo) => {
              const cover = demo.photos.find((p) => `demo-${demo.id}-${p.picsumId}` === demo.config.cover.fileId) ?? demo.photos[0];
              return (
                <li key={demo.id}>
                  <a href={`${base}gallery/?demo=${demo.id}`} className="group block text-ink no-underline">
                    <div className="aspect-[4/5] overflow-hidden bg-ink/5">
                      <img
                        src={`https://picsum.photos/id/${cover.picsumId}/640/800.webp`}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                      />
                    </div>
                    <h3 className="mt-4 font-serif text-2xl font-normal">{demo.title}</h3>
                    <p className="mt-1 text-xs text-ink/55">{demo.blurb}</p>
                  </a>
                  <a href={`${base}editor/?demo=${demo.id}`} className="mt-2 inline-block text-xs text-ink/70 underline decoration-ink/25 underline-offset-4 hover:text-ink">
                    Open in editor
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      </main>

      <footer className="border-t border-ink/10 py-10 text-center text-xs leading-relaxed text-ink/50">
        <p className="mx-auto mb-3 max-w-2xl">
          <strong className="font-medium text-ink/70">Your Google data.</strong> Private galleries ask Google for read-only access to Google Drive,
          used only to show you the photos of a folder that was shared with you. It all happens in your browser: nothing is stored, and nothing is sent
          to us or anyone else.
        </p>
        <p>Public galleries: anyone with the link can see the photos. Private galleries: only Google accounts the folder is shared with.</p>
        <p>Open source · MIT License · No analytics or tracking.</p>
        <p className="mt-3 flex justify-center gap-4">
          <a href={`${base}privacy/`} className="text-ink/60 hover:text-ink">
            Privacy Policy
          </a>
          <a href={`${base}terms/`} className="text-ink/60 hover:text-ink">
            Terms of Service
          </a>
        </p>
      </footer>
    </div>
  );
}
