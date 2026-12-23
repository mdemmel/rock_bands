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
  /** One short line saying what the connection means. */
  description: string;
  /** For directed types, how to read a link: "<from> {verb} <to>". */
  verb?: string;
}

export const RELATIONSHIP_TYPES = {
  influence: {
    label: 'Influence',
    directed: true,
    endpoints: ['artist', 'person'],
    description: 'One artist is documented as a direct influence on the other.',
    verb: 'influenced',
  },
  toured_with: {
    label: 'Toured together',
    directed: false,
    endpoints: ['artist'],
    description: 'They shared a tour or a bill as co-headliners.',
  },
  covered: {
    label: 'Covered',
    directed: true,
    endpoints: ['artist'],
    description: 'One artist recorded a song first recorded by the other.',
    verb: 'covered',
  },
  opened_for: {
    label: 'Opened for',
    directed: true,
    endpoints: ['artist'],
    description: 'One artist played as the opening act for the other.',
    verb: 'opened for',
  },
  answer_song: {
    label: 'Answer song',
    directed: true,
    endpoints: ['artist', 'person'],
    description: 'A song written as a reply to one of the other artist’s songs.',
    verb: 'answered a song by',
  },
  family: { label: 'Family', directed: false, endpoints: ['person'], description: 'Members of the two artists are related.' },
  married: { label: 'Married', directed: false, endpoints: ['person'], description: 'Members of the two artists were married to each other.' },
  romantic: {
    label: 'Romantic partners',
    directed: false,
    endpoints: ['person'],
    description: 'Members of the two artists were a couple without marrying, or each had a relationship with the same person.',
  },
  friendship: {
    label: 'Friendship',
    directed: false,
    endpoints: ['person'],
    description: 'Members of the two artists were documented close friends.',
  },
  rivalry: {
    label: 'Rivalry',
    directed: false,
    endpoints: ['person', 'artist'],
    description: 'A public feud or competition between the two.',
  },
  collaboration: {
    label: 'Collaboration',
    directed: false,
    endpoints: ['person', 'artist'],
    description: 'They worked together outside a shared band: producing, guesting, writing or performing.',
  },
} as const satisfies Record<string, RelationshipTypeSpec>;

export type RelationshipType = keyof typeof RELATIONSHIP_TYPES;

export const RELATIONSHIP_TYPE_IDS = Object.keys(RELATIONSHIP_TYPES) as RelationshipType[];
