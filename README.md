# Photo Galleries

A static, open-source photography gallery and visual gallery editor. Photos and settings live in **Google Drive folders**; the site itself is plain HTML/JS hosted for free on **GitHub Pages**. There is no backend, database, account system or subscription.

- **Gallery viewer** – `/gallery/?folder=FOLDER_ID` – a quiet, photography-first page with a hero cover, six layouts, three themes and a fullscreen viewer (PhotoSwipe) with swipe, pinch-zoom, keyboard navigation and downloads.
- **Visual editor** – `/editor/?folder=FOLDER_ID` – design a gallery with a live device preview, drag and zoom the cover photo separately for desktop, tablet and mobile, then export `config.json`. The editor runs **locally** (`npm run dev`); the deployed site only shows galleries unless you opt in (see [Where the editor runs](#where-the-editor-runs)).
- **One deployment, unlimited galleries.** Creating or changing a gallery never requires a commit or a redeploy: drop a new `config.json` into the Drive folder and every visitor gets it on their next page load.
- **Demo mode** that works without any Google setup.

> **Link-based sharing, not private storage.** Anyone who has a gallery link (or the Drive folder link) can view and download the photos. See [Security and privacy](#security-and-privacy).

---

## Contents

1. [Quick start](#quick-start)
2. [Publishing a gallery](#publishing-a-gallery)
3. [Google Drive API key](#google-drive-api-key)
4. [Deploying to GitHub Pages](#deploying-to-github-pages)
5. [Configuration reference](#configuration-reference)
6. [How images are served (and limitations)](#how-images-are-served-and-limitations)
7. [Security and privacy](#security-and-privacy)
8. [Architecture and trade-offs](#architecture-and-trade-offs)
9. [Development](#development)
10. [Credits and license](#credits-and-license)

---

## Quick start

Requirements: Node.js 20.19+ (22 LTS recommended).

```bash
npm install
npm run dev
```

Open <http://localhost:5173>. Without an API key you can use the demos straight away:

| Demo | Gallery | Editor | Shows |
| --- | --- | --- | --- |
| Coastal Light | `/gallery/?demo=coastal` | `/editor/?demo=coastal` | light theme, masonry, fullscreen cover, separate mobile framing |
| Into the Mountains | `/gallery/?demo=mountains` | `/editor/?demo=mountains` | dark theme, editorial layout, banner cover |
| Slow Mornings | `/gallery/?demo=mornings` | `/editor/?demo=mornings` | warm theme, justified rows, split cover |

To load your own Drive folders locally, copy `.env.example` to `.env.local`, add `VITE_GOOGLE_API_KEY` (see below) and `VITE_SITE_URL` (your deployed site, e.g. `https://you.github.io/photos/`, so the editor copies public gallery links rather than `localhost` ones), then restart `npm run dev`.

### Where the editor runs

The editor is a local tool. `npm run dev` always includes it; production builds (`npm run build`, and therefore the deployed site) leave out `/editor/` and every link to it, so visitors only see galleries. `npm run preview` serves that production build, so it has no editor either.

To publish the editor too, build with `VITE_PUBLIC_EDITOR=true` — on GitHub, add the repository variable `PUBLIC_EDITOR` = `true` (*Settings → Secrets and variables → Actions → Variables*). This is a convenience setting, not a security boundary: the editor never writes to Drive, so a public editor only lets people design configs in their own browser for folders they can already read.

Other scripts:

```bash
npm run build      # type-check and build into dist/
npm run preview    # serve the production build locally
npm test           # run the unit tests (Vitest)
npm run typecheck  # TypeScript only
```

---

## Publishing a gallery

1. **Upload photos** to a new Google Drive folder (JPEG, PNG, WebP, GIF, AVIF; HEIC also works through Drive's previews).
2. **Share the folder**: *Share → General access → Anyone with the link → Viewer*.
3. **Open the editor** (`npm run dev` → <http://localhost:5173/editor/>) and **paste the folder link**.
4. **Customise** title, description, layout, theme, typography and viewing options.
5. **Pick a cover photo** and **frame it**: click *Reposition in preview* (or hover the cover and click *Reposition cover*), then drag the photo, scroll / pinch to zoom, or use the arrow keys and `+`/`-`. Switch between desktop, tablet and mobile — each device keeps its own crop.
6. **Export** – the *Export* button downloads `config.json`.
7. **Upload `config.json` into the same Drive folder.** If one already exists, use Drive's *Manage versions → Upload new version* (keeps the same file) or delete the old one. When several `config.json` files exist, the most recently modified one wins.
8. **Copy the gallery link** (*Copy link* in the toolbar or the *Publish* tab) and share it.
9. Back in the editor, *Publish → Reload from Drive* confirms the status shows **“Matches the published config.json”**.

### Drafts vs. published configuration

- Every change in the editor is **auto-saved as a local draft** in your browser's `localStorage`, keyed by folder ID. The toolbar always shows which state you are in:
  - 🟢 *Matches the published config.json* – nothing to publish.
  - 🟠 *Unpublished changes · draft saved in this browser* – visitors still see the old configuration.
  - ⚪ *No config.json in the folder yet · showing defaults*.
- *Discard draft* returns to the published configuration. Drafts are listed on the editor's start page.
- Drafts never leave your browser; clearing site data deletes them. Export to keep a copy.
- *Import* loads any `config.json` (it is validated and repaired where possible); *Reset to defaults* starts over. Undo/redo: ⌘Z / ⇧⌘Z (Ctrl on Windows).

Folders without a `config.json` still work: they use sensible defaults (folder name as title, first photo as cover, masonry layout).

---

## Google Drive API key

Visitors never sign in. The site reads public folders with a browser API key.

1. Open the [Google Cloud console](https://console.cloud.google.com/) and create (or select) a project.
2. *APIs & Services → Library* → enable **Google Drive API**.
3. *APIs & Services → Credentials → Create credentials → API key*.
4. **Restrict the key** (*Edit API key*):
   - **Application restrictions → Websites (HTTP referrers)**. Add one entry per origin that serves the site, e.g.
     - `https://<your-user>.github.io/*`
     - `https://photos.example.com/*` (custom domain)
     - `http://localhost:5173/*` and `http://localhost:4173/*` (development and `npm run preview`; you can use a separate development key instead)

     The site sends only its **origin** as referrer to Google (`strict-origin-when-cross-origin`), so restrict by origin (`https://user.github.io/*`), not by repository path.
   - **API restrictions → Restrict key → Google Drive API** only.
5. Put the key in `.env.local` for development (`VITE_GOOGLE_API_KEY=...`) and in the GitHub secret `GOOGLE_API_KEY` for deployment.

**The key is public.** Anything prefixed with `VITE_` is compiled into the JavaScript bundle and visible to every visitor. That is normal for browser keys; the restrictions above are what protect it from abuse on other sites. Never use a key that has access to anything but the Drive API, and never put a key or token into `config.json`.

Quotas: the Drive API is free, and its default per-project quota is far beyond hobby use. A gallery page load costs 2–3 API requests regardless of the number of photos (folder metadata, folder listing in pages of 1,000, `config.json`).

---

## Deploying to GitHub Pages

The repository includes `.github/workflows/deploy.yml`, which tests, builds and deploys on every push to `main`.

1. Push this project to a GitHub repository.
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.
3. *Settings → Secrets and variables → Actions → New repository secret*: name `GOOGLE_API_KEY`, value = your restricted key.
4. Push to `main` (or run the workflow manually under *Actions*). The site appears at `https://<user>.github.io/<repository>/`.

The base path is configured automatically: the workflow passes `actions/configure-pages`' `base_path` (`/<repository>` for project sites, empty for `<user>.github.io` repositories and custom domains) to Vite as `VITE_BASE_PATH`.

### Routing on static hosting

Each interface is a real HTML file (`index.html`, `gallery/index.html`, `editor/index.html` when the editor is included, plus `404.html`), and all state is in the query string. Direct links such as `https://user.github.io/photos/gallery/?folder=…` therefore work on GitHub Pages without hash routing or 404 redirects, including under repository sub-paths.

### Custom domain (optional)

1. Add a `CNAME` DNS record pointing `photos.example.com` to `<user>.github.io` (or `A`/`AAAA` records for an apex domain, as described in GitHub's docs).
2. *Settings → Pages → Custom domain*: enter the domain and enable *Enforce HTTPS*.
3. Re-run the workflow (the base path becomes `/` automatically) and add the domain to the API key's referrer restrictions.

### Other static hosts

Run `VITE_BASE_PATH=/ npm run build` (or your sub-path) and upload `dist/`. Any host that serves `gallery/index.html` for `/gallery/` works (Netlify, Cloudflare Pages, S3, …).

---

## Configuration reference

`config.json` is versioned (`"version": 1`). Every field is optional; missing or invalid values fall back to defaults and the problem is reported in the editor (*Publish* tab) and the browser console — a broken file never breaks a gallery. Unknown fields are dropped. Files without a version are treated as legacy and migrated.

```jsonc
{
  "version": 1,
  "title": "Summer Memories",
  "subtitle": "August 2026",
  "description": "Shown above the photos. Line breaks are kept.",
  "photographer": { "name": "", "website": "https://…", "logoUrl": "https://…/logo.png" },
  "appearance": {
    "theme": "light",               // light | dark | warm
    "backgroundColor": "#faf9f6",   // hex colours only
    "textColor": "#222222",
    "headingFont": "Cormorant Garamond",
    "bodyFont": "Inter"
  },
  "gallery": {
    "layout": "masonry",            // masonry | grid | justified | editorial | single | cinematic
    "columns": { "desktop": 3, "tablet": 2, "mobile": 1 },   // 1–6 (density for justified rows)
    "gap": 12,                      // px, 0–64
    "maxWidth": 1600,               // px, 640–3000
    "sortBy": "name",               // name | dateTaken | created | modified
    "sortDirection": "asc",         // asc | desc
    "showFilenames": false,
    "gridAspect": "square"          // square | portrait | landscape (uniform grid only)
  },
  "cover": {
    "enabled": true,
    "fileId": "GOOGLE_DRIVE_FILE_ID",  // any photo in the folder; first photo if missing
    "style": "fullscreen",          // fullscreen | banner | framed | split | minimal | none
    "overlay": { "color": "#000000", "opacity": 0.25 },       // opacity 0–0.9
    "text": {
      "position": "bottom-center",  // top|center|bottom - left|center|right
      "align": "center",            // left | center | right
      "color": "#ffffff",           // used when text sits on the photo
      "fontFamily": "",             // empty = heading font
      "fontSize": 56,               // desktop px; scaled down on tablet/mobile
      "uppercase": false,
      "showPhotographer": true
    },
    "framing": {
      "desktop": { "x": 0.5,  "y": 0.3, "zoom": 1.2, "height": 85 },
      "tablet":  { "x": 0.5,  "y": 0.4, "zoom": 1.1, "height": 70 },
      "mobile":  { "x": 0.75, "y": 0.4, "zoom": 1,   "height": 90 }
    },
    "showScrollIndicator": true
  },
  "features": { "downloads": true, "downloadAll": true, "fullscreen": true }
}
```

Fonts available out of the box (self-hosted, no Google Fonts requests): Cormorant Garamond, Playfair Display, EB Garamond, Lora, Fraunces, Georgia, Inter, DM Sans, Jost, Manrope, Montserrat, System Sans. Any other name is used as a CSS font family with a fallback (useful for fonts installed on the viewer's device).

### Cover framing model

Framing is stored per device class (mobile < 640 px ≤ tablet < 1024 px ≤ desktop, measured on the gallery's width) as normalised numbers, never pixels:

- The photo is scaled to **cover** the frame, then multiplied by `zoom` (1–4). The frame is always completely filled, and the aspect ratio is always preserved.
- `x` / `y` (0–1) choose which part of the overflowing image is visible — identical to CSS `object-position` percentages (0 = left/top edge, 1 = right/bottom edge). Because positions are clamped to 0–1, dragging can never reveal empty space.
- `height` is a percentage of the viewport height (`svh`, so mobile browser toolbars do not cause jumps). For compatibility, strings like `"85svh"`, `"85vh"` or `"85%"` are accepted on import.
- Missing tablet/mobile entries inherit the desktop position and zoom.

The renderer is pure CSS (`object-fit: cover; object-position: x% y%; transform: scale(zoom); transform-origin: x% y%`). The editor uses the same React component, inside a simulated device viewport, and `src/cover/framing.ts` contains the matching math for drag/zoom gestures. A unit test proves the CSS model and the math agree, so the editor preview and the published gallery crop identically. Original images are never modified.

---

## How images are served (and limitations)

Drive offers no official public image CDN, so each photo gets an ordered list of candidate URLs and the browser falls back to the next one if a URL fails:

1. **`thumbnailLink`** from the Drive API (a documented field). It points to Google's image CDN (`lh3.googleusercontent.com`), is resized on the fly by rewriting its `=s220` suffix to the size the layout needs (240 – 2560 px), and loads fast. *Limitations:* the link is **short-lived** (hours) and the size suffix is not formally documented. If a page stays open long enough for links to expire, the next fallback is used.
2. **`https://drive.google.com/thumbnail?id=…&sz=s…`** – undocumented but long-standing. Used only as a fallback.
Originals are deliberately **not** loaded through the API (`files.get?alt=media`). A gallery that falls back to full-size API downloads for many photos at once looks like scraping to Google, which then blocks file downloads from the visitor's whole network for a few hours (see [Troubleshooting](#troubleshooting)). If both thumbnail URLs fail, the tile shows a placeholder instead.

Further notes:

- **No CORS issues for display**: images are loaded with `<img>` elements, which do not need CORS. API calls (`fetch`) go to `www.googleapis.com`, which supports CORS.
- **Downloads**: the viewer's download button and the originals use Drive's `webContentLink` (`drive.google.com/uc?export=download`). Google may show a *“can't scan for viruses”* page for large files and may temporarily block downloads of very popular files (download quota). **Download all** opens the Drive folder, where Drive's own *Download* zips the folder.
- **Dimensions** come from Drive's `imageMediaMetadata` (EXIF rotation applied). For files without metadata a 3:2 placeholder is used until the thumbnail loads; the real ratio is then applied.
- **Formats**: anything Drive can preview is displayed via thumbnails, including HEIC. Non-image files and sub-folders are ignored.
- **Resource keys**: folders shared before Google's 2021 security update may need a resource key. Links containing `resourcekey=` are handled (`&rk=` in gallery URLs). Thumbnail links returned by the API are pre-signed and should work.
- **Caching**: the folder listing is never cached (`cache: no-store`). `config.json` is the only file whose contents are downloaded through the API, and that download is the request Google limits most for anonymous visitors, so each browser keeps a copy in `localStorage` and downloads it again only when the listing reports a newer `modifiedTime`. A replaced `config.json` therefore still shows up on the next reload. If the download fails, the last saved copy is used and a warning is reported. Image renditions use fixed size steps, so the browser cache is reused across layouts.
- **Large folders**: listings are paginated (1,000 files per request). Galleries of 1,000+ photos work; only images near the viewport are requested.
- **Sub-folders** are not traversed — one folder is one gallery.

### Troubleshooting

- **`403` on `…/files/<id>?alt=media` with an HTML page saying *“We're sorry… your computer or network may be sending automated queries”*.** This is Google's anti-abuse block. It applies to an **IP address**, not to your API key or quota: other networks (e.g. a phone on mobile data) keep working, and changing the key does not help. It only affects file downloads; the folder listing keeps working. It usually lifts by itself within a few hours, sooner if you stop reloading. Heavy reloading during development (many photos × many reloads) is the usual trigger. While it lasts, galleries fall back to the last cached `config.json` or to the default settings. Versions before the fix also downloaded original photos through the API whenever a thumbnail failed, which made this much more likely.
- **`403` with JSON mentioning a referrer** – add the site's origin to the API key's restrictions (see [Google Drive API key](#google-drive-api-key)).

---

## Security and privacy

- **Anyone with the link can see the photos.** A Drive folder shared as *Anyone with the link* is readable by anyone who has (or guesses) its URL, and the gallery link contains the folder ID. This project is for casual sharing with friends and family, not for confidential photos.
- **There is no password protection**, deliberately: a JavaScript-only password would be theatre, because the folder and images remain publicly accessible.
- **Hiding download buttons does not prevent downloading.** It only removes the button; viewers can always save what their browser displays.
- **The API key is public** (it ships in the JavaScript). Restrict it to your site's referrers and to the Drive API only, as described above. It is never written into configuration files, drafts or exports, and the config validator drops unknown fields such as `apiKey` or `token`.
- **Configuration values are rendered safely**: React escapes all text, colours must be hex values, links must be `http(s)` (no `javascript:`/`data:` URLs), font names are restricted to letters, digits, spaces and hyphens, and prototype-pollution keys are ignored.
- **No tracking.** No analytics, cookies, telemetry or third-party scripts. Fonts are self-hosted. Production pages ship a Content-Security-Policy that only allows scripts from the site itself and network requests to `www.googleapis.com`.
- What visitors' browsers *do* contact: Google (API requests and images, which Google may log as for any Drive usage), and — only in demo galleries — Lorem Picsum. A photographer logo URL in a config is loaded from wherever it points (with `no-referrer`).
- The editor never writes to Google Drive; publishing is a manual upload by the folder owner. It stores drafts only in the local browser, and by default it is not part of the deployed site at all.

---

## Architecture and trade-offs

```
src/
├── config/        schema types, defaults, validation + migrations, import/export
├── drive/         Drive URL parsing, API client (pagination, retries, dedup, errors)
├── sources/       photo model + loaders: Google Drive and demo
├── cover/         crop math (framing.ts), Cover renderer, drag/pinch/wheel gestures
├── gallery/       GalleryView, layouts/, lazy SmartImage, viewport context
├── viewer/        PhotoSwipe lightbox (loaded on demand)
├── editor/        editor page, sidebar panels, device preview, drafts, undo/redo
├── demo/          demo galleries (Unsplash photos via Lorem Picsum)
├── pages/         start page, gallery page, messages
└── entries/       one entry per HTML page
```

Key decisions:

- **Real HTML files instead of a client router.** `/gallery/` and `/editor/` are separate Vite entry points. Direct URLs work on any static host without hacks; the public gallery bundle does not contain the editor.
- **Editor preview = the real gallery.** The gallery never reads `window` sizes or uses media queries; it renders into a *viewport context* (device class from its own width, `--g-vh` for 1% of the viewport height). The editor renders the same `GalleryView` into a scaled device frame and passes the frame's height, so breakpoints, `svh`-based cover heights and crops match the published page exactly.
- **CSS-only cover rendering** (see [Cover framing model](#cover-framing-model)) – no measuring or JS layout for visitors, identical results everywhere.
- **No OAuth, no Drive writes** in this version. Publishing is “export and upload”. The Drive client is a small interface (`DriveClient`) so an authenticated client with `files.update` could be added later behind the editor's *Export* action without touching the gallery.
- **Layouts**: masonry and justified rows use React Photo Album; uniform grid, editorial, single-column and cinematic are small custom components (the editorial and cinematic planners are pure functions with tests).
- **Load order and performance**: (1) folder listing and `config.json`, (2) the cover image — thumbnails wait until it has loaded (or 4 s pass), (3) photo tiles rendered **20 at a time** as the visitor scrolls (`BATCH_SIZE` in `src/gallery/loading.ts`), each image requested only when it is within about half a screen of the viewport. Then: at most 8 concurrent image downloads, fixed rendition sizes (240 – 2560 px, chosen from the rendered size and device pixel ratio), reserved aspect-ratio boxes (no layout shift), a blurred tiny preview under the cover, skeleton while loading, PhotoSwipe and fonts loaded only when needed, at most 4 concurrent API requests with de-duplication and exponential back-off.
- **Validation without a schema library** – a small hand-written validator keeps the bundle light and produces readable warnings.

---

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run build      # production build in dist/
npm run preview    # http://localhost:4173
```

Tests (Vitest) cover Drive URL parsing, configuration validation, default merging and migrations, import/export round-trips, cover positioning/zoom math (including CSS-vs-math equivalence), responsive framing, layout planners, photo sorting, draft persistence and Drive API error handling (pagination, retries, rate limits, network errors, de-duplication).

To add a layout: create a component in `src/gallery/layouts/`, add its name to `LAYOUTS` in `src/config/types.ts`, and register it in `src/gallery/layouts/index.tsx`. To change the schema: bump `CONFIG_VERSION`, add a migration in `src/config/validate.ts` and a test.

---

## Credits and license

- Demo photographs are from [Unsplash](https://unsplash.com) under the [Unsplash License](https://unsplash.com/license), served by [Lorem Picsum](https://picsum.photos). Each photographer is credited in the demo galleries' footers and in `src/demo/data.ts`. Demo images are not bundled in the repository.
- Built with React, TypeScript, Vite, Tailwind CSS, React Photo Album, PhotoSwipe, Lucide and Fontsource.
- Released under the [MIT License](LICENSE).
