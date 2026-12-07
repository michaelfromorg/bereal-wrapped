/**
 * Photos load lazily: a year of BeReals can be gigabytes, so only the photos
 * for the frame being drawn are decompressed at a time.
 */
export type PhotoSource = () => Promise<Blob>;

export interface Memory {
  takenAt: Date;
  /** The back camera photo, shown full frame. */
  primary: PhotoSource;
  /** The front camera selfie, shown as an inset when present. */
  secondary: PhotoSource | null;
  /** IANA time zone for the date label and year; the browser's if absent. */
  timeZone?: string;
}

// BeReal photos are 3:4; both dimensions must be even for yuv420p.
export const FRAME_WIDTH = 1080;
export const FRAME_HEIGHT = 1440;

const INSET_SCALE = 0.3;
const INSET_MARGIN = 36;
const INSET_RADIUS = 32;
const INSET_BORDER = 6;

export function createFrameCanvas(): {
  canvas: OffscreenCanvas;
  context: OffscreenCanvasRenderingContext2D;
} {
  const canvas = new OffscreenCanvas(FRAME_WIDTH, FRAME_HEIGHT);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't draw to a canvas");
  return { canvas, context };
}

/**
 * Draw one memory as a video frame: the primary photo filling the frame, the
 * selfie inset in the top-left corner, and optionally the date along the
 * bottom.
 */
export async function drawMemory(
  context: OffscreenCanvasRenderingContext2D,
  memory: Memory,
  { showDate }: { showDate: boolean },
): Promise<void> {
  context.fillStyle = "#000";
  context.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);

  const primary = await createImageBitmap(await memory.primary());
  drawCover(context, primary, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
  primary.close();

  if (memory.secondary) {
    const secondary = await createImageBitmap(await memory.secondary());
    const width = Math.round(FRAME_WIDTH * INSET_SCALE);
    const height = Math.round(FRAME_HEIGHT * INSET_SCALE);

    context.save();
    context.beginPath();
    context.roundRect(INSET_MARGIN, INSET_MARGIN, width, height, INSET_RADIUS);
    context.lineWidth = INSET_BORDER * 2;
    context.strokeStyle = "#000";
    context.stroke();
    context.clip();
    drawCover(context, secondary, INSET_MARGIN, INSET_MARGIN, width, height);
    context.restore();
    secondary.close();
  }

  if (showDate) drawDateLabel(context, memory.takenAt, memory.timeZone);
}

/** Scale the image to cover the box, cropping whatever overflows. */
function drawCover(
  context: OffscreenCanvasRenderingContext2D,
  image: ImageBitmap,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const scale = Math.max(width / image.width, height / image.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  context.drawImage(
    image,
    (image.width - sourceWidth) / 2,
    (image.height - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  );
}

function drawDateLabel(
  context: OffscreenCanvasRenderingContext2D,
  date: Date,
  timeZone: string | undefined,
) {
  const text = date.toLocaleDateString(undefined, {
    timeZone,
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  context.font = `600 44px ${FONT_FAMILY}`;
  context.textAlign = "center";
  context.textBaseline = "middle";

  const paddingX = 28;
  const height = 76;
  const width = context.measureText(text).width + paddingX * 2;
  const x = (FRAME_WIDTH - width) / 2;
  const y = FRAME_HEIGHT - height - 56;

  context.fillStyle = "rgba(0, 0, 0, 0.55)";
  context.beginPath();
  context.roundRect(x, y, width, height, height / 2);
  context.fill();

  context.fillStyle = "#fff";
  context.fillText(text, FRAME_WIDTH / 2, y + height / 2);
}

const FONT_FAMILY = "-apple-system, 'Segoe UI', Roboto, sans-serif";

/** A title card: a large heading over a smaller line, centred on black. */
export function drawCard(
  context: OffscreenCanvasRenderingContext2D,
  heading: string,
  subheading: string,
): void {
  context.fillStyle = "#0f0f0f";
  context.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);

  const glow = context.createRadialGradient(
    FRAME_WIDTH / 2,
    FRAME_HEIGHT / 2,
    0,
    FRAME_WIDTH / 2,
    FRAME_HEIGHT / 2,
    FRAME_WIDTH * 0.7,
  );
  glow.addColorStop(0, "rgba(0, 118, 160, 0.45)");
  glow.addColorStop(1, "rgba(0, 118, 160, 0)");
  context.fillStyle = glow;
  context.fillRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = "#fff";
  context.font = `800 200px ${FONT_FAMILY}`;
  context.fillText(heading, FRAME_WIDTH / 2, FRAME_HEIGHT / 2 - 60);
  context.fillStyle = "rgba(255, 255, 255, 0.75)";
  context.font = `500 64px ${FONT_FAMILY}`;
  context.fillText(subheading, FRAME_WIDTH / 2, FRAME_HEIGHT / 2 + 90);
}
