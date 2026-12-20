import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { ArtistCard } from '../components/ArtistCard';
import { EmptyState } from '../components/EmptyState';
import { FacetSelect } from '../components/FacetSelect';
import { useData } from '../context/DataContext';
import { filterArtists, filterOptions, type ArtistFilters } from '../data/search';
import './ArtistsPage.css';

/** Filters live in the URL (?q=&category=&decade=&origin=) so a view can be bookmarked or shared. */
function readFilters(params: URLSearchParams): ArtistFilters {
  const decade = Number(params.get('decade'));
  return {
    q: params.get('q') ?? '',
    category: params.get('category') || null,
    decade: Number.isInteger(decade) && decade > 0 ? decade : null,
    origin: params.get('origin') || null,
  };
}

export function ArtistsPage() {
  const data = useData();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const options = useMemo(() => filterOptions(data), [data]);
  const results = filterArtists(data, filters);
  const active = filters.q !== '' || filters.category !== null || filters.decade !== null || filters.origin !== null;

  const update = (key: keyof ArtistFilters, value: string | number | null) => {
    const next = new URLSearchParams(params);
    if (value === null || value === '') next.delete(key);
    else next.set(key, String(value));
    setParams(next, { replace: true });
  };

  return (
    <div className="page artists-page">
      <p className="page-eyebrow">Artist Explorer</p>
      <h1>Artists</h1>
      <p className="page-lede">
        Search by artist, musician or song, or narrow the list by category, decade and origin.
      </p>

      <form className="filter-bar" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="filter-bar__search">
          <span className="facet__label">Search</span>
          <input
            type="search"
            value={filters.q}
            placeholder="Artist, musician or song"
            onChange={(e) => update('q', e.target.value)}
          />
        </label>
        <FacetSelect
          label="Category"
          allLabel="All categories"
          value={filters.category}
          options={options.categories.map((c) => ({ value: c.category_id, label: c.name }))}
          onChange={(v) => update('category', v)}
        />
        <FacetSelect
          label="Active in"
          allLabel="Any decade"
          value={filters.decade}
          options={options.decades.map((d) => ({ value: d, label: `${d}s` }))}
          onChange={(v) => update('decade', v)}
        />
        <FacetSelect
          label="Origin"
          allLabel="Anywhere"
          value={filters.origin}
          options={options.origins.map((o) => ({ value: o, label: o }))}
          onChange={(v) => update('origin', v)}
        />
        {active && (
          <button type="button" className="filter-bar__clear" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
            Clear filters
          </button>
        )}
      </form>

      <p className="artists-page__count" aria-live="polite">
        {results.length === data.artists.length
          ? `${results.length} artists`
          : `${results.length} of ${data.artists.length} artists`}
      </p>

      {results.length === 0 ? (
        <EmptyState title="No artists match.">
          <p>Try a shorter search, or clear a filter. Artists whose profiles aren’t written yet have no decade or origin, so those filters skip them.</p>
        </EmptyState>
      ) : (
        <ul className="artist-grid">
          {results.map(({ artist, matchedVia }) => (
            <li key={artist.artist_id}>
              <ArtistCard artist={artist} note={matchedVia} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
