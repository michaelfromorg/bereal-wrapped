import {
  BlobReader,
  BlobWriter,
  type Entry,
  type FileEntry,
  ZipReader,
} from "@zip.js/zip.js";

import type { Memory } from "../render";

/**
 * The parts of a memories.json entry we use. Older exports omit mediaType;
 * every field is checked before use because the format isn't documented.
 */
interface RawMedia {
  path?: unknown;
  mediaType?: unknown;
}

interface RawMemory {
  frontImage?: RawMedia;
  backImage?: RawMedia;
  takenTime?: unknown;
}

export interface BeRealExport {
  /** Sorted oldest first. */
  memories: Memory[];
  /** Entries in memories.json that couldn't be used, e.g. a missing photo. */
  skippedCount: number;
}

export class ExportError extends Error {}

const MIME_TYPES: Record<string, string> = {
  webp: "image/webp",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
};

/**
 * Read the memories out of a BeReal data export ZIP.
 *
 * The export holds memories.json (one entry per day: back camera photo,
 * front camera selfie, timestamps) next to a Photos/ folder, either at the
 * ZIP's root or inside a single top-level folder. Photo paths in the JSON
 * look like "/Photos/<user id>/bereal/<name>.webp" while the file in the
 * ZIP is usually "Photos/bereal/<name>.webp", so both forms are tried.
 */
export async function readExport(zip: Blob): Promise<BeRealExport> {
  let entries: Entry[];
  try {
    entries = await new ZipReader(new BlobReader(zip)).getEntries();
  } catch {
    throw new ExportError(
      "That file isn't a ZIP. Pick the export ZIP BeReal sent you.",
    );
  }

  const files = new Map<string, FileEntry>();
  for (const entry of entries) {
    if (!entry.directory) files.set(entry.filename, entry);
  }

  const memoriesFile = [...files.values()]
    .filter((entry) => /^([^/]+\/)?memories\.json$/.test(entry.filename))
    .sort((a, b) => a.filename.length - b.filename.length)[0];
  if (!memoriesFile) {
    throw new ExportError(
      "Couldn't find memories.json in that ZIP. Is it a BeReal data export?",
    );
  }
  const root = memoriesFile.filename.slice(0, -"memories.json".length);
  const timeZone = await readTimeZone(files.get(`${root}user.json`));

  const rawMemories: unknown = JSON.parse(
    await (await memoriesFile.getData(new BlobWriter())).text(),
  );
  if (!Array.isArray(rawMemories)) {
    throw new ExportError(
      "memories.json isn't in the format this app expects.",
    );
  }

  const findPhoto = (media: RawMedia | undefined): FileEntry | null => {
    if (!media || typeof media.path !== "string") return null;
    if (media.mediaType !== undefined && media.mediaType !== "image")
      return null;
    for (const candidate of candidatePaths(media.path)) {
      const entry = files.get(root + candidate);
      if (entry) return entry;
    }
    return null;
  };

  const memories: Memory[] = [];
  const seenPhotos = new Set<string>();
  let skippedCount = 0;

  for (const raw of rawMemories as RawMemory[]) {
    const back = findPhoto(raw?.backImage);
    const takenAt = new Date(
      typeof raw?.takenTime === "string" ? raw.takenTime : NaN,
    );
    if (
      !back ||
      Number.isNaN(takenAt.getTime()) ||
      seenPhotos.has(back.filename)
    ) {
      skippedCount++;
      continue;
    }
    seenPhotos.add(back.filename);

    const front = findPhoto(raw.frontImage);
    memories.push({
      takenAt,
      primary: () => extract(back),
      secondary: front ? () => extract(front) : null,
      timeZone,
    });
  }

  memories.sort((a, b) => a.takenAt.getTime() - b.takenAt.getTime());
  return { memories, skippedCount };
}

/** The ZIP paths a JSON photo path might refer to, most likely first. */
export function candidatePaths(jsonPath: string): string[] {
  const path = jsonPath.replace(/^\/+/, "");
  const segments = path.split("/");
  const withoutUserId =
    segments.length > 2 ? [segments[0], ...segments.slice(2)].join("/") : null;
  return withoutUserId ? [withoutUserId, path] : [path];
}

/**
 * The user's time zone from user.json, so dates match what BeReal showed
 * them rather than wherever the browser is. Undefined if missing or invalid.
 */
async function readTimeZone(
  userFile: FileEntry | undefined,
): Promise<string | undefined> {
  if (!userFile) return undefined;
  try {
    const user = JSON.parse(
      await (await userFile.getData(new BlobWriter())).text(),
    );
    const timeZone: unknown = user?.timezone;
    if (typeof timeZone !== "string") return undefined;
    new Intl.DateTimeFormat(undefined, { timeZone });
    return timeZone;
  } catch {
    return undefined;
  }
}

/** The calendar year a memory belongs to, in its time zone. */
export function yearOf(memory: Memory): number {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      timeZone: memory.timeZone,
    }).format(memory.takenAt),
  );
}

/** Years that have memories, newest first. */
export function yearsWithMemories(memories: Memory[]): number[] {
  const years = new Set(memories.map(yearOf));
  return [...years].sort((a, b) => b - a);
}

function extract(entry: FileEntry): Promise<Blob> {
  const extension = entry.filename.split(".").pop()?.toLowerCase() ?? "";
  return entry.getData(new BlobWriter(MIME_TYPES[extension] ?? ""));
}
