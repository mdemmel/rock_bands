/**
 * The left-hand controls: which kinds of connection to show (any
 * combination), finding a path, sizing, the parked artists toggle, layout
 * buttons, and the legends.
 */
import { useData } from '../../context/DataContext';
import { LINK_TYPES, type LinkType } from '../../data/linkTypes';
import type { Artist } from '../../data/types';
import { LINK_STYLES } from '../../graph/linkStyles';
import { MATRIX_ORDERS, type MatrixOrder } from '../../graph/matrix';
import type { ViewMode } from '../../graph/viewState';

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
  const types = [...typeCounts.keys()];

  const toggle = (type: LinkType, on: boolean) => {
    const next = new Set(visibleTypes);
    if (on) next.add(type);
    else next.delete(type);
    onVisibleTypesChange(next);
  };

  return (
    <div className="network-controls">
      <fieldset className="network-controls__group">
        <legend>Connections</legend>
        <div className="network-controls__quick">
          <button type="button" className="link-button" onClick={() => onVisibleTypesChange(new Set(types))}>
            All
          </button>
          <button type="button" className="link-button" onClick={() => onVisibleTypesChange(new Set())}>
            None
          </button>
        </div>
        <ul className="network-controls__types">
          {types.map((type) => (
            <li key={type}>
              <label title={LINK_TYPES[type].description}>
                <input type="checkbox" checked={visibleTypes.has(type)} onChange={(e) => toggle(type, e.target.checked)} />
                <LineSwatch type={type} />
                <span className="network-controls__label">{LINK_TYPES[type].label}</span>
                <span className="network-controls__count">{typeCounts.get(type)}</span>
              </label>
            </li>
          ))}
        </ul>
        <p className="network-controls__note">
          Arrows show direction (e.g. who covered whom). <span className="network-controls__dash" aria-hidden="true" /> Dashed:
          uncertain.
        </p>
      </fieldset>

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

function LineSwatch({ type }: { type: LinkType }) {
  const style = LINK_STYLES[type];
  return (
    <svg className="network-controls__swatch" width="26" height="10" aria-hidden="true">
      <line
        x1="1"
        y1="5"
        x2={LINK_TYPES[type].directed ? 19 : 25}
        y2="5"
        stroke={style.color}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={style.line === 'dotted' ? '0.5 4' : undefined}
      />
      {LINK_TYPES[type].directed && <path d="M18 1 L25 5 L18 9 Z" fill={style.color} />}
    </svg>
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
