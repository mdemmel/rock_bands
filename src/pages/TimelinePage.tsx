import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router';
import { EmptyState } from '../components/EmptyState';
import { FacetSelect } from '../components/FacetSelect';
import { CertaintyNote } from '../components/profile/Citations';
import { useData } from '../context/DataContext';
import type { DataIndex } from '../data/index';
import { EVENT_KINDS, EVENT_KIND_IDS, buildTimeline, formatDay, type EventKind, type TimelineItem } from '../data/timeline';
import './TimelinePage.css';

/**
 * The timeline: every dated event, decade by decade. Filters live in the
 * address (?kinds=&category=&artist=) so a view can be bookmarked, and
 * profile pages link here with ?artist=.
 */
interface TimelineFilters {
  kinds: Set<EventKind>;
  category: string | null;
  artist: string | null;
}

function readFilters(params: URLSearchParams): TimelineFilters {
  const kinds = params.get('kinds');
  return {
    kinds: new Set(kinds ? EVENT_KIND_IDS.filter((k) => kinds.split(',').includes(k)) : EVENT_KIND_IDS),
    category: params.get('category') || null,
    artist: params.get('artist') || null,
  };
}

export function filterTimeline(data: DataIndex, items: TimelineItem[], filters: TimelineFilters): TimelineItem[] {
  return items.filter((item) => {
    if (!filters.kinds.has(item.kind)) return false;
    if (filters.artist && !item.artistIds.includes(filters.artist)) return false;
    if (filters.category) {
      const inCategory = item.artistIds.some((id) => {
        const a = data.artist(id);
        return a?.category_id === filters.category || a?.secondary_category_id === filters.category;
      });
      if (!inCategory) return false;
    }
    return true;
  });
}

export function TimelinePage() {
  const data = useData();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const all = useMemo(() => buildTimeline(data.dataset.tables), [data]);
  const items = filterTimeline(data, all, filters);
  const active = filters.kinds.size < EVENT_KIND_IDS.length || filters.category !== null || filters.artist !== null;

  const artistOptions = useMemo(() => {
    const ids = new Set(all.flatMap((i) => i.artistIds));
    return data.artists.filter((a) => ids.has(a.artist_id)).map((a) => ({ value: a.artist_id, label: a.name }));
  }, [all, data]);
  const categoryOptions = data.categories.map((c) => ({ value: c.category_id, label: c.name }));

  const update = (key: 'category' | 'artist' | 'kinds', value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || value === '') next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };
  const toggleKind = (kind: EventKind) => {
    const kinds = new Set(filters.kinds);
    if (kinds.has(kind)) kinds.delete(kind);
    else kinds.add(kind);
    update('kinds', kinds.size === EVENT_KIND_IDS.length ? null : EVENT_KIND_IDS.filter((k) => kinds.has(k)).join(',') || 'none');
  };

  const byDecade = groupByDecade(items);
  const artistName = filters.artist ? data.artist(filters.artist)?.name : null;

  return (
    <div className="page timeline-page">
      <p className="page-eyebrow">Timeline</p>
      <h1>{artistName ? `${artistName}: a timeline` : 'A timeline of classic rock'}</h1>
      <p className="page-lede">
        Formations, lineup changes, songs and milestones, year by year. Click an artist to open their profile.
      </p>

      <div className="filter-bar timeline-filters">
        <div className="timeline-filters__kinds" role="group" aria-label="Kinds of event">
          <span className="facet__label">Show</span>
          <div className="timeline-filters__chips">
            {EVENT_KIND_IDS.map((kind) => (
              <button
                key={kind}
                type="button"
                className={`kind-chip kind-chip--${kind}`}
                aria-pressed={filters.kinds.has(kind)}
                title={EVENT_KINDS[kind].description}
                onClick={() => toggleKind(kind)}
              >
                {EVENT_KINDS[kind].label}
              </button>
            ))}
          </div>
        </div>
        <FacetSelect label="Category" allLabel="All categories" value={filters.category} options={categoryOptions} onChange={(v) => update('category', v)} />
        <FacetSelect label="Artist" allLabel="All artists" value={filters.artist} options={artistOptions} onChange={(v) => update('artist', v)} />
        {active && (
          <button type="button" className="filter-bar__clear" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
            Clear filters
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState title="No events match.">
          <p>Try switching on more kinds of event, or clear a filter.</p>
        </EmptyState>
      ) : (
        <>
          <YearStrip items={items} />
          <p className="timeline-page__count">
            {items.length} {items.length === 1 ? 'event' : 'events'}
            {items.length < all.length && ` of ${all.length}`}
          </p>
          {byDecade.map(([decade, years]) => (
            <section key={decade} className="timeline-decade" aria-labelledby={`decade-${decade}`}>
              <h2 id={`decade-${decade}`} className="timeline-decade__title">
                {decade}s
              </h2>
              {years.map(([year, events]) => (
                <div key={year} id={`year-${year}`} className="timeline-year">
                  <h3 className="timeline-year__label">{year}</h3>
                  <ol className="timeline-year__events">
                    {events.map((item) => (
                      <TimelineEntry key={item.id} item={item} hideArtist={filters.artist} />
                    ))}
                  </ol>
                </div>
              ))}
            </section>
          ))}
        </>
      )}
    </div>
  );
}

