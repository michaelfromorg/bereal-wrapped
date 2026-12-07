import { decodeSong, fitAudio } from "./audio";
import { drawCard, drawMemory, type Memory } from "./compose";
import type { EncodeJob, Frame } from "./job";
import { detectTempo } from "./tempo";
import { type Mode, photoDurations } from "./timeline";

export type { Memory, PhotoSource } from "./compose";
export type { Mode } from "./timeline";

export type RenderStage = "analyzing" | "rendering";

const INTRO_SECONDS = 1.5;
const OUTRO_SECONDS = 2.5;

export interface RenderInput {
  /** The year the memories are from, for the intro card. */
  year: number;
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
  const count = memories.length;
  const frames: Frame[] = [
    {
      duration: INTRO_SECONDS,
      draw: async (context) => drawCard(context, String(input.year), "Wrapped"),
    },
    ...memories.map((memory, i) => ({
      duration: durations[i],
      draw: (context: OffscreenCanvasRenderingContext2D) =>
        drawMemory(context, memory, { showDate: showDates }),
    })),
    {
      duration: OUTRO_SECONDS,
      draw: async (context) =>
        drawCard(
          context,
          String(count),
          `${count === 1 ? "memory" : "memories"} and counting...`,
        ),
    },
  ];
  const totalSeconds = frames.reduce((sum, frame) => sum + frame.duration, 0);

  const job: EncodeJob = {
    frames,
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
