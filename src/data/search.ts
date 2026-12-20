/**
 * Text search and artist filtering. No library: at this size a normalized
 * in-memory scan is instant.
 *
 * Matching ignores case, accents, punctuation, "&" vs "and" and a leading
 * "The", so "byrds", "The Byrds" and "BYRDS" all match The Byrds, and
 * "oyster" matches Blue Öyster Cult.
 */
import type { DataIndex } from './index.ts';
import type { Artist } from './types.ts';

export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^the /, '');
}

/** 0 = no match; higher is better. `query` must already be normalized. */
export function matchScore(text: string, query: string): number {
  if (!query) return 0;
  const t = normalize(text);
  if (t === query) return 100;
  if (t.startsWith(query)) return 80;
  if (` ${t}`.includes(` ${query}`)) return 60; // a later word starts with the query
  if (t.includes(query)) return 40;
  return 0;
}

export type SearchKind = 'artist' | 'person' | 'song';

export interface SearchResult {
  kind: SearchKind;
  id: string;
  label: string;
  /** Short context line: "Band · Los Angeles", "Member of Eagles", "Song by Eagles, 1976". */
  detail: string;
  /** Artist page this result opens. */
  artistId: string;
  score: number;
}

const KIND_ORDER: Record<SearchKind, number> = { artist: 0, person: 1, song: 2 };

/** Searches artists, people and song titles (the global search box). */
export function searchAll(index: DataIndex, rawQuery: string, limit = 12): SearchResult[] {
  const query = normalize(rawQuery);
  if (!query) return [];
  const results: SearchResult[] = [];

  for (const artist of index.artists) {
    const score = matchScore(artist.name, query);
    if (score) {
      const where = [artist.origin_city, artist.origin_country].filter(Boolean).join(', ');
      results.push({
        kind: 'artist',
        id: artist.artist_id,
        label: artist.name,
        detail: [ARTIST_TYPE_LABEL[artist.artist_type], where].filter(Boolean).join(' · '),
        artistId: artist.artist_id,
        score,
      });
    }
  }

  for (const person of index.dataset.tables.people) {
    // A solo artist already appears as an artist result.
    if (person.solo_artist_id) continue;
    const score = matchScore(person.name, query);
    if (!score) continue;
    const bands = index.bandsOf(person.person_id);
    const first = bands[0];
    if (!first) continue; // nothing to open
    results.push({
      kind: 'person',
      id: person.person_id,
      label: person.name,
      detail: `Member of ${bands.map((b) => b.artist.name).join(', ')}`,
      artistId: first.artist.artist_id,
      score,
    });
  }

  for (const song of index.dataset.tables.songs) {
    const score = matchScore(song.title, query);
    if (!score) continue;
    const artist = index.artist(song.artist_id);
    if (!artist) continue;
    results.push({
      kind: 'song',
      id: song.song_id,
      label: song.title,
      detail: `Song by ${artist.name}${song.year ? `, ${song.year}` : ''}`,
      artistId: artist.artist_id,
      score,
    });
  }

  return results
    .sort(
      (a, b) =>
        b.score - a.score ||
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        a.label.localeCompare(b.label) ||
        a.detail.localeCompare(b.detail),
    )
    .slice(0, limit);
}

export const ARTIST_TYPE_LABEL: Record<Artist['artist_type'], string> = {
  band: 'Band',
  solo: 'Solo artist',
  duo: 'Duo',
  supergroup: 'Supergroup',
};

export interface ArtistFilters {
  q: string;
  category: string | null;
  decade: number | null;
  origin: string | null;
}

export const EMPTY_FILTERS: ArtistFilters = { q: '', category: null, decade: null, origin: null };

export interface FilteredArtist {
  artist: Artist;
  /** Why a text search matched, when it wasn't the artist's own name: "Member: Glenn Frey". */
  matchedVia?: string;
}

/**
 * The Artists page list. Text matches the artist's name, its members, its
 * songs and their albums. Category matches the primary or secondary category;
 * decade means "active during"; origin is the country.
 */
export function filterArtists(index: DataIndex, filters: ArtistFilters): FilteredArtist[] {
  const query = normalize(filters.q);
  const out: FilteredArtist[] = [];
  for (const artist of index.artists) {
    if (filters.category && artist.category_id !== filters.category && artist.secondary_category_id !== filters.category) continue;
    if (filters.decade !== null && !index.decadesOf(artist).includes(filters.decade)) continue;
    if (filters.origin && artist.origin_country !== filters.origin) continue;
    if (!query) {
      out.push({ artist });
      continue;
    }
    if (matchScore(artist.name, query)) {
      out.push({ artist });
      continue;
    }
    const via = textMatchVia(index, artist, query);
    if (via) out.push({ artist, matchedVia: via });
  }
  return out;
}

function textMatchVia(index: DataIndex, artist: Artist, query: string): string | undefined {
  for (const m of index.membersOf(artist.artist_id)) {
    if (matchScore(m.person.name, query)) return `Member: ${m.person.name}`;
  }
  const solo = index.soloPersonOf(artist.artist_id);
  if (solo && matchScore(solo.name, query)) return solo.name;
  for (const s of index.songsOf(artist.artist_id)) {
    if (matchScore(s.title, query)) return `Song: ${s.title}`;
  }
  for (const s of index.songsOf(artist.artist_id)) {
    if (s.album && matchScore(s.album, query)) return `Album: ${s.album}`;
  }
  return undefined;
}

/** Options for the filter menus, built from the data (only values that occur). */
export function filterOptions(index: DataIndex) {
  const decades = new Set<number>();
  const origins = new Set<string>();
  for (const a of index.artists) {
    for (const d of index.decadesOf(a)) decades.add(d);
    if (a.origin_country) origins.add(a.origin_country);
  }
  const used = new Set(index.artists.flatMap((a) => [a.category_id, a.secondary_category_id]));
  return {
    categories: index.categories.filter((c) => used.has(c.category_id)),
    decades: [...decades].sort((a, b) => a - b),
    origins: [...origins].sort(),
  };
}
