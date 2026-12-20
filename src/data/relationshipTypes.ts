/**
 * Relationship types that can be entered by hand in relationships.csv.
 *
 * Direction is a property of the type, not of individual rows: for a directed
 * type the row reads "from → to" (e.g. Lynyrd Skynyrd → Neil Young for an
 * answer song). `endpoints` says which kinds of record each end may be.
 *
 * Types that are *derived* from other tables (shared members, recording
 * credits, songwriting, covers via songs.original_song_id) are added in M2.
 */
export type Endpoint = 'artist' | 'person';

export interface RelationshipTypeSpec {
  label: string;
  directed: boolean;
  /** Allowed kinds for the `from` and `to` ends. */
  endpoints: readonly Endpoint[];
}

export const RELATIONSHIP_TYPES = {
  influence: { label: 'Influence', directed: true, endpoints: ['artist', 'person'] },
  toured_with: { label: 'Toured together', directed: false, endpoints: ['artist'] },
  covered: { label: 'Covered', directed: true, endpoints: ['artist'] },
  opened_for: { label: 'Opened for', directed: true, endpoints: ['artist'] },
  answer_song: { label: 'Answer song', directed: true, endpoints: ['artist', 'person'] },
  family: { label: 'Family', directed: false, endpoints: ['person'] },
  married: { label: 'Married', directed: false, endpoints: ['person'] },
  romantic: { label: 'Romantic partners', directed: false, endpoints: ['person'] },
  friendship: { label: 'Friendship', directed: false, endpoints: ['person'] },
  rivalry: { label: 'Rivalry', directed: false, endpoints: ['person', 'artist'] },
  collaboration: { label: 'Collaboration', directed: false, endpoints: ['person', 'artist'] },
} as const satisfies Record<string, RelationshipTypeSpec>;

export type RelationshipType = keyof typeof RELATIONSHIP_TYPES;

export const RELATIONSHIP_TYPE_IDS = Object.keys(RELATIONSHIP_TYPES) as RelationshipType[];
