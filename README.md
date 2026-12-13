# Photo Galleries

A static, open-source photography gallery and visual gallery editor. Photos and settings live in **Google Drive folders**; the site itself is plain HTML/JS hosted for free on **GitHub Pages**. There is no backend, database, account system or subscription.

- **Gallery viewer** – `/gallery/?folder=FOLDER_ID` – a quiet, photography-first page with a hero cover, six layouts, three themes and a fullscreen viewer (PhotoSwipe) with swipe, pinch-zoom, keyboard navigation and downloads.
- **Visual editor** – `/editor/?folder=FOLDER_ID` – design a gallery with a live device preview, drag and zoom the cover photo separately for desktop, tablet and mobile, choose **Public** or **Private**, then export `config.json` and copy the link. The editor is part of the deployed site; it never writes to Drive.
- **Public and private galleries.** Public galleries work for anyone with the link, as before. Private galleries keep the Drive folder *Restricted*: visitors connect their Google account (read-only) and Google Drive decides whether they may see it. See [Private galleries](#private-galleries-google-sign-in).
- **One deployment, unlimited galleries.** Creating or changing a gallery never requires a commit or a redeploy: drop a new `config.json` into the Drive folder and every visitor gets it on their next page load.
- **Demo mode** that works without any Google setup.

> **Public galleries are link-based sharing.** Anyone who has a public gallery link (or the Drive folder link) can view and download the photos. For selected people only, use a [private gallery](#private-galleries-google-sign-in). See [Security and privacy](#security-and-privacy).

---

## Contents

1. [Quick start](#quick-start)
2. [Publishing a gallery](#publishing-a-gallery)
3. [Google Drive API key](#google-drive-api-key)
4. [Private galleries (Google sign-in)](#private-galleries-google-sign-in)
5. [Deploying to GitHub Pages](#deploying-to-github-pages)
6. [Configuration reference](#configuration-reference)
7. [How images are served (and limitations)](#how-images-are-served-and-limitations)
8. [Security and privacy](#security-and-privacy)
9. [Architecture and trade-offs](#architecture-and-trade-offs)
10. [Development](#development)
11. [Credits and license](#credits-and-license)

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

To load your own Drive folders locally, copy `.env.example` to `.env.local` and add:

- `VITE_GOOGLE_API_KEY` for public folders (see [Google Drive API key](#google-drive-api-key)),
- `VITE_GOOGLE_OAUTH_CLIENT_ID` for private folders (see [Private galleries](#private-galleries-google-sign-in)),
- optionally `VITE_SITE_URL` (your deployed site, e.g. `https://you.github.io/photos/`), so an editor running on `localhost` copies links to the live site rather than `localhost` ones.

Then restart `npm run dev`. The editor is available both locally and on the deployed site (`/editor/`). It is safe to publish: it never writes to Drive, and anyone using it can only read folders they could already open.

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
2. **Share the folder**:
   - *Public gallery*: *Share → General access → Anyone with the link → Viewer*.
   - *Private gallery*: *Share → General access → Restricted*, then add each person as **Viewer**.
3. **Open the editor** (`/editor/` on your site, or <http://localhost:5173/editor/> locally), **choose Public or Private** and **paste the folder link**. For a private folder, click *Connect & design* and sign in with an account that can see it. To make only a link (no design), use *Just copy the … gallery link* — that needs no sign-in.
4. **Customise** title, description, layout, theme, typography and viewing options.
5. **Pick a cover photo** and **frame it**: click *Reposition in preview* (or hover the cover and click *Reposition cover*), then drag the photo, scroll / pinch to zoom, or use the arrow keys and `+`/`-`. Switch between desktop, tablet and mobile — each device keeps its own crop.
6. **Export** – the *Export* button downloads `config.json`.
7. **Upload `config.json` into the same Drive folder.** If one already exists, use Drive's *Manage versions → Upload new version* (keeps the same file) or delete the old one. When several `config.json` files exist, the most recently modified one wins.
8. **Copy the gallery link** (*Copy link* in the toolbar or the *Publish* tab, where you can also switch the link between Public and Private) and share it. Private links end in `&access=private`.
9. Back in the editor, *Publish → Reload from Drive* confirms the status shows **“Matches the published config.json”**.

### Drafts vs. published configuration

- Every change in the editor is **auto-saved as a local draft** in your browser's `localStorage`, keyed by folder ID (with the access mode, so the drafts list reopens private folders privately). Drafts contain only design settings — never photos, file lists, keys or tokens. The toolbar always shows which state you are in:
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

## Private galleries (Google sign-in)

A private gallery link looks like `…/gallery/?folder=FOLDER_ID&access=private` (`&access=public`, or no `access` at all, means public; all older links keep working).

**How it works**

- The folder owner keeps the Drive folder **Restricted** and shares it with specific Google accounts in Drive's own Share dialog.
- A visitor opening the link sees *“Private gallery — Connect with Google”*. Nothing about the gallery (title, cover, file names, configuration) is requested before that.
- *Connect with Google* opens Google's sign-in popup ([Google Identity Services token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)) asking for **read-only Drive access** (`drive.readonly`). The site never asks for write access and never changes sharing.
- Every Drive request then carries the visitor's token (`Authorization: Bearer …`) instead of the API key, so **Google Drive decides** who may see the folder and each file. Without access the visitor sees *“You don't have access to this gallery…”* with *Switch Google account*, *Retry* and *Open in Google Drive* (to check the account or request access).
- The same `config.json`, layouts, cover framing, sorting and viewer options apply as for public galleries.
- `access=private` chooses *how the site signs in*, not the folder's sharing. Choosing Private does **not** make a folder that is shared with *Anyone with the link* private.

**Tokens and sessions**

- The access token lives **in memory only** — never in `localStorage`, `sessionStorage`, IndexedDB, cookies, the URL or logs. There is no refresh token and no client secret.
- Tokens last about an hour. When one expires, already shown photos stay and a *Reconnect* notice appears; reconnecting re-checks access to the folder before loading more.
- The site is a set of separate pages, so **reloading or opening another private gallery asks to connect again** (usually a single click without a consent screen once you have approved the site).
- The *Google* button in a private gallery offers *Switch account*, *Disconnect* (forget the token in this tab) and *Disconnect and revoke access* (also removes the site's access in your Google account). Switching or disconnecting cancels running downloads and frees every private photo held in memory.

### Setting up Google sign-in (Google Cloud)

Use the same Google Cloud project as the API key and stay on the free tier: nothing here needs billing.

1. **Select the project** in the [Google Cloud console](https://console.cloud.google.com/).
2. **Enable the Google Drive API** (*APIs & Services → Library*) if it isn't already.
3. **Branding**: *Google Auth Platform → Branding* — app name, support email, the site's address as home page, and your site's domain (`<user>.github.io` or your custom domain) under *Authorized domains*.
4. **Audience**: *Google Auth Platform → Audience* — *User type: External*. Leave the *Publishing status* on **Testing** while you try it out.
5. **Scope**: *Google Auth Platform → Data access → Add or remove scopes* → add `https://www.googleapis.com/auth/drive.readonly` (*See and download all your Google Drive files*). It is listed as a **restricted** scope.
6. **Create the client**: *Google Auth Platform → Clients → Create client* → *Application type: **Web application***.
7. **Authorized JavaScript origins**: origins are *scheme + host (+ port)* only, **without the repository path**:
   - `https://<user>.github.io` — not `https://<user>.github.io/<repository>/`
   - your custom domain, e.g. `https://photos.example.com`
8. Add the **development origins**: `http://localhost:5173` and `http://localhost:4173` (`npm run preview`).
   *Authorized redirect URIs* stay empty: the popup token flow needs no redirect endpoint and no backend.
9. Copy the **Client ID** (`…apps.googleusercontent.com`). There is no client secret to keep — do not create or use one.
10. **Configure the site**: `.env.local` → `VITE_GOOGLE_OAUTH_CLIENT_ID=…` for development; on GitHub, *Settings → Secrets and variables → Actions → **Variables*** → `GOOGLE_OAUTH_CLIENT_ID` (a repository variable: the client ID is public, not a secret). Redeploy.
11. **Test users**: while the app is in *Testing*, *Audience → Test users* → add every Google account that should be able to open private galleries (you and your viewers).
12. **Test**: restrict a folder, share it with a test user, choose *Private* in the editor, open the link in a private window and connect with that account; then try an account that has no access.

**Limits you should know about**

- In **Testing** mode only registered test users (up to **100**) can connect, and their authorization usually **expires after 7 days**, after which they simply connect again.
- `drive.readonly` is a **restricted scope**. Opening the app to everyone (*Publish app*) requires Google's **restricted-scope verification**, and Google decides whether the use case qualifies. Because everything happens in the browser and no Google data is stored on a server, the extra *security assessment* that applies to server-side storage may not apply — but verification itself is still required. A narrower scope (`drive.file`) does not work for this design, because it would only cover files the visitor picked in this app, not an arbitrary shared folder and its future contents.
- Requests made with visitors' tokens still count against **your project's** Drive API quota.
- Public galleries do not depend on any of this: without a client ID they work exactly as before, and private links show *“Private galleries are not available on this site”*. Private galleries in turn do not need the API key.

### Privacy Policy, Terms of Service and Google verification

The site includes a **Privacy Policy** (`/privacy/`) and **Terms of Service** (`/terms/`), written for the EU (GDPR, ePrivacy, consumer law) and for Google's OAuth requirements, including the *Limited Use* statement of the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy). They are static pages (readable without JavaScript) and are linked from the start page, every gallery footer, the private-gallery screen and the editor.

They name the operator only as the owner of the GitHub account `Stebis-dev`, based in Europe, with contact through the repository's GitHub issues; there is no name or email address. If you fork this project, change those passages in `privacy/index.html` and `terms/index.html`.

Review the texts before publishing: they describe this code as it is, so update them if you add analytics, a backend, other Google scopes or other third-party services. They are not legal advice.

For **Google's OAuth verification** (needed to *Publish app* with the restricted `drive.readonly` scope), in *Google Auth Platform → Branding*:

- **Application home page**: `https://<user>.github.io/<repository>/` (explains the app and how it uses Google data, and links the privacy policy).
- **Privacy policy link**: `https://<user>.github.io/<repository>/privacy/`
- **Terms of service link**: `https://<user>.github.io/<repository>/terms/`
- **Authorized domain**: `<user>.github.io` (or your custom domain). Google requires you to verify ownership in [Google Search Console](https://search.google.com/search-console) — for a GitHub Pages site, use the *URL prefix* property and the *HTML tag* or *HTML file* method.

Google will also ask for a short video showing the sign-in flow and how the app uses the data, and a justification of why `drive.readonly` is needed (see [Limits you should know about](#private-galleries-google-sign-in)).

### Manual test checklist (real Google accounts)

Automated tests use mocked Google sign-in and Drive responses. Before relying on private galleries, check by hand:

- [ ] A restricted folder shared with account A opens after *Connect with Google* as A; photos, cover and `config.json` load.
- [ ] Account B (not shared) gets *“You don't have access…”*; *Switch Google account* to A then works, and nothing from the previous account stays on screen.
- [ ] Removing A's access in Drive and then reloading (or *Retry*) blocks the gallery.
- [ ] Closing the Google popup returns to the connect screen; a blocked popup shows a message and *Connect* can be retried.
- [ ] After an hour (or *Disconnect*) the *Reconnect* flow works.
- [ ] DevTools → Application: no token in Local/Session storage, IndexedDB or cookies; Network: private requests carry `Authorization` and no `key=`.
- [ ] An existing public link (without `access`) still opens without sign-in.

---

## Deploying to GitHub Pages

The repository includes `.github/workflows/deploy.yml`, which tests, builds and deploys on every push to `main`.

1. Push this project to a GitHub repository.
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.
3. *Settings → Secrets and variables → Actions*:
   - **Secrets** tab → *New repository secret*: `GOOGLE_API_KEY` = your restricted key (public galleries). It must be a **repository** secret, not an environment secret: the build job has no environment.
   - **Variables** tab → *New repository variable*: `GOOGLE_OAUTH_CLIENT_ID` = your OAuth client ID (private galleries; optional).

   Both values end up in the public JavaScript bundle; GitHub only keeps them out of the repository.
4. Push to `main` (or run the workflow manually under *Actions*). The site appears at `https://<user>.github.io/<repository>/`.

The base path is configured automatically: the workflow passes `actions/configure-pages`' `base_path` (`/<repository>` for project sites, empty for `<user>.github.io` repositories and custom domains) to Vite as `VITE_BASE_PATH`.

### Routing on static hosting

Each interface is a real HTML file (`index.html`, `gallery/index.html`, `editor/index.html`, `privacy/index.html`, `terms/index.html`, plus `404.html`), and all state is in the query string. Direct links such as `https://user.github.io/photos/gallery/?folder=…` therefore work on GitHub Pages without hash routing or 404 redirects, including under repository sub-paths.

### Custom domain (optional)

1. Add a `CNAME` DNS record pointing `photos.example.com` to `<user>.github.io` (or `A`/`AAAA` records for an apex domain, as described in GitHub's docs).
2. *Settings → Pages → Custom domain*: enter the domain and enable *Enforce HTTPS*.
3. Re-run the workflow (the base path becomes `/` automatically), add the domain to the API key's referrer restrictions and, for private galleries, add `https://photos.example.com` to the OAuth client's *Authorized JavaScript origins*.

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

### Private galleries

- **Thumbnails first, once.** Each private photo first tries its documented `thumbnailLink`. Google serves these for private files only to a browser that is signed in to Google with an account that can see the file (the OAuth token cannot be attached to an `<img>`, and is never put into a URL). The first thumbnail that loads or fails decides for the whole gallery session; no undocumented endpoints are used.
- **Otherwise, authenticated originals.** If thumbnails do not work, photos are downloaded through the API (`files.get?alt=media`) with the visitor's token, turned into a `blob:` URL and shown in the same image component. Only photos near the screen are downloaded, **at most 4 at a time**, each at most once per page (the fullscreen viewer and the download button reuse it), and they are kept **in memory only** in a bounded cache (about 60 photos / 400 MB) that is released when you leave the page, switch accounts or disconnect.
- **Bandwidth:** originals are typically 5–25 MB each, so a private gallery without working thumbnails is much heavier than a public one: scrolling through 100 photos can mean 1 GB of downloads. Resizing in the browser does not reduce that. If this matters, consider exporting smaller JPEGs into the folder. When the owner disabled downloading for viewers, those photos show only if thumbnails work, otherwise as placeholders, and the download button is hidden: the site does not try to bypass that restriction.
- Private `config.json` is cached **in memory only**, per signed-in session, never in `localStorage`; folder listings are never cached.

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

- **Public galleries: anyone with the link can see the photos.** A Drive folder shared as *Anyone with the link* is readable by anyone who has (or guesses) its URL, and the gallery link contains the folder ID.
- **Private galleries are protected by Google Drive**, not by this site: the folder stays *Restricted*, each request carries the visitor's own token, and Drive answers only for accounts the folder is shared with. The URL's `access=private` is not a permission check, and a failed private request never falls back to the public API key. Access you remove in Drive applies from the next load; photos a visitor already downloaded cannot be taken back.
- **Sign-in tokens** are read-only (`drive.readonly`), kept in memory only, sent only to `https://www.googleapis.com/drive/v3/…` (never to URLs from a config file), and never shown in error messages. *Disconnect and revoke access* revokes the site's access in the visitor's Google account.
- **There is no password protection**, deliberately: a JavaScript-only password would be theatre.
- **Hiding download buttons does not prevent downloading.** It only removes the button; viewers can always save what their browser displays.
- **The API key is public** (it ships in the JavaScript). Restrict it to your site's referrers and to the Drive API only, as described above. It is never written into configuration files, drafts or exports, and the config validator drops unknown fields such as `apiKey` or `token`.
- **Configuration values are rendered safely**: React escapes all text, colours must be hex values, links must be `http(s)` (no `javascript:`/`data:` URLs), font names are restricted to letters, digits, spaces and hyphens, and prototype-pollution keys are ignored.
- **No tracking.** No analytics, cookies, telemetry or service worker. Fonts are self-hosted. The only third-party script is Google's sign-in library (`accounts.google.com/gsi/client`), loaded only when a private gallery or private editor preview opens. Production pages ship a Content-Security-Policy that allows scripts from the site itself and that library, and network requests only to `www.googleapis.com` and Google sign-in.
- What visitors' browsers *do* contact: Google (API requests and images, which Google may log as for any Drive usage), and — only in demo galleries — Lorem Picsum. A photographer logo URL in a config is loaded from wherever it points (with `no-referrer`).
- The editor never writes to Google Drive; publishing is a manual upload by the folder owner. It stores drafts (design settings only) in the local browser. It is public, but can only read folders its user could already open.

---

## Architecture and trade-offs

```
src/
├── config/        schema types, defaults, validation + migrations, import/export
├── auth/          Google sign-in (Identity Services token model), in-memory token + session state
├── drive/         Drive URL parsing, API client with public (API key) / private (OAuth) strategies, errors
├── images/        private image loader: authenticated downloads → bounded blob-URL cache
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
- **One Drive client, two sign-in strategies.** `createDriveClient({ auth })` takes either `publicAuth(apiKey)` (adds `?key=`) or `privateAuth(session)` (adds `Authorization: Bearer`, never the key). Gallery components never see the difference; credentials are only added to `https://www.googleapis.com/drive/v3/` URLs. A private 401 invalidates the token and shows *Reconnect*; 403 and 404 both mean “no access”, because Drive answers 404 for files an account cannot see. Each sign-in session has an id and an `AbortController`: switching account aborts everything and the session id is part of every cache key, so nothing from a previous account can be shown.
- **No Drive writes.** Publishing stays “export and upload”, and sign-in is read-only.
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

Tests (Vitest) cover Drive URL parsing (including access modes), the public and private Drive strategies (headers, trusted URLs, 401/403/404 handling, session cancellation), the Google sign-in state machine with a fake Identity Services library (scope denied, popup blocked/closed, expiry, switch/disconnect), the private image loader (concurrency, de-duplication, bounded cache, cancellation, release), private gallery loading, configuration validation, default merging and migrations, import/export round-trips, cover positioning/zoom math (including CSS-vs-math equivalence), responsive framing, layout planners, photo sorting, draft persistence and Drive API error handling (pagination, retries, rate limits, network errors, de-duplication).

To add a layout: create a component in `src/gallery/layouts/`, add its name to `LAYOUTS` in `src/config/types.ts`, and register it in `src/gallery/layouts/index.tsx`. To change the schema: bump `CONFIG_VERSION`, add a migration in `src/config/validate.ts` and a test.

---

## Credits and license

- Demo photographs are from [Unsplash](https://unsplash.com) under the [Unsplash License](https://unsplash.com/license), served by [Lorem Picsum](https://picsum.photos). Each photographer is credited in the demo galleries' footers and in `src/demo/data.ts`. Demo images are not bundled in the repository.
- Built with React, TypeScript, Vite, Tailwind CSS, React Photo Album, PhotoSwipe, Lucide and Fontsource.
- Released under the [MIT License](LICENSE).
