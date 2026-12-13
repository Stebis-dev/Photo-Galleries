import { resolveSiteRoot, type SiteRoot } from "../drive/url";

/** Root used for shareable gallery links (VITE_SITE_URL, else this site). */
export function shareSiteRoot(): SiteRoot {
  return resolveSiteRoot(import.meta.env.VITE_SITE_URL, window.location.origin, import.meta.env.BASE_URL);
}
