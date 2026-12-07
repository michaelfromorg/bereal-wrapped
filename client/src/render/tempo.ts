const MIN_BPM = 70;
const MAX_BPM = 180;
const HOP_SIZE = 512;
const DOUBLE_TEMPO_THRESHOLD = 0.7;

/**
 * Estimate a song's tempo in beats per minute from mono PCM samples.
 *
 * Builds an onset envelope (positive changes in short-window energy) and picks
 * the lag with the strongest autocorrelation within MIN_BPM..MAX_BPM. Returns
 * null when the audio has no clear pulse (e.g. silence), so callers fall back
 * to a fixed pace.
 */
export function detectTempo(
  samples: Float32Array,
  sampleRate: number,
): number | null {
  const envelope = onsetEnvelope(samples);
  const framesPerSecond = sampleRate / HOP_SIZE;

  const minLag = Math.floor((60 / MAX_BPM) * framesPerSecond);
  const maxLag = Math.ceil((60 / MIN_BPM) * framesPerSecond);
  if (envelope.length <= maxLag * 2) return null;

  const score = (lag: number) => {
    let sum = 0;
    for (let i = lag; i < envelope.length; i++) {
      sum += envelope[i] * envelope[i - lag];
    }
    return sum / (envelope.length - lag);
  };

  let bestLag = 0;
  let bestScore = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const lagScore = score(lag);
    if (lagScore > bestScore) {
      bestScore = lagScore;
      bestLag = lag;
    }
  }

  if (bestLag === 0) return null;

  // A pulse also correlates with itself two beats later, and integer lags can
  // make that "half tempo" lag win. Prefer the double tempo if it's close.
  const halfLag = Math.round(bestLag / 2);
  if (halfLag - 1 >= minLag) {
    const candidates = [halfLag - 1, halfLag, halfLag + 1];
    const doubleTempoLag = candidates.reduce((a, b) =>
      score(b) > score(a) ? b : a,
    );
    if (score(doubleTempoLag) >= bestScore * DOUBLE_TEMPO_THRESHOLD) {
      bestLag = doubleTempoLag;
    }
  }

  // Refine the integer lag with a parabola through its neighbours; the hop
  // size is coarse enough that an integer lag can be off by a couple of BPM.
  const [left, mid, right] = [
    score(bestLag - 1),
    score(bestLag),
    score(bestLag + 1),
  ];
  const denominator = left - 2 * mid + right;
  const offset = denominator === 0 ? 0 : (0.5 * (left - right)) / denominator;

  return (60 * framesPerSecond) / (bestLag + offset);
}

function onsetEnvelope(samples: Float32Array): Float32Array {
  const frameCount = Math.floor(samples.length / HOP_SIZE);
  const envelope = new Float32Array(frameCount);

  let previousEnergy = 0;
  for (let frame = 0; frame < frameCount; frame++) {
    let energy = 0;
    const start = frame * HOP_SIZE;
    for (let i = start; i < start + HOP_SIZE; i++) {
      energy += samples[i] * samples[i];
    }
    envelope[frame] = Math.max(0, energy - previousEnergy);
    previousEnergy = energy;
  }

  return smooth(envelope);
}

/**
 * Onsets are one-frame spikes; spreading them over neighbouring frames lets a
 * beat period that isn't a whole number of frames still line up with itself.
 */
function smooth(envelope: Float32Array): Float32Array {
  const kernel = [0.25, 0.5, 1, 0.5, 0.25];
  const half = Math.floor(kernel.length / 2);
  const smoothed = new Float32Array(envelope.length);
  for (let i = 0; i < envelope.length; i++) {
    for (let k = 0; k < kernel.length; k++) {
      const j = i + k - half;
      if (j >= 0 && j < envelope.length) smoothed[i] += envelope[j] * kernel[k];
    }
  }
  return smoothed;
}
