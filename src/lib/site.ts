import { resolveSiteRoot, type SiteRoot } from "../drive/url";

/**
 * Whether this build contains the visual editor. The dev server always has
 * it; production builds leave it out unless VITE_PUBLIC_EDITOR=true, so a
 * deployed site only shows galleries. Both values are replaced at build
 * time, which lets the bundler drop editor links entirely.
 */
export const EDITOR_ENABLED: boolean = import.meta.env.DEV || import.meta.env.VITE_PUBLIC_EDITOR === "true";

/** Root used for shareable gallery links (VITE_SITE_URL, else this site). */
export function shareSiteRoot(): SiteRoot {
  return resolveSiteRoot(import.meta.env.VITE_SITE_URL, window.location.origin, import.meta.env.BASE_URL);
}
