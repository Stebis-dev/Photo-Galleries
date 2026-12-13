/// <reference types="vitest/config" />
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * Normalises the public base path. GitHub Pages project sites live under
 * `/<repository>/`, user/organisation sites and custom domains under `/`.
 */
function normaliseBase(value: string | undefined): string {
  if (!value || value === "/") return "/";
  return `/${value.replace(/^\/+|\/+$/g, "")}/`;
}

/**
 * Adds a Content-Security-Policy to production pages (GitHub Pages cannot send
 * headers). Allowed: Google's Drive API, HTTPS/blob images, and the official
 * Google Identity Services sign-in (accounts.google.com/gsi, documented CSP),
 * which is only loaded for private galleries. No analytics or other
 * third-party scripts can run.
 */
function contentSecurityPolicy(): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self' https://accounts.google.com/gsi/client",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "img-src 'self' https: data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://www.googleapis.com https://accounts.google.com/gsi/",
    "frame-src https://accounts.google.com/gsi/",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: (html) =>
      html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

  return {
    base: normaliseBase(env.VITE_BASE_PATH),
    plugins: [react(), tailwindcss(), contentSecurityPolicy()],
    build: {
      target: "es2022",
      sourcemap: false,
      // One real HTML file per interface, so `/gallery/` and `/editor/`
      // resolve on any static host without rewrite rules or 404 hacks.
      rollupOptions: {
        input: {
          home: page("./index.html"),
          gallery: page("./gallery/index.html"),
          editor: page("./editor/index.html"),
          notFound: page("./404.html"),
          privacy: page("./privacy/index.html"),
          terms: page("./terms/index.html"),
        },
      },
    },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts"],
    },
  };
});
