/**
 * The CSV schema: one declaration per table in data/.
 *
 * This single description drives the CSV parser, the validator, the JSON the
 * app receives and the TypeScript row types (see types.ts), so they cannot
 * drift apart. Column order here is the column order written to the CSVs.
 *
 * Conventions:
 *   - Empty cell = unknown (becomes `null` in the JSON).
 *   - `multi` columns hold several ids separated by ";".
 *   - `ref` names the table the id must exist in.
 */
import { RELATIONSHIP_TYPE_IDS } from './relationshipTypes.ts';

export type ColumnType =
  | 'id' // lowercase slug: letters, digits and hyphens
  | 'string' // short single-line text
  | 'text' // free text (bios, descriptions)
  | 'year' // four-digit year
  | 'int' // whole number
  | 'bool' // true/false (also yes/no)
  | 'url' // http(s) URL
  | 'date' // YYYY-MM-DD
  | 'color' // #RRGGBB
  | 'enum'; // one of `values`

export interface ColumnSpec {
  type: ColumnType;
  required?: boolean;
  values?: readonly string[];
  /** Name of the table this id points into (checked by a unit test). */
  ref?: string;
  multi?: boolean;
  unique?: boolean;
  /** Plain-English hint shown in validation messages and the README. */
  hint?: string;
}

export interface TableSpec {
  file: string;
  /** Column(s) that together identify a row. */
  key: readonly string[];
  columns: Record<string, ColumnSpec>;
}

export const CERTAINTY = ['confirmed', 'reported', 'uncertain'] as const;
export type Certainty = (typeof CERTAINTY)[number];

const certainty = {
  type: 'enum',
  values: CERTAINTY,
  hint: 'blank means confirmed',
} as const;
const sourceIds = { type: 'id', ref: 'sources', multi: true } as const;

