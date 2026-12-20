import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';
import { useData } from '../../context/DataContext';
import type { Certainty } from '../../data/schema';

/** Source id → footnote number, in the order sources first appear on the page. */
const CitationContext = createContext<Map<string, number>>(new Map());

export function CitationProvider({ sourceIds, children }: { sourceIds: string[]; children: ReactNode }) {
  const numbers = new Map<string, number>();
  for (const id of sourceIds) if (!numbers.has(id)) numbers.set(id, numbers.size + 1);
  return <CitationContext.Provider value={numbers}>{children}</CitationContext.Provider>;
}

// Hash routing owns the URL fragment, so footnote links scroll by hand.
function jumpTo(event: MouseEvent<HTMLAnchorElement>, id: string) {
  event.preventDefault();
  const target = document.getElementById(id);
  target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target?.focus({ preventScroll: true });
}

/** Footnote markers for a claim, e.g. [2][5]. */
export function Cite({ ids }: { ids: string[] }) {
  const numbers = useContext(CitationContext);
  const data = useData();
  const shown = [...new Set(ids)].filter((id) => numbers.has(id)).sort((a, b) => numbers.get(a)! - numbers.get(b)!);
  if (shown.length === 0) return null;
  return (
    <sup className="cite">
      {shown.map((id) => (
        <a key={id} href="#" title={data.source(id)?.title} onClick={(e) => jumpTo(e, `source-${id}`)}>
          [{numbers.get(id)}]
        </a>
      ))}
    </sup>
  );
}

/** The numbered list of every source cited on the page. */
export function SourceList() {
  const numbers = useContext(CitationContext);
  const data = useData();
  if (numbers.size === 0) return null;
  return (
    <ol className="source-list">
      {[...numbers.keys()].map((id) => {
        const s = data.source(id);
        return (
          <li key={id} id={`source-${id}`} tabIndex={-1}>
            {s?.url ? (
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title}
              </a>
            ) : (
              (s?.title ?? id)
            )}
            {s?.publisher && <span className="source-list__publisher"> — {s.publisher}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** "(reported)" or "(uncertain)" next to a claim; nothing when confirmed. */
export function CertaintyNote({ certainty }: { certainty: Certainty }) {
  if (certainty === 'confirmed') return null;
  const text = certainty === 'reported' ? 'reported' : 'uncertain';
  const title =
    certainty === 'reported'
      ? 'Sources report this as a claim rather than an established fact.'
      : 'Sources disagree or are vague about this.';
  return (
    <span className={`certainty certainty--${certainty}`} title={title}>
      {text}
    </span>
  );
}
