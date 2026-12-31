export type Focus = (typeof AREAS)[number];

/** Plain pixel statistics. No model is involved, so every number here is a real measurement. */
export interface ImageMeasure {
  /** Mean luminance, 0 to 100. */
  brightness: number;
  /** Standard deviation of luminance, 0 to 100. */
  contrast: number;
  /** Mean red minus mean blue, -100 to 100. */
  warmth: number;
  /** The part of the frame with the most local contrast. */
  focus: Focus;
  /** How many of the nine areas are nearly flat. */
  quietAreas: number;
}

const GRID = 3;
const CELL = 32;
const SIZE = GRID * CELL;
const FLAT = 6;
const AREAS = [
  "upper left", "top", "upper right",
  "left", "center", "right",
  "lower left", "bottom", "lower right",
] as const;

function spread(values: number[]) {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return { mean, deviation: Math.sqrt(variance) };
}

/** Expects SIZE x SIZE RGBA pixels. */
export function measurePixels(rgba: Uint8ClampedArray): ImageMeasure {
  const cells: number[][] = Array.from({ length: GRID * GRID }, () => []);
  let red = 0;
  let blue = 0;
  for (let i = 0; i < SIZE * SIZE; i++) {
    const [r, g, b] = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]].map((v) => v / 2.55);
    red += r;
    blue += b;
    const column = Math.floor((i % SIZE) / CELL);
    const row = Math.floor(i / SIZE / CELL);
    cells[row * GRID + column].push(0.2126 * r + 0.7152 * g + 0.0722 * b);
  }
  const deviations = cells.map((cell) => spread(cell).deviation);
  const strongest = deviations.indexOf(Math.max(...deviations));
  const all = spread(cells.flat());
  return {
    brightness: Math.round(all.mean),
    contrast: Math.round(all.deviation),
    warmth: Math.round((red - blue) / (SIZE * SIZE)),
    focus: AREAS[strongest],
    quietAreas: deviations.filter((d) => d < FLAT).length,
  };
}

export async function measureImage(url: string): Promise<ImageMeasure> {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob());
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, SIZE, SIZE);
  context.drawImage(bitmap, 0, 0, SIZE, SIZE);
  bitmap.close();
  return measurePixels(context.getImageData(0, 0, SIZE, SIZE).data);
}
