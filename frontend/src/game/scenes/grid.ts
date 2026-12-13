import { HEIGHT, WIDTH } from "../constants";
import { HEATMAP_COLS, HEATMAP_ROWS } from "../heatmap";

/** Tile layout shared by grid games; one tile per heatmap cell. */
export const COLS = HEATMAP_COLS;
export const ROWS = HEATMAP_ROWS;
export const TILE_W = 150;
export const TILE_H = 110;
export const tileCenter = (index: number) => ({
  x: (WIDTH / COLS) * ((index % COLS) + 0.5),
  y: (HEIGHT / ROWS) * (Math.floor(index / COLS) + 0.5),
});
export const tileAt = (x: number, y: number) =>
  Math.min(COLS - 1, Math.max(0, Math.floor((x / WIDTH) * COLS))) +
  COLS * Math.min(ROWS - 1, Math.max(0, Math.floor((y / HEIGHT) * ROWS)));

/** Arrow-key navigation within the grid, wrapping at the edges. */
export function moveSelection(index: number, code: string) {
  const total = COLS * ROWS;
  if (code === "ArrowRight") return (index + 1) % total;
  if (code === "ArrowLeft") return (index + total - 1) % total;
  if (code === "ArrowDown") return (index + COLS) % total;
  if (code === "ArrowUp") return (index + total - COLS) % total;
  return index;
}
