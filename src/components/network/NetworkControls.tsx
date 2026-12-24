/**
 * The left-hand controls: which kinds of connection to show (any
 * combination), finding a path, sizing, the parked artists toggle, layout
 * buttons, and the legends.
 */
import { useData } from '../../context/DataContext';
import type { LinkType } from '../../data/linkTypes';
import type { Artist } from '../../data/types';
import { MATRIX_ORDERS, type MatrixOrder } from '../../graph/matrix';
import type { ViewMode } from '../../graph/viewState';
import { LinkTypeChecklist } from './LinkTypeChecklist';

/** The two ends of a path while they are being chosen. */
export type PathDraft = [string | null, string | null];

interface NetworkControlsProps {
  typeCounts: Map<LinkType, number>;
  visibleTypes: ReadonlySet<LinkType>;
  onVisibleTypesChange: (types: Set<LinkType>) => void;
  unconnectedCount: number;
  showUnconnected: boolean;
  onShowUnconnectedChange: (show: boolean) => void;
  sizeByConnections: boolean;
  onSizeByConnectionsChange: (on: boolean) => void;
  /** Artists that can be ends of a path. */
  artists: Artist[];
  pathDraft: PathDraft;
  onPathDraftChange: (draft: PathDraft) => void;
  onRearrange: () => void;
  onFit: () => void;
  mode: ViewMode;
  order: MatrixOrder;
  onOrderChange: (order: MatrixOrder) => void;
}

export function NetworkControls(props: NetworkControlsProps) {
  const { typeCounts, visibleTypes, onVisibleTypesChange, unconnectedCount, showUnconnected, onShowUnconnectedChange } = props;
  const data = useData();

  return (
    <div className="network-controls">
      <LinkTypeChecklist
        typeCounts={typeCounts}
        visibleTypes={visibleTypes}
        onVisibleTypesChange={onVisibleTypesChange}
        note={
          <>
            Arrows show direction (e.g. who covered whom). <span className="network-controls__dash" aria-hidden="true" /> Dashed:
            uncertain.
          </>
        }
      />

      <fieldset className="network-controls__group">
        <legend>Find a path</legend>
        <p className="network-controls__note network-controls__note--first">The fewest steps between two artists.</p>
        <PathSelect id="path-from" label="From" value={props.pathDraft[0]} artists={props.artists} onChange={(v) => props.onPathDraftChange([v, props.pathDraft[1]])} />
        <PathSelect id="path-to" label="To" value={props.pathDraft[1]} artists={props.artists} onChange={(v) => props.onPathDraftChange([props.pathDraft[0], v])} />
        {(props.pathDraft[0] || props.pathDraft[1]) && (
          <button type="button" className="link-button" onClick={() => props.onPathDraftChange([null, null])}>
            Clear path
          </button>
        )}
      </fieldset>

      {props.mode === 'graph' ? (
        <label className="network-controls__check">
          <input type="checkbox" checked={props.sizeByConnections} onChange={(e) => props.onSizeByConnectionsChange(e.target.checked)} />
          Size artists by number of connections
        </label>
      ) : (
        <div className="network-controls__path">
          <label htmlFor="matrix-order">Order</label>
          <select id="matrix-order" value={props.order} onChange={(e) => props.onOrderChange(e.target.value as MatrixOrder)}>
            {Object.entries(MATRIX_ORDERS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      )}

      {unconnectedCount > 0 && (
        <label className="network-controls__check">
          <input type="checkbox" checked={showUnconnected} onChange={(e) => onShowUnconnectedChange(e.target.checked)} />
          Show artists without connections ({unconnectedCount})
        </label>
      )}

      {props.mode === 'graph' && (
      <div className="network-controls__buttons">
        <button type="button" className="button" onClick={props.onFit}>
          Fit to screen
        </button>
        <button type="button" className="button" onClick={props.onRearrange}>
          Rearrange
        </button>
      </div>
      )}

      <fieldset className="network-controls__group">
        <legend>Categories</legend>
        <ul className="network-controls__legend">
          {data.categories.map((c) => (
            <li key={c.category_id}>
              <span className="network-controls__dot" style={{ background: c.color }} aria-hidden="true" />
              {c.name}
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  );
}

function PathSelect(props: { id: string; label: string; value: string | null; artists: Artist[]; onChange: (id: string | null) => void }) {
  return (
    <div className="network-controls__path">
      <label htmlFor={props.id}>{props.label}</label>
      <select id={props.id} value={props.value ?? ''} onChange={(e) => props.onChange(e.target.value || null)}>
        <option value="">Choose an artist…</option>
        {props.artists.map((a) => (
          <option key={a.artist_id} value={a.artist_id}>
            {a.name}
          </option>
        ))}
      </select>
    </div>
  );
}