export const SCHEMA = {
  categories: {
    file: 'categories.csv',
    key: ['category_id'],
    columns: {
      category_id: { type: 'id', required: true },
      name: { type: 'string', required: true },
      color: { type: 'color', required: true },
      description: { type: 'text' },
    },
  },
  artists: {
    file: 'artists.csv',
    key: ['artist_id'],
    columns: {
      artist_id: { type: 'id', required: true },
      name: { type: 'string', required: true },
      sort_name: { type: 'string', hint: 'e.g. "Byrds, The"; blank sorts by name' },
      artist_type: { type: 'enum', values: ['band', 'solo', 'duo', 'supergroup'], required: true },
      category_id: { type: 'id', ref: 'categories' },
      secondary_category_id: { type: 'id', ref: 'categories' },
      origin_city: { type: 'string' },
      origin_region: { type: 'string' },
      origin_country: { type: 'string' },
      active_start: { type: 'year' },
      active_end: { type: 'year', hint: 'blank if still active or unknown' },
      bio: { type: 'text' },
      spotify_url: { type: 'url' },
      wikidata_id: { type: 'string' },
      image_id: { type: 'id', ref: 'images' },
      profile_status: { type: 'enum', values: ['complete', 'partial', 'stub'], required: true },
      source_ids: sourceIds,
    },
  },
  people: {
    file: 'people.csv',
    key: ['person_id'],
    columns: {
      person_id: { type: 'id', required: true },
      name: { type: 'string', required: true },
      birth_year: { type: 'year' },
      death_year: { type: 'year' },
      instruments: { type: 'string' },
      solo_artist_id: {
        type: 'id',
        ref: 'artists',
        unique: true,
        hint: 'the artist entry for this person’s solo career, if any',
      },
      image_id: { type: 'id', ref: 'images' },
      wikidata_id: { type: 'string' },
      source_ids: sourceIds,
    },
  },
  memberships: {
    file: 'memberships.csv',
    key: ['membership_id'],
    columns: {
      membership_id: { type: 'id', required: true },
      person_id: { type: 'id', ref: 'people', required: true },
      artist_id: { type: 'id', ref: 'artists', required: true },
      role: { type: 'string' },
      start_year: { type: 'year' },
      end_year: { type: 'year' },
      is_founding: { type: 'bool' },
      notes: { type: 'text' },
      certainty,
      source_ids: sourceIds,
    },
  },
  songs: {
    file: 'songs.csv',
    key: ['song_id'],
    columns: {
      song_id: { type: 'id', required: true },
      title: { type: 'string', required: true },
      version_note: { type: 'string', hint: 'e.g. "2013 Remaster", "Single Version"' },
      artist_id: { type: 'id', ref: 'artists', required: true },
      year: { type: 'year', hint: 'original release year, from a source' },
      album: { type: 'string', hint: 'original album' },
      album_on_playlist: { type: 'string', hint: 'album as given in the Spotify export' },
      release_date_on_playlist: { type: 'string', hint: 'date as given in the Spotify export' },
      spotify_track_id: { type: 'string', unique: true },
      isrc: { type: 'string' },
      spotify_url: { type: 'url' },
      is_essential: { type: 'bool' },
      original_song_id: { type: 'id', ref: 'songs', hint: 'for covers: the original recording' },
      notes: { type: 'text' },
      source_ids: sourceIds,
    },
  },
  playlists: {
    file: 'playlists.csv',
    key: ['playlist_id'],
    columns: {
      playlist_id: { type: 'id', required: true },
      title: { type: 'string', required: true },
      description: { type: 'text' },
      spotify_url: { type: 'url' },
    },
  },
  playlist_tracks: {
    file: 'playlist_tracks.csv',
    key: ['playlist_id', 'song_id'],
    columns: {
      playlist_id: { type: 'id', ref: 'playlists', required: true },
      song_id: { type: 'id', ref: 'songs', required: true },
      position: { type: 'int' },
      added_at: { type: 'date' },
      status: { type: 'enum', values: ['active', 'removed'], required: true },
    },
  },
  credits: {
    file: 'credits.csv',
    key: ['credit_id'],
    columns: {
      credit_id: { type: 'id', required: true },
      song_id: { type: 'id', ref: 'songs', required: true },
      person_id: { type: 'id', ref: 'people', required: true },
      credit_type: {
        type: 'enum',
        values: ['songwriter', 'performer', 'guest_performer', 'producer', 'engineer'],
        required: true,
      },
      detail: { type: 'string', hint: 'e.g. "lead guitar"' },
      certainty,
      source_ids: sourceIds,
    },
  },
  relationships: {
    file: 'relationships.csv',
    key: ['relationship_id'],
    columns: {
      relationship_id: { type: 'id', required: true },
      from_kind: { type: 'enum', values: ['artist', 'person'], required: true },
      from_id: { type: 'id', required: true },
      to_kind: { type: 'enum', values: ['artist', 'person'], required: true },
      to_id: { type: 'id', required: true },
      relationship_type: { type: 'enum', values: RELATIONSHIP_TYPE_IDS, required: true },
      start_year: { type: 'year' },
      end_year: { type: 'year' },
      description: { type: 'text' },
      certainty,
      source_ids: sourceIds,
    },
  },
  facts: {
    file: 'facts.csv',
    key: ['fact_id'],
    columns: {
      fact_id: { type: 'id', required: true },
      artist_id: { type: 'id', ref: 'artists', required: true },
      text: { type: 'text', required: true },
      certainty,
      source_ids: sourceIds,
    },
  },
  sources: {
    file: 'sources.csv',
    key: ['source_id'],
    columns: {
      source_id: { type: 'id', required: true },
      title: { type: 'string', required: true },
      publisher: { type: 'string' },
      url: { type: 'url' },
      source_type: {
        type: 'enum',
        values: ['book', 'article', 'liner_notes', 'website', 'interview', 'database'],
      },
      accessed_date: { type: 'date' },
    },
  },
  images: {
    file: 'images.csv',
    key: ['image_id'],
    columns: {
      image_id: { type: 'id', required: true },
      file: { type: 'string', required: true, hint: 'path under public/images/' },
      alt_text: { type: 'text', required: true },
      creator: { type: 'string', required: true },
      license: { type: 'string', hint: 'optional; a warning is shown when blank' },
      license_url: { type: 'url' },
      source_url: { type: 'url', hint: 'optional; a warning is shown when blank' },
      year: { type: 'year' },
    },
  },
  timeline_events: {
    file: 'timeline_events.csv',
    key: ['event_id'],
    columns: {
      event_id: { type: 'id', required: true },
      year: { type: 'year', required: true },
      month: { type: 'int' },
      day: { type: 'int' },
      title: { type: 'string', required: true },
      description: { type: 'text' },
      artist_ids: { type: 'id', ref: 'artists', multi: true },
      certainty,
      source_ids: sourceIds,
    },
  },
} as const satisfies Record<string, TableSpec>;

export type TableName = keyof typeof SCHEMA;
export const TABLE_NAMES = Object.keys(SCHEMA) as TableName[];

/** Tables whose claims must cite a source unless marked uncertain. */
export const SOURCED_TABLES = [
  'memberships',
  'credits',
  'relationships',
  'facts',
  'timeline_events',
] as const satisfies readonly TableName[];

export function columnNames(table: TableName): string[] {
  return Object.keys(SCHEMA[table].columns);
}
