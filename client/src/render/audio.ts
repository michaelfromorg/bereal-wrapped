/**
 * Loop or cut each channel to exactly `length` samples, so the soundtrack
 * ends with the last photo however long the song is.
 */
export function fitChannels(
  channels: Float32Array[],
  length: number,
): Float32Array<ArrayBuffer>[] {
  return channels.map((channel) => {
    const fitted = new Float32Array(length);
    if (channel.length === 0) return fitted;
    for (let offset = 0; offset < length; offset += channel.length) {
      fitted.set(
        channel.subarray(0, Math.min(channel.length, length - offset)),
        offset,
      );
    }
    return fitted;
  });
}

export async function decodeSong(file: File): Promise<AudioBuffer> {
  // 48 kHz is what audio encoders expect; decodeAudioData resamples to it.
  const context = new OfflineAudioContext(1, 1, 48000);
  try {
    return await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("Couldn't read that song. Try an mp3, m4a or wav file.");
  }
}

export function fitAudio(audio: AudioBuffer, seconds: number): AudioBuffer {
  const length = Math.round(seconds * audio.sampleRate);
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) =>
    audio.getChannelData(i),
  );
  const fitted = new AudioBuffer({
    length,
    numberOfChannels: audio.numberOfChannels,
    sampleRate: audio.sampleRate,
  });
  fitChannels(channels, length).forEach((channel, i) => {
    fitted.copyToChannel(channel, i);
  });
  return fitted;
}
