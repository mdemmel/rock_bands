/**
 * A sparsity ("spy") plot: one square per stored entry, row i drawn i cells
 * down and column j drawn j cells across, with the artist names on both
 * axes. Hovering over a cell highlights its row and column and shows
 * `describe(i, j)`. Entries come in kinds so later sections can colour
 * fill-in apart from the original nonzeros.
 */
import { useState, type ReactNode } from 'react';

export type SpyKind = 'original' | 'fill';

export interface SpyEntry {
  i: number;
  j: number;
  kind: SpyKind;
}

export interface SpyLabel {
  name: string;
  /** Colour of the small category tick next to the name. */
  color: string;
}

interface SpyPlotProps {
  labels: readonly SpyLabel[];
  entries: readonly SpyEntry[];
  describe: (i: number, j: number) => ReactNode;
  /** Target width and height of the grid, in pixels. */
  size?: number;
  /** Accessible summary of what the plot shows. */
  label: string;
  /** Artist names on the axes (when the cells are large enough). Default true. */
  names?: boolean;
  /** A cell to mark from outside, e.g. the same pair hovered in a neighbouring plot. */
  linked?: { i: number; j: number } | null;
  /** Called with the hovered cell, or null when the pointer leaves. */
  onHoverCell?: (cell: { i: number; j: number } | null) => void;
}

const LABEL_ROOM = 150;
/** Axis names longer than this are cut short; the hover box has the full name. */
const MAX_NAME = 22;
const short = (name: string) => (name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1).trimEnd()}…` : name);
const TICK = 4;

export function SpyPlot({ labels, entries, describe, size = 680, label, names = true, linked = null, onHoverCell }: SpyPlotProps) {
  const n = labels.length;
  const cell = Math.max(3, Math.min(14, Math.floor(size / Math.max(n, 1))));
  const showNames = names && cell >= 6;
  const fontSize = Math.min(cell - 1, 11);
  const room = showNames ? LABEL_ROOM : TICK + 2;
  const grid = n * cell;
  const width = room + grid + 1;
  const [hover, setHoverState] = useState<{ i: number; j: number; x: number; y: number } | null>(null);
  const setHover = (h: { i: number; j: number; x: number; y: number } | null) => {
    setHoverState(h);
    onHoverCell?.(h && { i: h.i, j: h.j });
  };
  const mark = hover ?? linked;

  if (n === 0) return <p className="spy__empty">No artists to show: switch on a connection type.</p>;

  const onMove = (e: React.MouseEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = grid / box.width;
    const j = Math.floor((e.clientX - box.left) * scale / cell);
    const i = Math.floor((e.clientY - box.top) * scale / cell);
    if (i < 0 || j < 0 || i >= n || j >= n) return setHover(null);
    if (hover?.i === i && hover.j === j) return;
    const wrap = e.currentTarget.ownerSVGElement!.parentElement!.getBoundingClientRect();
    setHover({ i, j, x: e.clientX - wrap.left, y: e.clientY - wrap.top });
  };

  return (
    <div className="spy" onMouseLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${width} ${width}`}
        // Scales down to fit the column and the --spy-fit height the page sets; never above its natural size.
        style={{ width: `min(100%, ${width}px, var(--spy-fit, ${width}px))` }}
        role="img"
        aria-label={label}
      >
        {/* Category ticks and names: rows on the left, columns on top. */}
        {labels.map((l, k) => (
          <g key={k}>
            <rect x={room - TICK - 1} y={room + k * cell} width={TICK} height={cell} fill={l.color} />
            <rect x={room + k * cell} y={room - TICK - 1} width={cell} height={TICK} fill={l.color} />
            {showNames && (
              <>
                <text
                  x={room - TICK - 4}
                  y={room + k * cell + cell / 2}
                  className={`spy__name${mark?.i === k ? ' is-active' : ''}`}
                  fontSize={fontSize}
                  textAnchor="end"
                  dominantBaseline="central"
                >
                  {short(l.name)}
                </text>
                <text
                  transform={`translate(${room + k * cell + cell / 2} ${room - TICK - 4}) rotate(-90)`}
                  className={`spy__name${mark?.j === k ? ' is-active' : ''}`}
                  fontSize={fontSize}
                  dominantBaseline="central"
                >
                  {short(l.name)}
                </text>
              </>
            )}
          </g>
        ))}
        <g transform={`translate(${room} ${room})`}>
          <rect width={grid} height={grid} className="spy__zero" />
          <line x1={0} y1={0} x2={grid} y2={grid} className="spy__diagonal" />
          {mark && (
            <>
              <rect y={mark.i * cell} width={grid} height={cell} className="spy__band" />
              <rect x={mark.j * cell} width={cell} height={grid} className="spy__band" />
            </>
          )}
          {entries.map((e) => (
            <rect key={`${e.i},${e.j}`} x={e.j * cell} y={e.i * cell} width={cell} height={cell} className={`spy__cell spy__cell--${e.kind}`} />
          ))}
          {mark && <rect x={mark.j * cell} y={mark.i * cell} width={cell} height={cell} className="spy__focus" />}
          <rect width={grid} height={grid} className="spy__frame" onMouseMove={onMove} />
        </g>
      </svg>
      {hover && (
        <div className="spy__tip" style={{ left: hover.x + 14, top: hover.y + 14 }} role="status">
          {describe(hover.i, hover.j)}
        </div>
      )}
    </div>
  );
}
