import {
  ArrowDownAZ,
  ArrowUpAZ,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  FileJson,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  Monitor,
  Move,
  Palette,
  RotateCcw,
  Smartphone,
  Tablet,
  Type,
  Upload,
} from "lucide-react";
import { AccessModeField } from "./AccessModeField";
import type { GalleryAccess } from "../drive/url";
import { useState, type ReactNode } from "react";
import { COVER_HEIGHT_DEFAULTS, LIMITS, THEME_PRESETS } from "../config/defaults";
import { serializeConfig } from "../config/io";
import {
  COVER_STYLES,
  DEVICES,
  GRID_ASPECTS,
  LAYOUTS,
  THEMES,
  type CoverStyle,
  type Device,
  type GalleryConfig,
  type GridAspect,
  type LayoutName,
  type SortBy,
  type TextAlign,
} from "../config/types";
import { centeredFraming, resolveFraming } from "../cover/framing";
import { LAYOUT_LABELS } from "../gallery/layouts";
import { FONTS } from "../lib/fonts";
import type { LoadedGallery } from "../sources/types";
import { CoverPicker } from "./CoverPicker";
import { COVER_SCHEMATICS, LAYOUT_SCHEMATICS, PositionPicker } from "./controls/schematics";
import { Button, ColorField, OptionCards, Section, Segmented, Select, Slider, TextArea, TextField, Toggle } from "./controls/ui";
import type { EditorApi } from "./useEditor";

export type SidebarTab = "details" | "cover" | "layout" | "style" | "viewing" | "publish";

const TABS: Array<{ id: SidebarTab; label: string; icon: ReactNode }> = [
  { id: "details", label: "Details", icon: <Type size={16} aria-hidden /> },
  { id: "cover", label: "Cover", icon: <ImageIcon size={16} aria-hidden /> },
  { id: "layout", label: "Layout", icon: <LayoutGrid size={16} aria-hidden /> },
  { id: "style", label: "Style", icon: <Palette size={16} aria-hidden /> },
  { id: "viewing", label: "Viewing", icon: <Eye size={16} aria-hidden /> },
  { id: "publish", label: "Publish", icon: <Upload size={16} aria-hidden /> },
];

export const DEVICE_OPTIONS = [
  { value: "desktop" as Device, label: <Monitor size={15} aria-label="Desktop" />, title: "Desktop" },
  { value: "tablet" as Device, label: <Tablet size={15} aria-label="Tablet" />, title: "Tablet" },
  { value: "mobile" as Device, label: <Smartphone size={15} aria-label="Mobile" />, title: "Mobile" },
];

const COVER_LABELS: Record<CoverStyle, string> = {
  fullscreen: "Fullscreen",
  banner: "Banner",
  framed: "Framed",
  split: "Split",
  minimal: "Minimal",
  none: "No cover",
};

const FONT_OPTIONS = FONTS.map((f) => ({ value: f.family, label: f.family, group: f.kind === "serif" ? "Serif" : f.kind === "sans" ? "Sans-serif" : "System" }));

interface SidebarProps {
  editor: EditorApi;
  gallery: LoadedGallery;
  config: GalleryConfig;
  device: Device;
  setDevice: (device: Device) => void;
  tab: SidebarTab;
  setTab: (tab: SidebarTab) => void;
  repositioning: boolean;
  setRepositioning: (value: boolean) => void;
  publish: PublishActions;
}

export interface PublishActions {
  exportFile: () => void;
  copyJson: () => void;
  copyLink: () => void;
  galleryUrl: string;
  /** The link points at this local dev server because VITE_SITE_URL is not set. */
  localOnlyLink: boolean;
  linkAccess: GalleryAccess;
  setLinkAccess: (access: GalleryAccess) => void;
  privateAvailable: boolean;
  importFile: () => void;
}

