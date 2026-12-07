import { describe, expect, it } from "vitest";
import { concatScript } from "./encode";

describe("concatScript", () => {
  it("lists each frame with its duration and repeats the last frame so its duration is honoured", () => {
    expect(concatScript(["a.jpg", "b.jpg"], [0.5, 2.5])).toBe(
      [
        "ffconcat version 1.0",
        "file 'a.jpg'",
        "duration 0.5000",
        "file 'b.jpg'",
        "duration 2.5000",
        "file 'b.jpg'",
        "",
      ].join("\n"),
    );
  });

  it("rejects mismatched frames and durations", () => {
    expect(() => concatScript(["a.jpg"], [0.5, 1])).toThrow(
      "Each frame needs exactly one duration",
    );
  });

  it("rejects an empty frame list", () => {
    expect(() => concatScript([], [])).toThrow(
      "Can't make a video without frames",
    );
  });
});
