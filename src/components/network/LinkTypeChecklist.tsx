/**
 * The "Connections" checklist: which kinds of connection are switched on,
 * with All / None and a line swatch and count per type. Shared by the
 * Network page and the Matrix Lab.
 */
import { LINK_TYPES, type LinkType } from '../../data/linkTypes';
import { LINK_STYLES } from '../../graph/linkStyles';
import './controls.css';

interface LinkTypeChecklistProps {
  typeCounts: Map<LinkType, number>;
  visibleTypes: ReadonlySet<LinkType>;
  onVisibleTypesChange: (types: Set<LinkType>) => void;
  /** Shown under the list. */
  note?: React.ReactNode;
}

export function LinkTypeChecklist({ typeCounts, visibleTypes, onVisibleTypesChange, note }: LinkTypeChecklistProps) {
  const types = [...typeCounts.keys()];
  const toggle = (type: LinkType, on: boolean) => {
    const next = new Set(visibleTypes);
    if (on) next.add(type);
    else next.delete(type);
    onVisibleTypesChange(next);
  };
  return (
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
      {note && <p className="network-controls__note">{note}</p>}
    </fieldset>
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
