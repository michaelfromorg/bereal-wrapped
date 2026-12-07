import type React from "react";
import { useEffect, useState } from "react";
import {
  type BeRealExport,
  readExport,
  yearOf,
  yearsWithMemories,
} from "../export/readExport";
import { useThrottledToast } from "../hooks/useThrottledToast";
import { type Mode, type RenderStage, renderRecap } from "../render";
import Download from "./Download";

const STAGE_LABELS: Record<RenderStage, string> = {
  analyzing: "Finding the beat",
  rendering: "Making your video",
};

interface Progress {
  stage: RenderStage;
  fraction: number;
}

const inputClassName =
  "block w-full p-2 mt-1 mb-3 border border-white rounded-md bg-transparent file:mr-3 file:p-1 file:text-sm file:bg-white file:text-[#0f0f0f] file:rounded-sm file:px-2 file:border-0 cursor-pointer";

const Form: React.FC = () => {
  const [beRealExport, setBeRealExport] = useState<BeRealExport | null>(null);
  const [reading, setReading] = useState(false);
  const [year, setYear] = useState<number | null>(null);
  const [song, setSong] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>("classic");
  const [showDates, setShowDates] = useState(true);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [video, setVideo] = useState<Blob | null>(null);

  const throttledToast = useThrottledToast();

  const videoUrl = useObjectUrl(video);

  const years = beRealExport ? yearsWithMemories(beRealExport.memories) : [];
  const memoriesInYear =
    beRealExport?.memories.filter((m) => yearOf(m) === year) ?? [];

  const handleExport = async (file: File | undefined) => {
    setBeRealExport(null);
    setYear(null);
    if (!file) return;

    setReading(true);
    try {
      const result = await readExport(file);
      if (result.memories.length === 0) {
        throttledToast("Couldn't find any BeReals in that export.", "error");
        return;
      }
      setBeRealExport(result);
      setYear(yearsWithMemories(result.memories)[0]);
    } catch (error) {
      console.error(error);
      throttledToast(
        error instanceof Error ? error.message : String(error),
        "error",
      );
    } finally {
      setReading(false);
    }
  };

  const handleRender = async () => {
    if (year === null) return;
    setVideo(null);
    try {
      const result = await renderRecap({
        year,
        memories: memoriesInYear,
        song,
        mode,
        showDates,
        onProgress: (stage, fraction) => setProgress({ stage, fraction }),
      });
      setVideo(result);
    } catch (error) {
      console.error(error);
      throttledToast(
        `Couldn't make your video: ${error instanceof Error ? error.message : error}`,
        "error",
      );
    } finally {
      setProgress(null);
    }
  };

  if (videoUrl) {
    return (
      <Card>
        <Download href={videoUrl} />
        <button
          type="button"
          className="w-full mt-3 p-2 border border-white rounded-md"
          onClick={() => setVideo(null)}
        >
          Make another
        </button>
      </Card>
    );
  }

  return (
    <Card>
      <p className="text-center mb-4">
        Everything happens in your browser. Your photos never leave your device.
      </p>
      <label htmlFor="export" className="block mb-1 text-sm">
        BeReal export (ZIP)*
      </label>
      <input
        id="export"
        className={inputClassName}
        type="file"
        accept=".zip,application/zip"
        onChange={(e) => handleExport(e.target.files?.[0])}
      />
      <p className="w-full text-xs text-white/70 -mt-2 mb-3">
        {reading
          ? "Reading your export..."
          : "In BeReal: Settings > Help > Contact us > Request my data. It can take a few days to arrive."}
      </p>
      {beRealExport && year !== null && (
        <>
          <label htmlFor="year" className="block mb-1 text-sm">
            Year
          </label>
          <select
            id="year"
            className="block w-full p-2 mt-1 mb-3 border border-white rounded-md bg-[#0f0f0f]"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <p className="w-full text-xs text-white/70 -mt-2 mb-3">
            {memoriesInYear.length} BeReals in {year}
            {beRealExport.skippedCount > 0 &&
              ` (${beRealExport.skippedCount} in the export couldn't be used)`}
          </p>
        </>
      )}
      <label htmlFor="song" className="block mb-1 text-sm">
        Song (optional; photos change on the beat)
      </label>
      <input
        id="song"
        className={inputClassName}
        type="file"
        accept="audio/*"
        onChange={(e) => setSong(e.target.files?.[0] ?? null)}
      />
      <label htmlFor="mode" className="block mb-1 text-sm">
        Length
      </label>
      <select
        id="mode"
        className="block w-full p-2 mt-1 mb-3 border border-white rounded-md bg-[#0f0f0f]"
        value={mode}
        onChange={(e) => setMode(e.target.value as Mode)}
      >
        <option value="classic">Classic (30 seconds)</option>
        <option value="full">Full (one photo per beat)</option>
      </select>
      <label className="flex items-center gap-2 w-full mb-3 text-sm cursor-pointer">
        <input
          type="checkbox"
          checked={showDates}
          onChange={(e) => setShowDates(e.target.checked)}
        />
        Show the date on each photo
      </label>
      {progress ? (
        <div className="w-full mt-6" role="status">
          <div className="text-sm mb-1">
            {STAGE_LABELS[progress.stage]}...{" "}
            {Math.round(progress.fraction * 100)}%
          </div>
          <div className="w-full h-2 bg-white/20 rounded-sm">
            <div
              className="h-2 bg-white rounded-sm"
              style={{ width: `${progress.fraction * 100}%` }}
            />
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="w-full mt-6 p-2 bg-white text-[#0f0f0f] font-semibold rounded-md disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={handleRender}
          disabled={memoriesInYear.length === 0}
        >
          Make my video
        </button>
      )}
    </Card>
  );
};

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="w-screen p-6 flex flex-col items-center justify-center rounded-lg md:max-w-md max-w-xs mx-auto bg-subtle-radial text-white border border-white">
    {children}
  </div>
);

function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return url;
}

export default Form;
