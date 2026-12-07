import { describe, expect, it } from "vitest";
import { fitChannels } from "./audio";

describe("fitChannels", () => {
  it("loops a short channel to fill the length", () => {
    const [fitted] = fitChannels([new Float32Array([1, 2, 3])], 7);

    expect(Array.from(fitted)).toEqual([1, 2, 3, 1, 2, 3, 1]);
  });

  it("cuts a long channel to the length", () => {
    const [fitted] = fitChannels([new Float32Array([1, 2, 3, 4, 5])], 2);

    expect(Array.from(fitted)).toEqual([1, 2]);
  });

  it("fits every channel of a stereo song", () => {
    const fitted = fitChannels(
      [new Float32Array([1, 2]), new Float32Array([3, 4])],
      3,
    );

    expect(fitted.map((channel) => Array.from(channel))).toEqual([
      [1, 2, 1],
      [3, 4, 3],
    ]);
  });

  it("returns silence for an empty channel", () => {
    const [fitted] = fitChannels([new Float32Array([])], 3);

    expect(Array.from(fitted)).toEqual([0, 0, 0]);
  });
});
