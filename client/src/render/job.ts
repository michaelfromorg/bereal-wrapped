export interface Song {
  file: File;
  /** Decoded, and already looped or trimmed to the video's length. */
  audio: AudioBuffer;
}

/** One still image in the video, shown for `duration` seconds. */
export interface Frame {
  duration: number;
  draw: (context: OffscreenCanvasRenderingContext2D) => Promise<void>;
}

/** Everything an encoder needs to make an mp4. */
export interface EncodeJob {
  frames: Frame[];
  song: Song | null;
  onProgress: (fraction: number) => void;
}
