import { decodeSong, fitAudio } from "./audio";
import { drawMemory, type Memory } from "./compose";
import type { EncodeJob } from "./job";
import { detectTempo } from "./tempo";
import { type Mode, photoDurations } from "./timeline";

export type { Memory, PhotoSource } from "./compose";
export type { Mode } from "./timeline";

export type RenderStage = "analyzing" | "rendering";

export interface RenderInput {
  memories: Memory[];
  song: File | null;
  mode: Mode;
  showDates: boolean;
  onProgress: (stage: RenderStage, fraction: number) => void;
}

/** Turn memories (and an optional song) into a recap mp4, entirely in the browser. */
export async function renderRecap(input: RenderInput): Promise<Blob> {
  const { mode, showDates, onProgress } = input;
  const memories = [...input.memories].sort(
    (a, b) => a.takenAt.getTime() - b.takenAt.getTime(),
  );
  if (memories.length === 0) {
    throw new Error("There are no BeReals to put in the video");
  }

  onProgress("analyzing", 0);
  const decoded = input.song ? await decodeSong(input.song) : null;
  const bpm = decoded
    ? detectTempo(decoded.getChannelData(0), decoded.sampleRate)
    : null;
  const durations = photoDurations(memories.length, mode, bpm);
  const totalSeconds = durations.reduce((sum, d) => sum + d, 0);

  const job: EncodeJob = {
    frames: memories.map((memory, i) => ({
      duration: durations[i],
      draw: (context) => drawMemory(context, memory, { showDate: showDates }),
    })),
    song:
      input.song && decoded
        ? { file: input.song, audio: fitAudio(decoded, totalSeconds) }
        : null,
    onProgress: (fraction) => onProgress("rendering", fraction),
  };

  // Encoders are loaded on demand to keep the page light. `?ffmpeg` in the
  // URL forces the fallback encoder, for testing it.
  const webCodecs = await import("./webcodecs");
  const plan = new URLSearchParams(location.search).has("ffmpeg")
    ? ({ usable: false, reason: "forced by ?ffmpeg" } as const)
    : await webCodecs.planWebCodecs(job.song);
  if (plan.usable) {
    console.info(
      `Encoding with WebCodecs (H.264, ${plan.audioCodec ?? "no audio"})`,
    );
    return webCodecs.encodeWithWebCodecs(job, plan.audioCodec);
  }

  console.info(`Encoding with ffmpeg.wasm (${plan.reason})`);
  const { encodeWithFFmpeg } = await import("./ffmpeg");
  return encodeWithFFmpeg(job);
}
