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
 * headers). Only Google's Drive endpoints and HTTPS images are allowed, which
 * also guarantees that no analytics or third-party scripts can run.
 */
function contentSecurityPolicy(): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://www.googleapis.com",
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

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));
  // The editor is a local tool by default: `npm run dev` always serves it,
  // production builds only include it with VITE_PUBLIC_EDITOR=true.
  const includeEditor = command === "serve" || env.VITE_PUBLIC_EDITOR === "true";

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
          ...(includeEditor ? { editor: page("./editor/index.html") } : {}),
          notFound: page("./404.html"),
        },
      },
    },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts"],
    },
  };
});
