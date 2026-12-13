/** Records where on the play field actions succeeded or failed (4 x 3 grid, row-major). */
export const HEATMAP_COLS = 4;
export const HEATMAP_ROWS = 3;

export function cellFor(
  x: number,
  y: number,
  width: number,
  height: number,
): number {
  const col = Math.min(
    HEATMAP_COLS - 1,
    Math.max(0, Math.floor((x / width) * HEATMAP_COLS)),
  );
  const row = Math.min(
    HEATMAP_ROWS - 1,
    Math.max(0, Math.floor((y / height) * HEATMAP_ROWS)),
  );
  return row * HEATMAP_COLS + col;
}

export class HeatmapRecorder {
  readonly hits = new Array<number>(HEATMAP_COLS * HEATMAP_ROWS).fill(0);
  readonly misses = new Array<number>(HEATMAP_COLS * HEATMAP_ROWS).fill(0);
  constructor(
    private readonly width: number,
    private readonly height: number,
  ) {}
  record(hit: boolean, x: number, y: number) {
    (hit ? this.hits : this.misses)[cellFor(x, y, this.width, this.height)]++;
  }
  toJSON() {
    return { hits: [...this.hits], misses: [...this.misses] };
  }
}
