import { describe, expect, it } from "vitest";
import { photoDurations } from "./timeline";

describe("photoDurations", () => {
  it("gives full mode one beat per photo, holding the last photo for two extra seconds", () => {
    expect(photoDurations(3, "full", 120)).toEqual([0.5, 0.5, 2.5]);
  });

  it("falls back to half a second per photo in full mode without a tempo", () => {
    expect(photoDurations(2, "full", null)).toEqual([0.5, 2.5]);
  });

  it("spreads photos across 30 seconds in classic mode, ignoring tempo", () => {
    expect(photoDurations(60, "classic", 120).slice(0, 2)).toEqual([0.5, 0.5]);
  });

  it("makes a classic video 32 seconds long including the end hold", () => {
    const total = photoDurations(365, "classic", null).reduce((a, b) => a + b);
    expect(total).toBeCloseTo(32);
  });

  it("keeps every photo on screen for at least one frame when there are too many for 30 seconds", () => {
    expect(photoDurations(2000, "classic", null)[0]).toBeCloseTo(1 / 30);
  });

  it("returns nothing for no photos", () => {
    expect(photoDurations(0, "full", 120)).toEqual([]);
  });
});