export function Sidebar(props: SidebarProps) {
  const { tab, setTab } = props;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div role="tablist" aria-label="Settings" className="grid shrink-0 grid-cols-6 border-b border-stone-200 bg-white">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`flex min-w-0 flex-col items-center gap-1 border-b-2 px-0 pt-2.5 pb-2 text-[10px] font-medium tracking-tight transition ${
              tab === t.id ? "border-stone-900 text-stone-900" : "border-transparent text-stone-500 hover:text-stone-800"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="min-h-0 flex-1 overflow-y-auto">
        {tab === "details" && <DetailsPanel {...props} />}
        {tab === "cover" && <CoverPanel {...props} />}
        {tab === "layout" && <LayoutPanel {...props} />}
        {tab === "style" && <StylePanel {...props} />}
        {tab === "viewing" && <ViewingPanel {...props} />}
        {tab === "publish" && <PublishPanel {...props} />}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function DetailsPanel({ editor, config }: SidebarProps) {
  const { update } = editor;
  return (
    <>
      <Section title="Gallery">
        <TextField label="Title" value={config.title} maxLength={LIMITS.title} onChange={(v) => update((c) => void (c.title = v))} />
        <TextField label="Subtitle" value={config.subtitle} maxLength={LIMITS.subtitle} placeholder="e.g. August 2026" onChange={(v) => update((c) => void (c.subtitle = v))} />
        <TextArea
          label="Description"
          value={config.description}
          maxLength={LIMITS.description}
          placeholder="A few words shown above the photos (optional)."
          onChange={(v) => update((c) => void (c.description = v))}
        />
      </Section>
      <Section title="Photographer" description="Optional branding shown on the cover, in the header and in the footer.">
        <TextField label="Name" value={config.photographer.name} maxLength={LIMITS.name} onChange={(v) => update((c) => void (c.photographer.name = v))} />
        <UrlField label="Website" value={config.photographer.website} placeholder="https://…" onChange={(v) => update((c) => void (c.photographer.website = v))} />
        <UrlField
          label="Logo image URL"
          value={config.photographer.logoUrl}
          placeholder="https://…/logo.png"
          hint="Use a publicly reachable https image. It is loaded by visitors' browsers."
          onChange={(v) => update((c) => void (c.photographer.logoUrl = v))}
        />
      </Section>
    </>
  );
}

/** URL input that only stores http(s) URLs but lets the user type freely. */
function UrlField({ label, value, onChange, placeholder, hint }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; hint?: ReactNode }) {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  const valid = text.trim() === "" || /^https?:\/\/[^\s]+\.[^\s]+/i.test(text.trim());
  return (
    <div onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      <TextField
        label={label}
        type="url"
        value={focused ? text : value}
        placeholder={placeholder}
        maxLength={LIMITS.url}
        hint={!valid ? <span className="text-red-700">Enter a full link starting with https://</span> : hint}
        onChange={(v) => {
          setText(v);
          const trimmed = v.trim();
          if (trimmed === "") onChange("");
          else if (/^https?:\/\/[^\s]+\.[^\s]+/i.test(trimmed)) {
            try {
              onChange(new URL(trimmed).toString());
            } catch {
              /* keep typing */
            }
          }
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function CoverPanel({ editor, gallery, config, device, setDevice, repositioning, setRepositioning }: SidebarProps) {
  const { update } = editor;
  const { cover } = config;
  const style: CoverStyle = cover.enabled ? cover.style : "none";
  const framing = resolveFraming(config, device);
  const [showPicker, setShowPicker] = useState(!cover.fileId);
  const current = gallery.photos.find((p) => p.id === cover.fileId);
  const overlayText = style === "fullscreen" || style === "banner";

  const setStyle = (next: CoverStyle) =>
    update(
      (c) => {
        const previousDefaults = COVER_HEIGHT_DEFAULTS[c.cover.style];
        c.cover.style = next;
        c.cover.enabled = next !== "none";
        if (next !== "none") {
          // Move heights to the new style's defaults unless the user customised them.
          for (const d of DEVICES) {
            if (Math.abs(c.cover.framing[d].height - previousDefaults[d]) < 0.5 || c.cover.framing[d].height === 0) {
              c.cover.framing[d].height = COVER_HEIGHT_DEFAULTS[next][d];
            }
          }
        }
      },
      { coalesce: false },
    );

  return (
    <>
      <Section title="Cover style">
        <OptionCards
          label="Cover style"
          value={style}
          onChange={setStyle}
          options={COVER_STYLES.map((s) => ({ value: s, label: COVER_LABELS[s], preview: COVER_SCHEMATICS[s] }))}
        />
      </Section>

      {style !== "none" && (
        <>
          <Section title="Cover photo">
            {current && !showPicker ? (
              <div className="flex items-center gap-3">
                <div className="h-14 w-20 shrink-0 overflow-hidden rounded bg-stone-200">
                  <img src={current.sources(240)[0]} alt="" className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-stone-800">{current.name}</p>
                  <button type="button" className="mt-0.5 text-xs text-stone-600 underline underline-offset-2 hover:text-stone-900" onClick={() => setShowPicker(true)}>
                    Choose another photo
                  </button>
                </div>
              </div>
            ) : (
              <CoverPicker
                photos={gallery.photos}
                selectedId={cover.fileId}
                onSelect={(photo) => {
                  update(
                    (c) => {
                      c.cover.fileId = photo.id;
                      for (const d of DEVICES) c.cover.framing[d] = { ...centeredFraming(c.cover.framing[d]), zoom: 1 };
                    },
                    { coalesce: false },
                  );
                  setShowPicker(false);
                }}
              />
            )}
            {!current && cover.fileId && <p className="text-xs text-amber-700">The configured cover photo is not in this folder; the first photo is shown instead.</p>}
          </Section>

          <Section
            title="Framing"
            description="Each device keeps its own crop. Pick a device, then drag the photo in the preview."
          >
            <Segmented label="Device" value={device} options={DEVICE_OPTIONS} onChange={setDevice} hideLabel />
            <div className="flex gap-2">
              <Button variant={repositioning ? "primary" : "secondary"} className="flex-1" onClick={() => setRepositioning(!repositioning)}>
                <Move size={14} aria-hidden /> {repositioning ? "Done repositioning" : "Reposition in preview"}
              </Button>
            </div>
            <Slider
              label="Zoom"
              min={LIMITS.zoom.min}
              max={LIMITS.zoom.max}
              step={0.01}
              value={framing.zoom}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => update((c) => void (c.cover.framing[device] = { ...framing, zoom: v }))}
            />
            <Slider
              label="Height"
              min={LIMITS.height.min}
              max={LIMITS.height.max}
              value={framing.height}
              format={(v) => `${Math.round(v)}% of screen`}
              onChange={(v) => update((c) => void (c.cover.framing[device] = { ...framing, height: v }))}
            />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => update((c) => void (c.cover.framing[device] = centeredFraming(framing)), { coalesce: false })}>
                <Crosshair size={14} aria-hidden /> Center
              </Button>
              <Button
                onClick={() =>
                  update((c) => void (c.cover.framing[device] = { x: 0.5, y: 0.5, zoom: 1, height: COVER_HEIGHT_DEFAULTS[style][device] }), { coalesce: false })
                }
              >
                <RotateCcw size={14} aria-hidden /> Reset
              </Button>
              <Button
                title="Use this position and zoom on the other devices (heights stay as they are)"
                onClick={() =>
                  update(
                    (c) => {
                      for (const d of DEVICES) if (d !== device) c.cover.framing[d] = { ...framing, height: c.cover.framing[d].height };
                    },
                    { coalesce: false },
                  )
                }
              >
                <Copy size={14} aria-hidden /> Apply to all
              </Button>
            </div>
            <p className="text-xs text-stone-500 tabular-nums">
              Position {Math.round(framing.x * 100)}% × {Math.round(framing.y * 100)}%
            </p>
          </Section>

          <Section title="Overlay">
            <ColorField label="Overlay colour" value={cover.overlay.color} onChange={(v) => update((c) => void (c.cover.overlay.color = v))} />
            <Slider
              label="Overlay opacity"
              min={0}
              max={LIMITS.overlayOpacity.max}
              step={0.01}
              value={cover.overlay.opacity}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={(v) => update((c) => void (c.cover.overlay.opacity = v))}
            />
          </Section>
        </>
      )}

      <Section title="Cover text" description={overlayText ? undefined : "With this style the title sits beside or below the photo in the gallery's text colour."}>
        {overlayText && (
          <div className="flex items-start gap-4">
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-stone-800">Position</p>
              <PositionPicker
                value={cover.text.position}
                onChange={(position) =>
                  update(
                    (c) => {
                      c.cover.text.position = position;
                      c.cover.text.align = position.endsWith("left") ? "left" : position.endsWith("right") ? "right" : "center";
                    },
                    { coalesce: false },
                  )
                }
              />
            </div>
            <div className="min-w-0 flex-1">
              <ColorField label="Text colour" value={cover.text.color} onChange={(v) => update((c) => void (c.cover.text.color = v))} />
            </div>
          </div>
        )}
        <Segmented<TextAlign>
          label="Alignment"
          value={cover.text.align}
          onChange={(v) => update((c) => void (c.cover.text.align = v))}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Center" },
            { value: "right", label: "Right" },
          ]}
        />
        <Select
          label="Title font"
          value={cover.text.fontFamily || ""}
          options={[{ value: "", label: `Heading font (${config.appearance.headingFont})` }, ...FONT_OPTIONS]}
          onChange={(v) => update((c) => void (c.cover.text.fontFamily = v))}
        />
        <Slider
          label="Title size"
          min={LIMITS.fontSize.min}
          max={LIMITS.fontSize.max}
          value={cover.text.fontSize}
          format={(v) => `${v}px`}
          hint="Desktop size; tablets and phones scale it down automatically."
          onChange={(v) => update((c) => void (c.cover.text.fontSize = v))}
        />
        <Toggle label="Uppercase title" checked={cover.text.uppercase} onChange={(v) => update((c) => void (c.cover.text.uppercase = v))} />
        <Toggle
          label="Show photographer name"
          checked={cover.text.showPhotographer}
          hint={!config.photographer.name ? "Add a name under Details first." : undefined}
          onChange={(v) => update((c) => void (c.cover.text.showPhotographer = v))}
        />
        {overlayText && (
          <Toggle label="Scroll indicator" checked={cover.showScrollIndicator} onChange={(v) => update((c) => void (c.cover.showScrollIndicator = v))} />
        )}
      </Section>
    </>
  );
}

/* -------------------------------------------------------------------------- */

function LayoutPanel({ editor, config }: SidebarProps) {
  const { update } = editor;
  const g = config.gallery;
  const meta = LAYOUT_LABELS[g.layout];
  return (
    <>
      <Section title="Layout" description={meta.hint}>
        <OptionCards<LayoutName>
          label="Gallery layout"
          value={g.layout}
          onChange={(v) => update((c) => void (c.gallery.layout = v), { coalesce: false })}
          options={LAYOUTS.map((l) => ({ value: l, label: LAYOUT_LABELS[l].label, preview: LAYOUT_SCHEMATICS[l] }))}
        />
      </Section>
      <Section title="Spacing & size">
        {meta.usesColumns ? (
          <>
            {DEVICES.map((d) => (
              <Slider
                key={d}
                label={`${g.layout === "justified" ? "Density" : "Columns"} · ${d}`}
                min={LIMITS.columns.min}
                max={d === "mobile" ? 3 : LIMITS.columns.max}
                value={g.columns[d]}
                onChange={(v) => update((c) => void (c.gallery.columns[d] = v))}
              />
            ))}
          </>
        ) : (
          <p className="text-xs text-stone-500">This layout arranges photos automatically, so it has no column setting.</p>
        )}
        {g.layout === "grid" && (
          <Segmented<GridAspect>
            label="Cell shape"
            value={g.gridAspect}
            onChange={(v) => update((c) => void (c.gallery.gridAspect = v))}
            options={GRID_ASPECTS.map((a) => ({ value: a, label: { square: "Square", portrait: "4:5", landscape: "3:2" }[a] }))}
          />
        )}
        <Slider label="Spacing" min={LIMITS.gap.min} max={LIMITS.gap.max} value={g.gap} format={(v) => `${v}px`} onChange={(v) => update((c) => void (c.gallery.gap = v))} />
        <Slider
          label="Maximum width"
          min={LIMITS.maxWidth.min}
          max={LIMITS.maxWidth.max}
          step={20}
          value={g.maxWidth}
          format={(v) => `${v}px`}
          hint={g.layout === "cinematic" ? "Cinematic bands always span the full width." : undefined}
          onChange={(v) => update((c) => void (c.gallery.maxWidth = v))}
        />
      </Section>
      <Section title="Order & captions">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Select<SortBy>
              label="Sort by"
              value={g.sortBy}
              onChange={(v) => update((c) => void (c.gallery.sortBy = v), { coalesce: false })}
              options={[
                { value: "name", label: "Filename" },
                { value: "dateTaken", label: "Date taken" },
                { value: "created", label: "Date uploaded" },
                { value: "modified", label: "Date modified" },
              ]}
            />
          </div>
          <Button
            title={g.sortDirection === "asc" ? "Ascending — click for descending" : "Descending — click for ascending"}
            onClick={() => update((c) => void (c.gallery.sortDirection = c.gallery.sortDirection === "asc" ? "desc" : "asc"), { coalesce: false })}
            className="h-[38px]"
          >
            {g.sortDirection === "asc" ? <ArrowDownAZ size={16} aria-label="Ascending" /> : <ArrowUpAZ size={16} aria-label="Descending" />}
          </Button>
        </div>
        <Toggle
          label="Show filenames"
          checked={g.showFilenames}
          hint={g.layout === "cinematic" ? "Not shown in the cinematic layout; visible in the fullscreen viewer." : undefined}
          onChange={(v) => update((c) => void (c.gallery.showFilenames = v))}
        />
      </Section>
    </>
  );
}

/* -------------------------------------------------------------------------- */

function StylePanel({ editor, config }: SidebarProps) {
  const { update } = editor;
  const a = config.appearance;
  return (
    <>
      <Section title="Theme" description="Choosing a theme resets the colours below to its palette.">
        <OptionCards
          label="Theme"
          value={a.theme}
          columns={3}
          onChange={(theme) =>
            update(
              (c) => {
                c.appearance.theme = theme;
                c.appearance.backgroundColor = THEME_PRESETS[theme].backgroundColor;
                c.appearance.textColor = THEME_PRESETS[theme].textColor;
              },
              { coalesce: false },
            )
          }
          options={THEMES.map((t) => ({
            value: t,
            label: THEME_PRESETS[t].label,
            preview: (
              <span className="flex h-10 items-center justify-center font-serif text-lg" style={{ background: THEME_PRESETS[t].backgroundColor, color: THEME_PRESETS[t].textColor }}>
                Aa
              </span>
            ),
          }))}
        />
        <div className="grid grid-cols-2 gap-3">
          <ColorField label="Background" value={a.backgroundColor} onChange={(v) => update((c) => void (c.appearance.backgroundColor = v))} />
          <ColorField label="Text" value={a.textColor} onChange={(v) => update((c) => void (c.appearance.textColor = v))} />
        </div>
      </Section>
      <Section title="Typography">
        <Select label="Heading font" value={a.headingFont} options={withCurrent(FONT_OPTIONS, a.headingFont)} onChange={(v) => update((c) => void (c.appearance.headingFont = v))} />
        <Select label="Body font" value={a.bodyFont} options={withCurrent(FONT_OPTIONS, a.bodyFont)} onChange={(v) => update((c) => void (c.appearance.bodyFont = v))} />
        <p className="text-xs leading-relaxed text-stone-500">Fonts are bundled with the site, so visitors never load them from a third-party service.</p>
      </Section>
    </>
  );
}

function withCurrent(options: typeof FONT_OPTIONS, current: string) {
  return options.some((o) => o.value === current) ? options : [{ value: current, label: `${current} (custom)`, group: "System" }, ...options];
}

/* -------------------------------------------------------------------------- */

function ViewingPanel({ editor, config, gallery }: SidebarProps) {
  const { update } = editor;
  const f = config.features;
  return (
    <Section title="Viewing & downloads">
      <Toggle label="Fullscreen viewer" checked={f.fullscreen} hint="Click a photo to open it large, with swipe, zoom and keyboard navigation." onChange={(v) => update((c) => void (c.features.fullscreen = v))} />
      <Toggle label="Download button in viewer" checked={f.downloads} onChange={(v) => update((c) => void (c.features.downloads = v))} />
      <Toggle
        label="“Download all” button"
        checked={f.downloadAll}
        hint={gallery.folderUrl ? "Opens the Google Drive folder, where Drive offers a ZIP download of every photo." : "Only available for Google Drive galleries."}
        onChange={(v) => update((c) => void (c.features.downloadAll = v))}
      />
      <p className="rounded-md bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
        Hiding download buttons is a design choice, not protection: anyone who can see the gallery can save the photos, and the shared Drive
        folder itself stays accessible to anyone with its link.
      </p>
    </Section>
  );
}

/* -------------------------------------------------------------------------- */

function PublishPanel({ editor, gallery, config, publish }: SidebarProps) {
  const isDrive = gallery.source.kind === "drive";
  return (
    <>
      <Section title="Publish this gallery" description="Visitors see the config.json stored in the Drive folder. Your edits stay in this browser until you upload it.">
        <ol className="space-y-4 text-sm text-stone-700">
          <Step n={1} title="Download the configuration">
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="primary" onClick={publish.exportFile}>
                <Download size={14} aria-hidden /> Download config.json
              </Button>
              <Button onClick={publish.copyJson}>
                <FileJson size={14} aria-hidden /> Copy JSON
              </Button>
            </div>
          </Step>
          <Step n={2} title="Upload it to the gallery folder">
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              Put <code>config.json</code> next to the photos. If one already exists, use Drive's <em>Manage versions → Upload new version</em>, or
              delete the old file — the newest <code>config.json</code> wins.
            </p>
            {isDrive && gallery.folderUrl && (
              <a href={gallery.folderUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-stone-900 underline underline-offset-2">
                Open the folder in Google Drive <ExternalLink size={12} aria-hidden />
              </a>
            )}
            {!isDrive && <p className="mt-1 text-xs text-stone-500">Demo galleries are built in, so their configuration cannot be published.</p>}
          </Step>
          <Step n={3} title="Share the gallery link">
            {isDrive && (
              <div className="mt-2">
                <AccessModeField value={publish.linkAccess} onChange={publish.setLinkAccess} privateAvailable={publish.privateAvailable} name="publish-access" />
              </div>
            )}
            <div className="mt-2 flex gap-2">
              <input readOnly value={publish.galleryUrl} aria-label="Gallery link" className="min-w-0 flex-1 rounded-md border border-stone-300 bg-stone-50 px-2 py-1.5 font-mono text-[11px] text-stone-700" onFocus={(e) => e.target.select()} />
              <Button onClick={publish.copyLink}>
                <Link2 size={14} aria-hidden /> Copy
              </Button>
            </div>
            {publish.localOnlyLink && (
              <p className="mt-2 text-xs leading-relaxed text-amber-700">
                This link points at your computer. Set <code>VITE_SITE_URL</code> in <code>.env.local</code> to your deployed site (for example{" "}
                <code>https://you.github.io/photos/</code>) and restart <code>npm run dev</code> to copy public links.
              </p>
            )}
          </Step>
          <Step n={4} title="Check the published gallery">
            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={editor.reload} title="Reload the folder from Google Drive">
                <RotateCcw size={14} aria-hidden /> Reload from Drive
              </Button>
              <a href={publish.galleryUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-[13px] font-medium text-stone-800 hover:bg-stone-50">
                Open gallery <ExternalLink size={13} aria-hidden />
              </a>
            </div>
          </Step>
        </ol>
      </Section>

      <Section title="Configuration file">
        <div className="flex flex-wrap gap-2">
          <Button onClick={publish.importFile}>
            <Upload size={14} aria-hidden /> Import config.json
          </Button>
          <Button variant="danger" onClick={editor.resetToDefaults}>
            <RotateCcw size={14} aria-hidden /> Reset to defaults
          </Button>
        </div>
        {gallery.configWarnings.length > 0 && (
          <div className="rounded-md bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-semibold">The published config.json had problems:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {gallery.configWarnings.slice(0, 12).map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        <details className="text-xs text-stone-600">
          <summary className="cursor-pointer select-none font-medium text-stone-700">Preview JSON</summary>
          <pre className="mt-2 max-h-80 overflow-auto rounded-md bg-stone-900 p-3 text-[11px] leading-relaxed text-stone-100">{serializeConfig(config)}</pre>
        </details>
        <p className="text-xs leading-relaxed text-stone-500">The configuration contains only display settings — never API keys or passwords.</p>
      </Section>
    </>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-stone-900 text-[11px] font-semibold text-white">{n}</span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-stone-900">{title}</p>
        {children}
      </div>
    </li>
  );
}
