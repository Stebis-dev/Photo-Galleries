import { CONFIG_FILENAME, serializeConfig } from "../config/io";
import type { GalleryConfig } from "../config/types";

/** Browser-only helpers for the editor (file download, clipboard, file reading). */

export function downloadConfigFile(config: GalleryConfig) {
  const blob = new Blob([serializeConfig(config)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = CONFIG_FILENAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for insecure contexts / older browsers.
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

export function readFileAsText(file: File): Promise<string> {
  if (file.size > 1_000_000) return Promise.reject(new Error("The file is too large to be a gallery configuration."));
  return file.text();
}
