// @vitest-environment node
import { readFile } from "node:fs/promises";
import {
  BlobWriter,
  TextReader,
  Uint8ArrayReader,
  ZipWriter,
} from "@zip.js/zip.js";
import { describe, expect, it } from "vitest";

import {
  candidatePaths,
  ExportError,
  readExport,
  yearOf,
  yearsWithMemories,
} from "./readExport";

async function fixtureExport(): Promise<Blob> {
  const bytes = await readFile(
    new URL("./fixtures/bereal-export.zip", import.meta.url),
  );
  return new Blob([bytes]);
}

/** A ZIP built in memory: file name -> text contents (or bytes for photos). */
async function zipOf(
  files: Record<string, string | Uint8Array>,
): Promise<Blob> {
  const writer = new ZipWriter(new BlobWriter("application/zip"));
  for (const [name, contents] of Object.entries(files)) {
    await writer.add(
      name,
      typeof contents === "string"
        ? new TextReader(contents)
        : new Uint8ArrayReader(contents),
    );
  }
  return writer.close();
}

describe("readExport with the fixture export", () => {
  it("keeps the usable memories, oldest first", async () => {
    const { memories } = await readExport(await fixtureExport());

    expect(memories.map((memory) => memory.takenAt.toISOString())).toEqual([
      "2024-03-10T18:42:11.204Z",
      "2024-11-02T21:05:37.918Z",
      "2025-01-15T12:00:03.000Z",
      "2025-06-01T16:20:45.511Z",
      "2025-08-20T09:31:00.000Z",
    ]);
  });

  it("skips the memory whose main photo is missing and the duplicate", async () => {
    const { skippedCount } = await readExport(await fixtureExport());

    expect(skippedCount).toBe(2);
  });

  it("uses the back camera photo as the main image", async () => {
    const { memories } = await readExport(await fixtureExport());

    const primary = await memories[0].primary();

    expect(primary.type).toBe("image/webp");
    expect(primary.size).toBe(6786);
  });

  it("uses the front camera photo as the selfie inset", async () => {
    const { memories } = await readExport(await fixtureExport());

    const secondary = await memories[0].secondary?.();

    expect(secondary?.size).toBe(1070);
  });

  it("finds legacy photos stored under the user id folder", async () => {
    const { memories } = await readExport(await fixtureExport());

    const legacy = await memories[2].primary();

    expect(legacy.type).toBe("image/jpeg");
    expect(legacy.size).toBe(11848);
  });

  it("leaves out the selfie inset when the front photo is missing", async () => {
    const { memories } = await readExport(await fixtureExport());

    expect(memories[4].secondary).toBeNull();
  });
});

describe("readExport with other ZIP layouts", () => {
  it("reads an export whose files sit at the ZIP's root", async () => {
    const zip = await zipOf({
      "memories.json": JSON.stringify([
        {
          frontImage: { path: "/Photos/abc123/bereal/f.webp" },
          backImage: { path: "/Photos/abc123/bereal/b.webp" },
          takenTime: "2025-05-05T05:05:05.000Z",
        },
      ]),
      "Photos/bereal/b.webp": new Uint8Array([1, 2, 3]),
      "Photos/bereal/f.webp": new Uint8Array([4]),
    });

    const { memories } = await readExport(zip);

    expect((await memories[0].primary()).size).toBe(3);
  });

  it("skips a memory whose main image is a video", async () => {
    const zip = await zipOf({
      "memories.json": JSON.stringify([
        {
          frontImage: { path: "Photos/u/post/f.webp", mediaType: "image" },
          backImage: { path: "Photos/u/post/b.mp4", mediaType: "video" },
          takenTime: "2025-05-05T05:05:05.000Z",
        },
      ]),
      "Photos/post/b.mp4": new Uint8Array([1]),
      "Photos/post/f.webp": new Uint8Array([2]),
    });

    const result = await readExport(zip);

    expect(result).toEqual({ memories: [], skippedCount: 1 });
  });

  it("skips a memory with an unreadable timestamp", async () => {
    const zip = await zipOf({
      "memories.json": JSON.stringify([
        {
          backImage: { path: "Photos/u/post/b.webp" },
          takenTime: "yesterday-ish",
        },
      ]),
      "Photos/post/b.webp": new Uint8Array([1]),
    });

    const { skippedCount } = await readExport(zip);

    expect(skippedCount).toBe(1);
  });

  it("explains when the ZIP has no memories.json", async () => {
    const zip = await zipOf({ "posts.json": "[]" });

    await expect(readExport(zip)).rejects.toThrow(
      new ExportError(
        "Couldn't find memories.json in that ZIP. Is it a BeReal data export?",
      ),
    );
  });

  it("explains when the file isn't a ZIP at all", async () => {
    await expect(readExport(new Blob(["not a zip"]))).rejects.toThrow(
      new ExportError(
        "That file isn't a ZIP. Pick the export ZIP BeReal sent you.",
      ),
    );
  });
});

describe("candidatePaths", () => {
  it("tries the path without the user id first, then as written", () => {
    expect(candidatePaths("/Photos/Xk3p/bereal/a.webp")).toEqual([
      "Photos/bereal/a.webp",
      "Photos/Xk3p/bereal/a.webp",
    ]);
  });

  it("keeps a two-segment path as is", () => {
    expect(candidatePaths("Photos/a.webp")).toEqual(["Photos/a.webp"]);
  });
});

describe("yearsWithMemories", () => {
  it("lists each year once, newest first", async () => {
    const { memories } = await readExport(await fixtureExport());

    expect(yearsWithMemories(memories)).toEqual([2025, 2024]);
  });
});

describe("time zones", () => {
  it("dates memories in the time zone from user.json", async () => {
    const { memories } = await readExport(await fixtureExport());

    expect(memories[0].timeZone).toBe("America/Vancouver");
  });

  it("ignores a time zone the browser doesn't recognise", async () => {
    const zip = await zipOf({
      "memories.json": JSON.stringify([
        {
          backImage: { path: "Photos/u/post/b.webp" },
          takenTime: "2025-05-05T05:05:05.000Z",
        },
      ]),
      "user.json": JSON.stringify({ timezone: "Mars/Olympus_Mons" }),
      "Photos/post/b.webp": new Uint8Array([1]),
    });

    const { memories } = await readExport(zip);

    expect(memories[0].timeZone).toBeUndefined();
  });

  it("puts a New Year's Eve post in Vancouver in the old year", () => {
    const memory = {
      takenAt: new Date("2025-01-01T05:00:00.000Z"),
      primary: async () => new Blob(),
      secondary: null,
      timeZone: "America/Vancouver",
    };

    expect(yearOf(memory)).toBe(2024);
  });

  it("puts the same moment in Tokyo in the new year", () => {
    const memory = {
      takenAt: new Date("2025-01-01T05:00:00.000Z"),
      primary: async () => new Blob(),
      secondary: null,
      timeZone: "Asia/Tokyo",
    };

    expect(yearOf(memory)).toBe(2025);
  });
});
