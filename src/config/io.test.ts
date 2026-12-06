import { describe, expect, it } from "vitest";
import { createDefaultConfig } from "./defaults";
import { ConfigImportError, configsEqual, parseConfigText, serializeConfig } from "./io";

describe("config import/export", () => {
  it("round-trips through serialize → parse", () => {
    const config = createDefaultConfig({ title: "Round trip", coverFileId: "file123" });
    config.cover.framing.mobile = { x: 0.8, y: 0.1, zoom: 2.5, height: 90 };
    config.gallery.layout = "editorial";
    const text = serializeConfig(config);
    expect(text.endsWith("\n")).toBe(true);
    const { config: parsed, warnings } = parseConfigText(text);
    expect(warnings).toEqual([]);
    expect(parsed).toEqual(config);
    expect(configsEqual(parsed, config)).toBe(true);
  });

  it("handles a UTF-8 BOM and surrounding whitespace", () => {
    const text = `﻿  ${serializeConfig(createDefaultConfig())}  `;
    expect(parseConfigText(text).config).toEqual(createDefaultConfig());
  });

  it("throws readable errors for unusable files", () => {
    expect(() => parseConfigText("")).toThrow(ConfigImportError);
    expect(() => parseConfigText("{ nope")).toThrow(/not valid JSON/);
    expect(() => parseConfigText("[1,2,3]")).toThrow(/JSON object/);
    expect(() => parseConfigText('"text"')).toThrow(/JSON object/);
  });

  it("detects differences", () => {
    const a = createDefaultConfig();
    const b = createDefaultConfig();
    b.title = "Changed";
    expect(configsEqual(a, b)).toBe(false);
    expect(configsEqual(null, null)).toBe(true);
    expect(configsEqual(a, null)).toBe(false);
  });
});
