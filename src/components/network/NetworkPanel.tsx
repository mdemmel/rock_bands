/**
 * The side panel: a short summary of the selected artist, the evidence
 * behind the selected connection, or the steps of a path.
 */
import { Link } from 'react-router';
import { useData } from '../../context/DataContext';
import { formatYears } from '../../data/index';
import { LINK_TYPES, LINK_TYPE_IDS } from '../../data/linkTypes';
import type { NetworkEdge } from '../../data/derive/aggregate';
import { ARTIST_TYPE_LABEL } from '../../data/search';
import type { PathStep } from '../../graph/explore';
import type { Depth } from '../../graph/viewState';
import { ArtistPhoto } from '../ArtistPhoto';
import { CategoryBadge } from '../CategoryBadge';
import { SpotifyLink } from '../SpotifyLink';
import { CertaintyNote } from '../profile/Citations';
import type { Selection } from './NetworkCanvas';

interface NetworkPanelProps {
  selection: Selection | null;
  /** Shown when nothing is selected and a path is active. */
  path?: { ends: [string, string]; steps: PathStep[] | null } | null;
  onSelect: (selection: Selection | null) => void;
  onClosePath?: () => void;
  /** Link types currently shown, to count visible connections. */
  visibleTypes: ReadonlySet<string>;
  /** The artist whose neighbourhood is shown, if any. */
  focus?: string | null;
  onFocus?: (id: string, depth: Depth) => void;
  onPathFrom?: (id: string) => void;
}

export function NetworkPanel(props: NetworkPanelProps) {
  const { selection, path, onSelect } = props;
  const close = selection ? () => onSelect(null) : props.onClosePath;
  return (
    <aside className="network-panel" aria-live="polite">
      <button type="button" className="network-panel__close" onClick={close} aria-label="Close panel">
        ×
      </button>
      {selection?.kind === 'node' && <ArtistSummary id={selection.id} {...props} />}
      {selection?.kind === 'edge' && <EdgeEvidence id={selection.id} onSelect={onSelect} />}
      {selection?.kind === 'pair' && <PairEvidence id={selection.id} onSelect={onSelect} visibleTypes={props.visibleTypes} />}
      {!selection && path && <PathSteps ends={path.ends} steps={path.steps} onSelect={onSelect} />}
    </aside>
  );
}

