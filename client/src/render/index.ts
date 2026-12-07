import { composeFrame, type Memory } from "./compose";
import { encodeVideo } from "./encode";
import { detectTempo } from "./tempo";
import { type Mode, photoDurations } from "./timeline";

export type { Memory, PhotoSource } from "./compose";
export type { Mode } from "./timeline";

export type RenderStage = "analyzing" | "composing" | "encoding";

export interface RenderInput {
  memories: Memory[];
  song: File | null;
  mode: Mode;
  onProgress: (stage: RenderStage, fraction: number) => void;
}

/** Turn memories (and an optional song) into a recap mp4, entirely in the browser. */
export async function renderRecap(input: RenderInput): Promise<Blob> {
  const { song, mode, onProgress } = input;
  const memories = [...input.memories].sort(
    (a, b) => a.takenAt.getTime() - b.takenAt.getTime(),
  );
  if (memories.length === 0) {
    throw new Error("There are no BeReals to put in the video");
  }

  onProgress("analyzing", 0);
  const bpm = song ? await songTempo(song) : null;
  const durations = photoDurations(memories.length, mode, bpm);

  const frames: Blob[] = [];
  for (const memory of memories) {
    frames.push(await composeFrame(memory));
    onProgress("composing", frames.length / memories.length);
  }

  return encodeVideo({
    frames,
    durations,
    song,
    onProgress: (fraction) => onProgress("encoding", fraction),
  });
}

async function songTempo(song: File): Promise<number | null> {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await song.arrayBuffer());
    return detectTempo(audio.getChannelData(0), audio.sampleRate);
  } finally {
    await context.close();
  }
}
