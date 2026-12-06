import { parseConfig, type ParseResult } from "./validate";
import type { GalleryConfig } from "./types";

/** Configuration import/export helpers (pure; browser helpers live in the editor). */

export const CONFIG_FILENAME = "config.json";

export class ConfigImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigImportError";
  }
}

/** Stable, pretty-printed JSON with keys in schema order and a trailing newline. */
export function serializeConfig(config: GalleryConfig): string {
  return `${JSON.stringify(config, null, 2)}\n`;
}

/** Parses the text of a config file. Throws `ConfigImportError` when it is not JSON at all. */
export function parseConfigText(text: string): ParseResult {
  const trimmed = text.replace(/^﻿/, "").trim();
  if (trimmed === "") throw new ConfigImportError("The file is empty.");
  if (trimmed.length > 1_000_000) throw new ConfigImportError("The file is too large to be a gallery configuration.");
  let raw: unknown;
  try {
    raw = JSON.parse(trimmed);
  } catch (error) {
    throw new ConfigImportError(`The file is not valid JSON (${(error as Error).message}).`);
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new ConfigImportError("The file must contain a JSON object.");
  }
  return parseConfig(raw);
}

/** True when two configurations produce identical files. */
export function configsEqual(a: GalleryConfig | null | undefined, b: GalleryConfig | null | undefined): boolean {
  if (!a || !b) return a === b;
  return serializeConfig(a) === serializeConfig(b);
}