function ArtistSummary({ id, onSelect, visibleTypes, focus, onFocus, onPathFrom }: NetworkPanelProps & { id: string }) {
  const data = useData();
  const artist = data.artist(id);
  if (!artist) return null;
  const years = formatYears(artist.active_start, artist.active_end);
  const origin = [artist.origin_city, artist.origin_country].filter(Boolean).join(', ');
  const related = data.relatedTo(id).filter((r) => visibleTypes.has(r.edge.type));
  const neighbours = [...new Map(related.map((r) => [r.artist.artist_id, r.artist])).values()].sort((a, b) =>
    data.sortKey(a).localeCompare(data.sortKey(b)),
  );

  return (
    <div className="network-panel__body">
      <ArtistPhoto artist={artist} size="md" withCredit />
      <p className="page-eyebrow">{ARTIST_TYPE_LABEL[artist.artist_type ?? 'band']}</p>
      <h2 className="network-panel__title">{artist.name}</h2>
      <div className="network-panel__badges">
        <CategoryBadge categoryId={artist.category_id} />
        {artist.secondary_category_id && <CategoryBadge categoryId={artist.secondary_category_id} />}
      </div>
      {(origin || years) && <p className="network-panel__meta">{[origin, years].filter(Boolean).join(' · ')}</p>}
      <SpotifyLink url={artist.spotify_url} />
      {artist.bio && <p className="network-panel__bio">{firstSentences(artist.bio, 2)}</p>}
      <Link className="button button--primary network-panel__profile" to={`/artists/${artist.artist_id}`}>
        Open full profile
      </Link>
      {neighbours.length > 0 && (onFocus || onPathFrom) && (
        <div className="network-panel__actions">
          {onFocus && focus !== id && (
            <button type="button" className="button" onClick={() => onFocus(id, 1)}>
              Show only its neighbourhood
            </button>
          )}
          {onPathFrom && (
            <button type="button" className="button" onClick={() => onPathFrom(id)}>
              Find a path from here
            </button>
          )}
        </div>
      )}

      <h3 className="network-panel__heading">
        {neighbours.length === 0 ? 'No connections shown' : `Connected to ${neighbours.length}`}
      </h3>
      {neighbours.length === 0 ? (
        <p className="network-panel__muted">
          {data.edgesOf(id).length === 0
            ? 'No documented connections yet.'
            : 'Its connections are of types that are switched off.'}
        </p>
      ) : (
        <ul className="network-panel__neighbours">
          {neighbours.map((n) => (
            <li key={n.artist_id}>
              <button type="button" className="link-button" onClick={() => onSelect({ kind: 'node', id: n.artist_id })}>
                {n.name}
              </button>
              <span className="network-panel__muted">
                {' '}
                {[...new Set(related.filter((r) => r.artist.artist_id === n.artist_id).map((r) => LINK_TYPES[r.edge.type].label.toLowerCase()))].join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function EdgeEvidence({ id, onSelect }: { id: string; onSelect: NetworkPanelProps['onSelect'] }) {
  const data = useData();
  const edge = data.dataset.edges.find((e) => e.id === id);
  if (!edge) return null;
  const spec = LINK_TYPES[edge.type];
  return (
    <div className="network-panel__body">
      <p className="page-eyebrow">{spec.label}</p>
      <h2 className="network-panel__title network-panel__title--edge">
        <EdgeReading edge={edge} onSelect={onSelect} />
      </h2>
      <EdgeDetails edge={edge} />
    </div>
  );
}

/** Every visible connection between two artists (a matrix cell with more than one kind). */
function PairEvidence({ id, onSelect, visibleTypes }: { id: string; onSelect: NetworkPanelProps['onSelect']; visibleTypes: ReadonlySet<string> }) {
  const data = useData();
  const [a, b] = id.split('|') as [string, string];
  const edges = data.dataset.edges
    .filter((e) => visibleTypes.has(e.type) && ((e.source === a && e.target === b) || (e.source === b && e.target === a)))
    .sort((x, y) => LINK_TYPE_IDS.indexOf(x.type) - LINK_TYPE_IDS.indexOf(y.type));
  const name = (artistId: string) => (
    <button type="button" className="link-button" onClick={() => onSelect({ kind: 'node', id: artistId })}>
      {data.artist(artistId)?.name ?? artistId}
    </button>
  );
  return (
    <div className="network-panel__body">
      <p className="page-eyebrow">{edges.length} kinds of connection</p>
      <h2 className="network-panel__title network-panel__title--edge">
        {name(a)} <span className="network-panel__joiner">and</span> {name(b)}
      </h2>
      {edges.map((edge) => (
        <section key={edge.id} className="network-panel__pair-link">
          <h3 className="network-panel__heading">{LINK_TYPES[edge.type].label}</h3>
          {edge.directed && (
            <p className="network-panel__reading">
              <EdgeReading edge={edge} onSelect={onSelect} />
            </p>
          )}
          <EdgeDetails edge={edge} compact />
        </section>
      ))}
    </div>
  );
}

/** "Crosby, Stills, Nash & Young covered Joni Mitchell", with clickable names. */
function EdgeReading({ edge, onSelect }: { edge: NetworkEdge; onSelect: NetworkPanelProps['onSelect'] }) {
  const data = useData();
  const spec = LINK_TYPES[edge.type];
  const artistButton = (artistId: string) => (
    <button type="button" className="link-button" onClick={() => onSelect({ kind: 'node', id: artistId })}>
      {data.artist(artistId)?.name ?? artistId}
    </button>
  );
  return (
    <>
      {artistButton(edge.source)}
      <span className="network-panel__joiner">{edge.directed ? ` ${spec.verb ?? '→'} ` : ' and '}</span>
      {artistButton(edge.target)}
    </>
  );
}

/** The type's description, the evidence and its sources. */
function EdgeDetails({ edge, compact = false }: { edge: NetworkEdge; compact?: boolean }) {
  const data = useData();
  const spec = LINK_TYPES[edge.type];
  const sourceIds = [...new Set(edge.evidence.flatMap((e) => e.source_ids))];
  const Heading = compact ? 'h4' : 'h3';
  const headingClass = compact ? 'network-panel__subheading' : 'network-panel__heading';
  return (
    <>
      <p className="network-panel__description">{spec.description}</p>
      <p className="network-panel__meta">{edgeMeta(edge)}</p>

      {!compact && <Heading className={headingClass}>Evidence</Heading>}
      <ol className="network-panel__evidence">
        {edge.evidence.map((ev, i) => (
          <li key={i}>
            <p>
              {ev.summary} <CertaintyNote certainty={ev.certainty} />
            </p>
            {ev.via && ev.via.length > 0 && <p className="network-panel__muted">Via {ev.via.join(' and ')}.</p>}
            {ev.year_inferred && (
              <p className="network-panel__muted">
                The band this person was in at the time isn’t recorded, so all of their bands are linked.
              </p>
            )}
            {ev.source_ids.length > 0 && (
              <p className="network-panel__cites">
                {ev.source_ids.map((sid) => (
                  <sup key={sid}>[{sourceIds.indexOf(sid) + 1}]</sup>
                ))}
              </p>
            )}
          </li>
        ))}
      </ol>

      {sourceIds.length > 0 && (
        <>
          <Heading className={headingClass}>Sources</Heading>
          <ol className="source-list network-panel__sources">
            {sourceIds.map((sid) => {
              const s = data.source(sid);
              return (
                <li key={sid}>
                  {s?.url ? (
                    <a href={s.url} target="_blank" rel="noreferrer">
                      {s.title}
                    </a>
                  ) : (
                    (s?.title ?? sid)
                  )}
                  {s?.publisher && <span className="source-list__publisher"> — {s.publisher}</span>}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </>
  );
}

function PathSteps({ ends, steps, onSelect }: { ends: [string, string]; steps: PathStep[] | null; onSelect: NetworkPanelProps['onSelect'] }) {
  const data = useData();
  const name = (id: string) => data.artist(id)?.name ?? id;
  const artistButton = (id: string) => (
    <button type="button" className="link-button" onClick={() => onSelect({ kind: 'node', id })}>
      {name(id)}
    </button>
  );

  return (
    <div className="network-panel__body">
      <p className="page-eyebrow">Path</p>
      <h2 className="network-panel__title network-panel__title--edge">
        {name(ends[0])} <span className="network-panel__joiner">to</span> {name(ends[1])}
      </h2>
      {steps === null ? (
        <p className="network-panel__muted">
          These two aren’t connected through the connection types switched on. Try switching on more types, such as Collaboration.
        </p>
      ) : (
        <>
          <p className="network-panel__meta">
            {steps.length} {steps.length === 1 ? 'step' : 'steps'}. Click a step’s type to see all its evidence.
          </p>
          <ol className="path-steps">
            <li className="path-steps__artist">{artistButton(ends[0])}</li>
            {steps.map((step) => {
              const spec = LINK_TYPES[step.edge.type];
              const more = step.edges.length - 1;
              return (
                <li key={`${step.from}>${step.to}`} className="path-steps__step">
                  <div className="path-steps__link">
                    <button type="button" className="link-button path-steps__type" onClick={() => onSelect({ kind: 'edge', id: step.edge.id })}>
                      {spec.label}
                    </button>
                    {more > 0 && <span className="network-panel__muted"> and {more} more</span>}
                    <p>{step.edge.evidence[0]?.summary}</p>
                  </div>
                  <div className="path-steps__artist">{artistButton(step.to)}</div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}

function edgeMeta(edge: NetworkEdge): string {
  const parts = [edge.evidence.length === 1 ? '1 piece of evidence' : `${edge.evidence.length} pieces of evidence`];
  if (edge.year) parts.push(`from ${edge.year}`);
  if (edge.certainty !== 'confirmed') parts.push(edge.certainty);
  return parts.join(' · ');
}

/** The first `n` sentences of a bio, for the short summary. */
export function firstSentences(text: string, n: number): string {
  const sentences = text.match(/[^.!?]+[.!?]+(?:["”’)]+)?(\s|$)/g);
  if (!sentences || sentences.length <= n) return text;
  return sentences.slice(0, n).join('').trim();
}
