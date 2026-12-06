import {
  ArrowLeft,
  CircleAlert,
  CloudCheck,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  Link2,
  LoaderCircle,
  Redo2,
  Undo2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ConfigImportError, parseConfigText, serializeConfig } from "../config/io";
import type { CoverFraming, Device } from "../config/types";
import { roundFraming } from "../cover/framing";
import { DEMO_GALLERIES } from "../demo/data";
import { buildPageUrl, parseDriveFolderInput, parseGallerySource, sourceToParams, type GallerySource } from "../drive/url";
import { shareSiteRoot } from "../lib/site";
import { hasDriveApiKey } from "../sources/load";
import { Button, Segmented } from "./controls/ui";
import { copyText, downloadConfigFile, readFileAsText } from "./browser";
import { listDrafts, type DraftSummary } from "./drafts";
import { Preview } from "./Preview";
import { DEVICE_OPTIONS, Sidebar, type SidebarTab } from "./Sidebar";
import { useEditor } from "./useEditor";

const base = import.meta.env.BASE_URL;

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || hostname.endsWith(".localhost");
}

interface Toast {
  id: number;
  tone: "info" | "success" | "warning" | "error";
  message: string;
  details?: string[];
}

function sourceFromLocation(): GallerySource | null {
  return parseGallerySource(window.location.search);
}