function TimelineEntry({ item, hideArtist }: { item: TimelineItem; hideArtist: string | null }) {
  const data = useData();
  const day = formatDay(item.month, item.day);
  const artists = item.artistIds.map((id) => data.artist(id)).filter((a) => a !== undefined);
  const shownArtists = artists.filter((a) => a.artist_id !== hideArtist || artists.length > 1);

  return (
    <li className={`timeline-event timeline-event--${item.kind}`}>
      <p className="timeline-event__meta">
        <span className="timeline-event__kind">{EVENT_KINDS[item.kind].label.replace(/s$/, '')}</span>
        {day && <span className="timeline-event__day">{day}</span>}
      </p>
      <p className="timeline-event__title">
        {item.title}
        {item.sourceIds.length > 0 && <SourceLinks ids={item.sourceIds} />}
        <CertaintyNote certainty={item.certainty} />
      </p>
      {item.description && <p className="timeline-event__description">{item.description}</p>}
      {shownArtists.length > 0 && (
        <ul className="timeline-event__artists">
          {shownArtists.map((a) => (
            <li key={a.artist_id}>
              <span className="category-badge__dot" style={{ background: data.category(a.category_id)?.color ?? 'var(--color-rule)' }} aria-hidden="true" />
              <Link to={`/artists/${a.artist_id}`}>{a.name}</Link>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Small numbered links straight to each source (the page has no shared source list). */
function SourceLinks({ ids }: { ids: string[] }) {
  const data = useData();
  return (
    <sup className="cite timeline-event__cite">
      {ids.map((id, i) => {
        const s = data.source(id);
        return s?.url ? (
          <a key={id} href={s.url} target="_blank" rel="noreferrer" title={`Source: ${s.title}`}>
            [{i + 1}]
          </a>
        ) : null;
      })}
    </sup>
  );
}

/**
 * A bar per year showing how many events it has; click a bar to jump to
 * that year. Years run from the first to the last event, with gaps kept so
 * the shape of the era shows.
 */
function YearStrip({ items }: { items: TimelineItem[] }) {
  const counts = new Map<number, number>();
  for (const i of items) counts.set(i.year, (counts.get(i.year) ?? 0) + 1);
  const first = Math.min(...counts.keys());
  const last = Math.max(...counts.keys());
  const max = Math.max(...counts.values());
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i);

  const jump = (year: number) => {
    const target = document.getElementById(`year-${year}`);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <nav className="year-strip" aria-label="Jump to a year">
      <div className="year-strip__bars">
        {years.map((year) => {
          const n = counts.get(year) ?? 0;
          return (
            <button
              key={year}
              type="button"
              className="year-strip__bar"
              disabled={n === 0}
              onClick={() => jump(year)}
              title={n ? `${year}: ${n} ${n === 1 ? 'event' : 'events'}` : String(year)}
              aria-label={n ? `${year}, ${n} ${n === 1 ? 'event' : 'events'}` : `${year}, no events`}
            >
              <span style={{ height: n ? `${Math.max(12, (n / max) * 100)}%` : 0 }} />
            </button>
          );
        })}
      </div>
      <div className="year-strip__axis" aria-hidden="true">
        {years
          .filter((y) => y % 10 === 0 || y === first)
          .map((y) => (
            <span key={y} style={{ left: `${((y - first + 0.5) / years.length) * 100}%` }}>
              {y % 10 === 0 ? `${y}` : ''}
            </span>
          ))}
      </div>
    </nav>
  );
}

function groupByDecade(items: TimelineItem[]): [number, [number, TimelineItem[]][]][] {
  const decades = new Map<number, Map<number, TimelineItem[]>>();
  for (const item of items) {
    const decade = Math.floor(item.year / 10) * 10;
    if (!decades.has(decade)) decades.set(decade, new Map());
    const years = decades.get(decade)!;
    years.set(item.year, [...(years.get(item.year) ?? []), item]);
  }
  return [...decades].map(([d, years]) => [d, [...years]]);
}
