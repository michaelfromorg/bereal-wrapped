import type { Memory } from "./compose";

export interface Song {
  file: File;
  /** Decoded, and already looped or trimmed to the video's length. */
  audio: AudioBuffer;
}

/** Everything an encoder needs to turn memories into an mp4. */
export interface EncodeJob {
  /** Oldest first. */
  memories: Memory[];
  /** Seconds each memory is on screen, matching `memories`. */
  durations: number[];
  song: Song | null;
  onProgress: (fraction: number) => void;
}