export function EditorPage() {
  const [source, setSource] = useState<GallerySource | null>(sourceFromLocation);
  const editor = useEditor(source);
  const { gallery, config, galleryState } = editor;

  const [device, setDevice] = useState<Device>(() => (window.innerWidth < 640 ? "mobile" : "desktop"));
  const [tab, setTab] = useState<SidebarTab>("cover");
  const [repositioning, setRepositioning] = useState(false);
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [scrollSignal, setScrollSignal] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);

  const toast = useCallback((tone: Toast["tone"], message: string, details?: string[]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, tone, message, details }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), details?.length ? 9000 : 4200);
  }, []);

  useEffect(() => {
    const onPop = () => setSource(sourceFromLocation());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const openSource = (next: GallerySource | null) => {
    const url = new URL(window.location.href);
    url.search = next ? sourceToParams(next).toString() : "";
    window.history.pushState(null, "", url);
    setRepositioning(false);
    setSource(next);
  };

  useEffect(() => {
    document.title = config ? `${config.title} · Gallery Editor` : "Gallery Editor";
  }, [config]);

  // Undo / redo shortcuts (outside text fields).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "z") return;
      event.preventDefault();
      if (event.shiftKey) editor.redo();
      else editor.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor]);

  // Shareable links point at the public site (VITE_SITE_URL) even when the
  // editor runs on localhost.
  const siteRoot = useMemo(() => shareSiteRoot(), []);
  const galleryUrl = source ? buildPageUrl("gallery", source, siteRoot.origin, siteRoot.base) : "";
  const localOnlyLink = !siteRoot.configured && isLocalHost(window.location.hostname);

  const onFramingChange = useCallback(
    (d: Device, framing: CoverFraming, discrete?: boolean) => {
      editor.update((c) => void (c.cover.framing[d] = framing), { coalesce: !discrete });
    },
    [editor],
  );

  const onFramingCommit = useCallback(
    (d: Device) => editor.update((c) => void (c.cover.framing[d] = roundFraming(c.cover.framing[d]))),
    [editor],
  );

  const changeDevice = (next: Device) => {
    setDevice(next);
    setScrollSignal((n) => n + 1);
  };

  const publish = useMemo(
    () => ({
      galleryUrl,
      localOnlyLink,
      exportFile: () => {
        if (!config) return;
        downloadConfigFile(config);
        toast("success", "config.json downloaded. Upload it to the gallery's Drive folder to publish.");
      },
      copyJson: async () => {
        if (!config) return;
        if (await copyText(serializeConfig(config))) toast("success", "Configuration copied to the clipboard.");
        else toast("error", "Could not access the clipboard.");
      },
      copyLink: async () => {
        if (await copyText(galleryUrl)) toast("success", "Gallery link copied.");
        else toast("error", "Could not access the clipboard.");
      },
      importFile: () => fileInput.current?.click(),
    }),
    [config, galleryUrl, localOnlyLink, toast],
  );

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { config: imported, warnings } = parseConfigText(await readFileAsText(file));
      editor.replace(imported);
      if (warnings.length) toast("warning", `Imported ${file.name} with ${warnings.length} correction(s).`, warnings.slice(0, 6));
      else toast("success", `Imported ${file.name}.`);
    } catch (error) {
      toast("error", error instanceof ConfigImportError ? error.message : `Could not read ${file.name}.`);
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  if (!source) return <StartScreen onOpen={openSource} />;

  return (
    <div className="flex h-svh flex-col bg-stone-100 text-stone-900">
      {/* Toolbar */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-stone-200 bg-white px-3 py-2">
        <button
          type="button"
          onClick={() => openSource(null)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-stone-600 hover:bg-stone-100 hover:text-stone-900"
          title="Choose another folder"
        >
          <ArrowLeft size={16} aria-hidden />
          <span className="hidden sm:inline">Folders</span>
        </button>
        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate text-sm font-semibold">{config?.title ?? gallery?.folderName ?? "Loading…"}</p>
          {gallery && <DraftStatus editor={editor} />}
        </div>

        {gallery && config && (
          <>
            <div className="hidden w-[132px] md:block">
              <Segmented label="Preview device" value={device} options={DEVICE_OPTIONS} onChange={changeDevice} hideLabel />
            </div>
            <div className="flex items-center gap-1">
              <Button variant="ghost" onClick={editor.undo} disabled={!editor.canUndo} title="Undo (⌘Z)">
                <Undo2 size={16} aria-label="Undo" />
              </Button>
              <Button variant="ghost" onClick={editor.redo} disabled={!editor.canRedo} title="Redo (⇧⌘Z)">
                <Redo2 size={16} aria-label="Redo" />
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="ghost" onClick={publish.importFile} title="Import a config.json file">
                <Upload size={15} aria-hidden /> <span className="hidden lg:inline">Import</span>
              </Button>
              <Button variant="ghost" onClick={publish.copyLink} title="Copy the public gallery link">
                <Link2 size={15} aria-hidden /> <span className="hidden lg:inline">Copy link</span>
              </Button>
              <a
                href={galleryUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Open the published gallery (shows the uploaded config.json, not this draft)"
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium text-stone-700 hover:bg-stone-100"
              >
                <ExternalLink size={15} aria-hidden /> <span className="hidden lg:inline">Open</span>
              </a>
              <Button variant="primary" onClick={publish.exportFile} title="Download config.json">
                <Download size={15} aria-hidden /> Export
              </Button>
            </div>
          </>
        )}
        <input ref={fileInput} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onImport(e.target.files?.[0])} />
      </header>

      {galleryState.status === "error" && (
        <CenteredMessage title="This folder could not be loaded" icon={<CircleAlert className="text-red-600" size={28} aria-hidden />}>
          <p>{galleryState.error.message}</p>
          <div className="mt-5 flex justify-center gap-2">
            <Button onClick={editor.reload}>Try again</Button>
            <Button variant="primary" onClick={() => openSource(null)}>
              Choose another folder
            </Button>
          </div>
        </CenteredMessage>
      )}

      {galleryState.status === "loading" && (
        <CenteredMessage title="Loading photos…" icon={<LoaderCircle className="animate-spin text-stone-500" size={28} aria-hidden />}>
          <p>Reading the folder and its config.json.</p>
        </CenteredMessage>
      )}

      {gallery && config && (
        <>
          {/* Small screens: switch between settings and preview */}
          <div className="flex shrink-0 items-center gap-2 border-b border-stone-200 bg-white px-3 py-2 md:hidden">
            <div className="flex-1">
              <Segmented
                label="View"
                hideLabel
                value={mobileView}
                onChange={setMobileView}
                options={[
                  { value: "edit", label: "Settings" },
                  { value: "preview", label: "Preview" },
                ]}
              />
            </div>
            <div className="w-[120px]">
              <Segmented label="Preview device" value={device} options={DEVICE_OPTIONS} onChange={changeDevice} hideLabel />
            </div>
          </div>

          <div className="flex min-h-0 flex-1">
            <aside className={`w-full shrink-0 border-r border-stone-200 bg-white md:block md:w-[340px] ${mobileView === "edit" ? "block" : "hidden"}`} aria-label="Gallery settings">
              <Sidebar
                editor={editor}
                gallery={gallery}
                config={config}
                device={device}
                setDevice={changeDevice}
                tab={tab}
                setTab={setTab}
                repositioning={repositioning}
                setRepositioning={(v) => {
                  setRepositioning(v);
                  if (v) setMobileView("preview");
                }}
                publish={publish}
              />
            </aside>
            <main className={`min-w-0 flex-1 flex-col md:flex ${mobileView === "preview" ? "flex" : "hidden"}`} aria-label="Live preview">
              <Preview
                gallery={gallery}
                config={config}
                device={device}
                repositioning={repositioning}
                setRepositioning={(v) => {
                  setRepositioning(v);
                  if (v) setTab("cover");
                }}
                onFramingChange={onFramingChange}
                onFramingCommit={onFramingCommit}
                scrollToTopSignal={scrollSignal}
              />
            </main>
          </div>
        </>
      )}

      <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg border px-4 py-3 text-sm shadow-lg ${
              {
                info: "border-stone-200 bg-white text-stone-800",
                success: "border-emerald-200 bg-emerald-50 text-emerald-900",
                warning: "border-amber-200 bg-amber-50 text-amber-900",
                error: "border-red-200 bg-red-50 text-red-900",
              }[t.tone]
            }`}
            role={t.tone === "error" ? "alert" : "status"}
          >
            <p>{t.message}</p>
            {t.details && (
              <ul className="mt-1 list-disc pl-4 text-xs opacity-80">
                {t.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function DraftStatus({ editor }: { editor: ReturnType<typeof useEditor> }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const time = editor.savedAt ? formatRelative(editor.savedAt) : null;

  let dot = "bg-emerald-500";
  let text: string;
  if (!editor.storageAvailable) {
    dot = "bg-red-500";
    text = "Browser storage unavailable — export to keep your changes";
  } else if (editor.hasChanges) {
    dot = "bg-amber-500";
    text = `${editor.isPublished ? "Unpublished changes" : "Not published yet"} · draft saved in this browser${time ? ` ${time}` : ""}`;
  } else if (editor.isPublished) {
    text = "Matches the published config.json";
  } else {
    dot = "bg-stone-400";
    text = "No config.json in the folder yet · showing defaults";
  }

  return (
    <div className="flex min-w-0 items-center gap-2 text-xs text-stone-500">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot}`} aria-hidden />
      <span className="truncate">{text}</span>
      {editor.hasChanges && (
        <button
          type="button"
          className="shrink-0 underline underline-offset-2 hover:text-stone-900"
          onClick={() => {
            if (window.confirm(editor.isPublished ? "Discard the local draft and return to the published configuration?" : "Discard the local draft and return to the defaults?")) editor.discardDraft();
          }}
        >
          Discard draft
        </button>
      )}
    </div>
  );
}

function formatRelative(timestamp: number): string {
  const seconds = Math.round((Date.now() - timestamp) / 1000);
  if (seconds < 45) return "just now";
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (seconds < 3600) return rtf.format(-Math.round(seconds / 60), "minute");
  if (seconds < 86400) return rtf.format(-Math.round(seconds / 3600), "hour");
  return rtf.format(-Math.round(seconds / 86400), "day");
}

function CenteredMessage({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center p-6">
      <div className="max-w-md text-center text-sm text-stone-600">
        <div className="mb-3 flex justify-center">{icon}</div>
        <h2 className="mb-2 text-lg font-semibold text-stone-900">{title}</h2>
        {children}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function StartScreen({ onOpen }: { onOpen: (source: GallerySource) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const drafts = useMemo<DraftSummary[]>(() => listDrafts(), []);
  const apiKey = hasDriveApiKey();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const ref = parseDriveFolderInput(value);
    if (!ref) {
      setError("That doesn't look like a Google Drive folder link. It should contain /folders/ followed by an ID.");
      return;
    }
    onOpen({ kind: "drive", ...ref });
  };

  const openDraft = (key: string) => {
    const [kind, id] = key.split(/:(.*)/s);
    if (kind === "demo") onOpen({ kind: "demo", demoId: id });
    else if (kind === "drive") onOpen({ kind: "drive", folderId: id });
  };

  return (
    <div className="min-h-svh bg-stone-100 px-4 py-10 text-stone-900 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <a href={base} className="text-sm text-stone-500 no-underline hover:text-stone-900">
          ← Photo Galleries
        </a>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Gallery editor</h1>
        <p className="mt-2 text-sm leading-relaxed text-stone-600">
          Design a gallery for a Google Drive folder, then upload the exported <code>config.json</code> into that folder. Nothing is
          uploaded from here — drafts stay in this browser.
        </p>

        <form onSubmit={submit} className="mt-8 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <label htmlFor="drive-link" className="flex items-center gap-2 text-sm font-semibold">
            <HardDrive size={16} aria-hidden /> Google Drive folder
          </label>
          <p className="mt-1 text-xs text-stone-500">The folder must be shared as “Anyone with the link · Viewer”.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              id="drive-link"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              placeholder="https://drive.google.com/drive/folders/…"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "drive-link-error" : undefined}
              className="min-w-0 flex-1 rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-stone-500 focus:ring-2 focus:ring-stone-900/10"
            />
            <Button type="submit" variant="primary" className="py-2">
              <FolderOpen size={15} aria-hidden /> Load photos
            </Button>
          </div>
          {error && (
            <p id="drive-link-error" role="alert" className="mt-2 text-xs text-red-700">
              {error}
            </p>
          )}
          {!apiKey && (
            <p className="mt-3 flex gap-2 rounded-md bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
              <CircleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                This deployment has no Google Drive API key (<code>VITE_GOOGLE_API_KEY</code>), so Drive folders cannot be loaded. The demo
                galleries below work without one. See the README for setup.
              </span>
            </p>
          )}
        </form>

        {drafts.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Drafts in this browser</h2>
            <ul className="mt-2 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
              {drafts.map((d) => (
                <li key={d.sourceKey}>
                  <button type="button" onClick={() => openDraft(d.sourceKey)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-stone-50">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{d.title}</span>
                      <span className="block truncate font-mono text-[11px] text-stone-500">{d.sourceKey}</span>
                    </span>
                    <span className="shrink-0 text-xs text-stone-500">{formatRelative(d.savedAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="mt-8">
          <h2 className="text-xs font-semibold tracking-wide text-stone-500 uppercase">Or explore a demo</h2>
          <ul className="mt-2 grid gap-3 sm:grid-cols-3">
            {DEMO_GALLERIES.map((demo) => {
              const cover = demo.photos.find((p) => `demo-${demo.id}-${p.picsumId}` === demo.config.cover.fileId) ?? demo.photos[0];
              return (
                <li key={demo.id}>
                  <button
                    type="button"
                    onClick={() => onOpen({ kind: "demo", demoId: demo.id })}
                    className="group block w-full overflow-hidden rounded-xl border border-stone-200 bg-white text-left shadow-sm transition hover:shadow-md"
                  >
                    <div className="aspect-[3/2] overflow-hidden bg-stone-200">
                      <img src={`https://picsum.photos/id/${cover.picsumId}/480/320.webp`} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                    </div>
                    <div className="p-3">
                      <p className="text-sm font-semibold">{demo.title}</p>
                      <p className="mt-0.5 text-xs leading-snug text-stone-500">{demo.blurb}</p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="mt-10 flex items-center gap-2 text-xs text-stone-500">
          <CloudCheck size={14} aria-hidden /> No sign-in, no uploads, no tracking. Your API key is never written into config files.
        </p>
      </div>
    </div>
  );
}

