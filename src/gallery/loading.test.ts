import { describe, expect, it } from "vitest";
import { BATCH_SIZE, nextBatchLimit } from "./loading";

describe("nextBatchLimit", () => {
  it("adds one batch at a time", () => {
    expect(BATCH_SIZE).toBe(20);
    expect(nextBatchLimit(20, 75)).toBe(40);
    expect(nextBatchLimit(40, 75)).toBe(60);
  });

  it("never exceeds the number of photos", () => {
    expect(nextBatchLimit(60, 75)).toBe(75);
    expect(nextBatchLimit(75, 75)).toBe(75);
    expect(nextBatchLimit(0, 7)).toBe(7);
  });

  it("guards against invalid input", () => {
    expect(nextBatchLimit(-5, 30, 0)).toBe(1);
    expect(nextBatchLimit(10, 0)).toBe(0);
  });
});
