/**
 * The network as a matrix: one row and one column per artist, and in each
 * cell a coloured stripe for every kind of visible connection between the two.
 * Click a name for the artist panel, or a cell for the evidence.
 */
import { memo, useMemo, useState, type CSSProperties } from 'react';
import { useData } from '../../context/DataContext';
import { LINK_TYPES } from '../../data/linkTypes';
import type { Artist } from '../../data/types';
import type { Adjacency } from '../../graph/explore';
import { LINK_STYLES } from '../../graph/linkStyles';
import { cellEdges, pairKey, type MatrixOrder } from '../../graph/matrix';
import { EmptyState } from '../EmptyState';
import type { Highlight, Selection } from './NetworkCanvas';

interface NetworkMatrixProps {
  artists: Artist[];
  adjacency: Adjacency;
  order: MatrixOrder;
  highlight: Highlight | null;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
}

export function NetworkMatrix({ artists, adjacency, order, highlight, selection, onSelect }: NetworkMatrixProps) {
  const data = useData();
  const [hoverCol, setHoverCol] = useState<number | null>(null);

  // The artist(s) whose row and column are marked: a selected artist, or the two ends of a selected cell.
  const marked = useMemo(() => {
    if (!selection) return new Set<string>();
    if (selection.kind === 'node') return new Set([selection.id]);
    if (selection.kind === 'pair') return new Set(selection.id.split('|'));
    const edge = data.dataset.edges.find((e) => e.id === selection.id);
    return new Set(edge ? [edge.source, edge.target] : []);
  }, [selection, data]);
  const selectedPair = useMemo(() => {
    if (!selection || selection.kind === 'node') return null;
    if (selection.kind === 'pair') return selection.id;
    const edge = data.dataset.edges.find((e) => e.id === selection.id);
    return edge ? pairKey(edge.source, edge.target) : null;
  }, [selection, data]);

  if (artists.length === 0) {
    return (
      <div className="network-matrix network-matrix--empty">
        <EmptyState title="No artists to show.">
          <p>Switch on more connection types, or show artists without connections.</p>
        </EmptyState>
      </div>
    );
  }

  const groupStart = (i: number) => order === 'category' && i > 0 && artists[i]!.category_id !== artists[i - 1]!.category_id;

  return (
    <div className="network-matrix" onMouseLeave={() => setHoverCol(null)}>
      <table
        className={`matrix${highlight ? ' has-highlight' : ''}`}
        // Bigger cells when there are few artists, smaller when there are many.
        style={{ '--cell': `${artists.length <= 40 ? 24 : artists.length <= 70 ? 19 : 15}px` } as CSSProperties}
      >
        <caption className="visually-hidden">
          Connections between artists. Each row and column is an artist; each coloured stripe in a cell is one kind of connection
          between them.
        </caption>
        <colgroup>
          <col className="matrix__label-col" />
          {artists.map((a, i) => (
            <col
              key={a.artist_id}
              className={[
                hoverCol === i ? 'is-hover' : '',
                marked.has(a.artist_id) ? 'is-marked' : '',
                groupStart(i) ? 'is-group-start' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            />
          ))}
        </colgroup>
        <thead>
          <tr>
            <td className="matrix__corner" />
            {artists.map((a, i) => (
              <th
                key={a.artist_id}
                scope="col"
                className={['matrix__col-head', marked.has(a.artist_id) ? 'is-marked' : '', hoverCol === i ? 'is-hover' : '', groupStart(i) ? 'is-group-start' : ''].filter(Boolean).join(' ')}
                onMouseEnter={() => setHoverCol(i)}
              >
                <button type="button" onClick={() => onSelect({ kind: 'node', id: a.artist_id })}>
                  <CategoryDot artist={a} />
                  <span>{a.name}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <MatrixBody
          artists={artists}
          adjacency={adjacency}
          highlight={highlight}
          marked={marked}
          selectedPair={selectedPair}
          groupStarts={artists.map((_, i) => groupStart(i))}
          onSelect={onSelect}
          onHoverCol={setHoverCol}
        />
      </table>
    </div>
  );
}

interface MatrixBodyProps {
  artists: Artist[];
  adjacency: Adjacency;
  highlight: Highlight | null;
  marked: Set<string>;
  selectedPair: string | null;
  groupStarts: boolean[];
  onSelect: NetworkMatrixProps['onSelect'];
  onHoverCol: (i: number) => void;
}

/** The rows, memoised so moving the pointer (which only changes the column highlight) doesn't redraw every cell. */
const MatrixBody = memo(function MatrixBody({ artists, adjacency, highlight, marked, selectedPair, groupStarts, onSelect, onHoverCol }: MatrixBodyProps) {
  return (
    <tbody>
      {artists.map((row, r) => (
        <tr
          key={row.artist_id}
          className={[marked.has(row.artist_id) ? 'is-marked' : '', groupStarts[r] ? 'is-group-start' : ''].filter(Boolean).join(' ')}
        >
          <th scope="row" className="matrix__row-head">
            <button type="button" onClick={() => onSelect({ kind: 'node', id: row.artist_id })}>
              <CategoryDot artist={row} />
              <span>{row.name}</span>
            </button>
          </th>
          {artists.map((col, c) => {
            const divider = groupStarts[c] ? 'is-group-start' : '';
            if (r === c) return <td key={col.artist_id} className={`matrix__self ${divider}`} onMouseEnter={() => onHoverCol(c)} />;
            const edges = cellEdges(adjacency, row.artist_id, col.artist_id);
            if (edges.length === 0) return <td key={col.artist_id} className={divider || undefined} onMouseEnter={() => onHoverCol(c)} />;
            const key = pairKey(row.artist_id, col.artist_id);
            const onPath = highlight ? edges.some((e) => highlight.edges.has(e.id)) : false;
            const label = `${row.name} and ${col.name}: ${edges.map((e) => LINK_TYPES[e.type].label.toLowerCase()).join(', ')}`;
            return (
              <td
                key={col.artist_id}
                className={['matrix__link', divider, onPath ? 'is-path' : '', selectedPair === key ? 'is-selected' : ''].filter(Boolean).join(' ')}
                onMouseEnter={() => onHoverCol(c)}
              >
                <button
                  type="button"
                  title={label}
                  aria-label={label}
                  onClick={() => onSelect(edges.length === 1 ? { kind: 'edge', id: edges[0]!.id } : { kind: 'pair', id: key })}
                >
                  {edges.map((e) => (
                    <span
                      key={e.id}
                      className={LINK_STYLES[e.type].line === 'dotted' ? 'is-dotted' : undefined}
                      style={{ background: LINK_STYLES[e.type].color }}
                    />
                  ))}
                </button>
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  );
});

function CategoryDot({ artist }: { artist: Artist }) {
  const color = useData().category(artist.category_id)?.color ?? 'var(--color-rule)';
  return <span className="matrix__dot" style={{ background: color }} aria-hidden="true" />;
}
