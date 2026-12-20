import { SCHEMA, columnNames, type TableName } from '../../src/data/schema.ts';
import type { Row, Tables } from '../../src/data/types.ts';

/** A row with every column defaulted (null, [] or "confirmed"), then overridden. */
export function row<T extends TableName>(table: T, values: Partial<Row<T>>): Row<T> {
  const columns = SCHEMA[table].columns as Record<string, { multi?: boolean }>;
  const base = Object.fromEntries(
    columnNames(table).map((c) => [c, columns[c]!.multi ? [] : c === 'certainty' ? 'confirmed' : null]),
  );
  return { ...base, ...values } as Row<T>;
}

export function emptyTables(): Tables {
  return {
    categories: [],
    artists: [],
    people: [],
    memberships: [],
    songs: [],
    playlists: [],
    playlist_tracks: [],
    credits: [],
    relationships: [],
    facts: [],
    sources: [],
    images: [],
    timeline_events: [],
  };
}
