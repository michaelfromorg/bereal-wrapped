import wasmURL from "@ffmpeg/core/wasm?url";
import coreURL from "@ffmpeg/core?url";
import { FFmpeg } from "@ffmpeg/ffmpeg";

import { createFrameCanvas } from "./compose";
import type { EncodeJob } from "./job";
import { FPS } from "./timeline";

/**
 * An ffconcat script that shows each file for its duration.
 *
 * The concat demuxer ignores the duration of the final entry, so the last
 * file is listed a second time to make its hold actually appear.
 */
export function concatScript(fileNames: string[], durations: number[]): string {
  if (fileNames.length !== durations.length) {
    throw new Error("Each frame needs exactly one duration");
  }
  if (fileNames.length === 0) {
    throw new Error("Can't make a video without frames");
  }

  const lines = ["ffconcat version 1.0"];
  fileNames.forEach((name, i) => {
    lines.push(`file '${name}'`, `duration ${durations[i].toFixed(4)}`);
  });
  lines.push(`file '${fileNames[fileNames.length - 1]}'`);
  return `${lines.join("\n")}\n`;
}

let ffmpegPromise: Promise<FFmpeg> | null = null;

function loadFFmpeg(): Promise<FFmpeg> {
  ffmpegPromise ??= (async () => {
    const ffmpeg = new FFmpeg();
    await ffmpeg.load({ coreURL, wasmURL });
    return ffmpeg;
  })();
  return ffmpegPromise;
}

/**
 * The fallback encoder, for browsers without WebCodecs H.264 encoding. It's
 * much slower (software x264 in wasm) and downloads a 32 MB core, so it's only
 * imported when needed. Frames are drawn as JPEGs, then ffmpeg encodes them
 * with the song (looped or cut to fit) into an H.264/AAC mp4.
 */
export async function encodeWithFFmpeg(job: EncodeJob): Promise<Blob> {
  const { frames, song, onProgress } = job;
  const durations = frames.map((frame) => frame.duration);
  const ffmpeg = await loadFFmpeg();
  const totalSeconds = durations.reduce((sum, d) => sum + d, 0);

  // Drawing is the first half of the progress bar, encoding the second.
  const { canvas, context } = createFrameCanvas();
  const frameNames = frames.map(
    (_, i) => `frame-${String(i).padStart(5, "0")}.jpg`,
  );
  for (let i = 0; i < frames.length; i++) {
    await frames[i].draw(context);
    const jpeg = await canvas.convertToBlob({
      type: "image/jpeg",
      quality: 0.9,
    });
    await ffmpeg.writeFile(
      frameNames[i],
      new Uint8Array(await jpeg.arrayBuffer()),
    );
    onProgress((0.5 * (i + 1)) / frames.length);
  }
  await ffmpeg.writeFile("frames.txt", concatScript(frameNames, durations));

  const songName = song ? `song${extension(song.file.name)}` : null;
  if (song && songName) {
    await ffmpeg.writeFile(
      songName,
      new Uint8Array(await song.file.arrayBuffer()),
    );
  }

  const reportProgress = ({ time }: { time: number }) => {
    // `time` is the output timestamp in microseconds.
    onProgress(0.5 + 0.5 * Math.min(1, time / 1_000_000 / totalSeconds));
  };
  ffmpeg.on("progress", reportProgress);

  const args = ["-f", "concat", "-safe", "0", "-i", "frames.txt"];
  if (songName) {
    args.push(
      "-stream_loop",
      "-1",
      "-i",
      songName,
      "-map",
      "0:v",
      "-map",
      "1:a",
    );
    args.push("-c:a", "aac", "-b:a", "192k");
  }
  // Constant frame rate: each photo is held for a whole number of frames, so
  // timing is exact and the final hold survives in every player. (Variable
  // frame rate from the concat demuxer dropped or shortened the last frame.)
  args.push(
    "-vf",
    `fps=${FPS}`,
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-tune",
    "stillimage",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-t",
    totalSeconds.toFixed(3),
    "out.mp4",
  );

  try {
    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(`ffmpeg exited with code ${exitCode}`);
    }
    const output = await ffmpeg.readFile("out.mp4");
    if (typeof output === "string") {
      throw new Error("ffmpeg returned text instead of a video");
    }
    // Copy out of ffmpeg's memory, which may be a SharedArrayBuffer.
    return new Blob([new Uint8Array(output)], { type: "video/mp4" });
  } finally {
    ffmpeg.off("progress", reportProgress);
    for (const name of [...frameNames, "frames.txt", "out.mp4", songName]) {
      if (name) await ffmpeg.deleteFile(name).catch(() => {});
    }
  }
}

function extension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot).toLowerCase();
}
