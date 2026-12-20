/**
 * Row types for the generated dataset, derived from SCHEMA so that adding a
 * column in schema.ts adds it here automatically.
 *
 * In the JSON the app receives: empty cells are `null`, years and ints are
 * numbers, bools are booleans, `multi` columns are string arrays (empty when
 * blank) and blank `certainty` becomes "confirmed".
 */
import type { SCHEMA, TableName, Certainty } from './schema.ts';
import type { NetworkEdge } from './derive/aggregate.ts';

type BaseValue<C> = C extends { type: 'year' | 'int' }
  ? number
  : C extends { type: 'bool' }
    ? boolean
    : C extends { type: 'enum'; values: readonly (infer V)[] }
      ? V
      : string;

type CellValue<Name, C> = C extends { multi: true }
  ? string[]
  : Name extends 'certainty'
    ? Certainty
    : C extends { required: true }
      ? BaseValue<C>
      : BaseValue<C> | null;

export type Row<T extends TableName> = {
  -readonly [K in keyof (typeof SCHEMA)[T]['columns']]: CellValue<
    K,
    (typeof SCHEMA)[T]['columns'][K]
  >;
};

export type Tables = { [T in TableName]: Row<T>[] };

export type Category = Row<'categories'>;
export type Artist = Row<'artists'>;
export type Person = Row<'people'>;
export type Membership = Row<'memberships'>;
export type Song = Row<'songs'>;
export type Playlist = Row<'playlists'>;
export type PlaylistTrack = Row<'playlist_tracks'>;
export type Credit = Row<'credits'>;
export type Relationship = Row<'relationships'>;
export type Fact = Row<'facts'>;
export type Source = Row<'sources'>;
export type Image = Row<'images'>;
export type TimelineEvent = Row<'timeline_events'>;

/** Shape of src/generated/dataset.json. */
export interface Dataset {
  tables: Tables;
  /** Artist-to-artist network edges derived at build time (see derive/). */
  edges: NetworkEdge[];
}
