import { describe, expect, it } from "vitest";
import { planCinematic, planEditorial } from "./plan";

const L = 1.5;
const P = 0.667;

describe("planEditorial", () => {
  it("uses every photo exactly once, in order", () => {
    const ratios = [L, P, P, L, L, P, L, P, L, L, P, P, L];
    for (const device of ["desktop", "tablet", "mobile"] as const) {
      const items = planEditorial(ratios, device).flatMap((b) => b.items);
      expect(items).toEqual(ratios.map((_, i) => i));
    }
  });

  it("follows a varied rhythm on large screens", () => {
    const blocks = planEditorial([L, L, L, L, L, L, L, L, L, L], "desktop");
    expect(blocks.map((b) => (b.kind === "row" ? `row${b.items.length}` : b.kind))).toEqual(["full", "row2", "offset", "row3", "offset", "row2"]);
  });

  it("pairs consecutive portraits instead of showing a huge single portrait", () => {
    expect(planEditorial([P, P], "desktop")[0]).toEqual({ kind: "row", items: [0, 1] });
  });

  it("avoids trios and mixed pairs on phones", () => {
    const blocks = planEditorial([L, L, L, L, L, L], "mobile");
    expect(blocks.every((b) => b.items.length === 1)).toBe(true);
  });

  it("handles empty and single-photo galleries", () => {
    expect(planEditorial([], "desktop")).toEqual([]);
    expect(planEditorial([P], "desktop")).toEqual([{ kind: "full", items: [0] }]);
  });
});

describe("planCinematic", () => {
  it("keeps landscapes alone and groups portraits", () => {
    expect(planCinematic([L, P, P, P, P, L, P], "desktop")).toEqual([[0], [1, 2, 3], [4], [5], [6]]);
    expect(planCinematic([P, P, P], "mobile")).toEqual([[0, 1], [2]]);
  });
});
