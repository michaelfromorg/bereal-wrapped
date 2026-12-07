export type Mode = "classic" | "full";

export const CLASSIC_LENGTH_SECONDS = 30;
export const FALLBACK_SECONDS_PER_PHOTO = 0.5;
export const FPS = 30;

const MIN_SECONDS_PER_PHOTO = 1 / FPS;

/**
 * How long each photo stays on screen, in seconds.
 *
 * "full" shows one photo per beat (or FALLBACK_SECONDS_PER_PHOTO without a
 * tempo). "classic" squeezes the whole year into CLASSIC_LENGTH_SECONDS.
 * Every photo gets at least one frame, so a big year in classic mode runs a
 * bit long rather than dropping photos.
 */
export function photoDurations(
  photoCount: number,
  mode: Mode,
  bpm: number | null,
): number[] {
  if (photoCount === 0) return [];

  const perPhoto =
    mode === "classic"
      ? CLASSIC_LENGTH_SECONDS / photoCount
      : bpm
        ? 60 / bpm
        : FALLBACK_SECONDS_PER_PHOTO;

  return Array<number>(photoCount).fill(
    Math.max(perPhoto, MIN_SECONDS_PER_PHOTO),
  );
}
