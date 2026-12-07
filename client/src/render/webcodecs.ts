import {
  AudioBufferSource,
  type AudioCodec,
  BufferTarget,
  CanvasSource,
  canEncodeAudio,
  canEncodeVideo,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
} from "mediabunny";

import {
  createFrameCanvas,
  drawFrame,
  FRAME_HEIGHT,
  FRAME_WIDTH,
} from "./compose";
import type { EncodeJob } from "./job";

export type WebCodecsPlan =
  | { usable: true; audioCodec: AudioCodec | null }
  | { usable: false; reason: string };

/**
 * Whether this browser can encode the video with WebCodecs. The soundtrack
 * must be AAC: Opus in mp4 failed to play in Chromium on Linux and is often
 * rejected by social apps, which is where these videos end up. Browsers
 * without an AAC encoder (Firefox, Chromium on Linux) use ffmpeg.wasm instead.
 * When WebCodecs can't be used, the reason is for the console.
 */
export async function planWebCodecs(
  song: EncodeJob["song"],
): Promise<WebCodecsPlan> {
  if (typeof VideoEncoder === "undefined") {
    return { usable: false, reason: "no WebCodecs" };
  }
  const canEncodeH264 = await canEncodeVideo("avc", {
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    quality: QUALITY_HIGH,
  });
  if (!canEncodeH264) return { usable: false, reason: "no H.264 encoder" };
  if (!song) return { usable: true, audioCodec: null };

  const canEncodeAac = await canEncodeAudio("aac", {
    numberOfChannels: song.audio.numberOfChannels,
    sampleRate: song.audio.sampleRate,
    quality: QUALITY_HIGH,
  });
  return canEncodeAac
    ? { usable: true, audioCodec: "aac" }
    : { usable: false, reason: "no AAC encoder" };
}

/**
 * Encode with the browser's own (usually hardware) H.264 encoder. Each photo
 * becomes a single frame that lasts its whole duration, so the work scales
 * with the number of photos rather than the video's length.
 */
export async function encodeWithWebCodecs(
  job: EncodeJob,
  audioCodec: AudioCodec | null,
): Promise<Blob> {
  const { memories, durations, song, onProgress } = job;
  const { canvas, context } = createFrameCanvas();

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target: new BufferTarget(),
  });
  const video = new CanvasSource(canvas, {
    codec: "avc",
    quality: QUALITY_HIGH,
  });
  output.addVideoTrack(video);

  const audio =
    song && audioCodec
      ? new AudioBufferSource({ codec: audioCodec, quality: QUALITY_HIGH })
      : null;
  if (audio) output.addAudioTrack(audio);

  await output.start();
  try {
    let timestamp = 0;
    for (let i = 0; i < memories.length; i++) {
      await drawFrame(context, memories[i]);
      await video.add(timestamp, durations[i]);
      timestamp += durations[i];
      onProgress((i + 1) / memories.length);
    }
    video.close();

    if (audio && song) {
      await audio.add(song.audio);
      audio.close();
    }

    await output.finalize();
  } catch (error) {
    await output.cancel();
    throw error;
  }

  const buffer = output.target.buffer;
  if (!buffer) throw new Error("The video encoder produced no output");
  return new Blob([buffer], { type: "video/mp4" });
}
