import { describe, expect, it } from "vitest";
import { detectTempo } from "./tempo";

const SAMPLE_RATE = 44100;

/** A click track: short decaying noise bursts on every beat. */
function clickTrack(bpm: number, seconds: number): Float32Array {
  const samples = new Float32Array(SAMPLE_RATE * seconds);
  const samplesPerBeat = (60 / bpm) * SAMPLE_RATE;
  const clickLength = Math.floor(SAMPLE_RATE * 0.03);
  let seed = 1;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  };
  for (let beat = 0; beat * samplesPerBeat < samples.length; beat++) {
    const start = Math.round(beat * samplesPerBeat);
    for (let i = 0; i < clickLength && start + i < samples.length; i++) {
      samples[start + i] = noise() * (1 - i / clickLength);
    }
  }
  return samples;
}

describe("detectTempo", () => {
  it("finds 120 BPM in a 120 BPM click track", () => {
    expect(detectTempo(clickTrack(120, 20), SAMPLE_RATE)).toBeCloseTo(120, 0);
  });

  it("finds 95 BPM in a 95 BPM click track", () => {
    expect(detectTempo(clickTrack(95, 20), SAMPLE_RATE)).toBeCloseTo(95, 0);
  });

  it("finds 150 BPM in a 150 BPM click track", () => {
    expect(detectTempo(clickTrack(150, 20), SAMPLE_RATE)).toBeCloseTo(150, 0);
  });

  it("returns null for silence", () => {
    expect(
      detectTempo(new Float32Array(SAMPLE_RATE * 10), SAMPLE_RATE),
    ).toBeNull();
  });

  it("returns null for audio too short to hold two slow beats", () => {
    expect(detectTempo(clickTrack(120, 1), SAMPLE_RATE)).toBeNull();
  });
});
