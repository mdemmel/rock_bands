/**
 * Every kind of artist-to-artist link in the network: the four derived from
 * people and songs, plus the hand-entered relationship types.
 *
 * Direction is a property of the type. For directed types an edge reads
 * source → target (e.g. songwriting: the writer's artist → the performer).
 */
import { RELATIONSHIP_TYPES, type RelationshipType } from './relationshipTypes.ts';

export interface LinkTypeSpec {
  label: string;
  directed: boolean;
  /** True when the link is computed rather than entered in relationships.csv. */
  derived: boolean;
  /** How to read a directed edge: "<source> {verb} <target>". */
  verb?: string;
  /** One short line saying what the connection means. */
  description: string;
}

export const DERIVED_LINK_TYPES = {
  shared_member: {
    label: 'Shared member',
    directed: false,
    derived: true,
    description: 'The same musician was a member of both.',
  },
  recording_credit: {
    label: 'Recording credit',
    directed: true,
    derived: true,
    verb: 'has a member credited on a recording by',
    description: 'A member of one played on, produced or engineered a recording by the other.',
  },
  songwriting: {
    label: 'Songwriting',
    directed: true,
    derived: true,
    verb: 'has a member who wrote a song recorded by',
    description: 'A member of one wrote or co-wrote a song the other recorded.',
  },
  covered: {
    label: 'Cover version',
    directed: true,
    derived: true,
    verb: 'covered',
    description: 'One artist recorded a song first recorded by the other.',
  },
} as const satisfies Record<string, LinkTypeSpec>;

export type DerivedLinkType = keyof typeof DERIVED_LINK_TYPES;
export type LinkType = DerivedLinkType | RelationshipType;

// Derived types come first: they are the backbone of the network and lead every list.
// They also win over a hand-entered type of the same name ("covered"), whose
// rows are turned into the derived kind anyway.
export const LINK_TYPES: Record<LinkType, LinkTypeSpec> = {
  ...DERIVED_LINK_TYPES,
  ...Object.fromEntries(
    Object.entries(RELATIONSHIP_TYPES)
      .filter(([id]) => !(id in DERIVED_LINK_TYPES))
      .map(([id, spec]) => [
        id,
        { label: spec.label, directed: spec.directed, derived: false, description: spec.description, verb: 'verb' in spec ? spec.verb : undefined },
      ]),
  ),
} as Record<LinkType, LinkTypeSpec>;

export const LINK_TYPE_IDS = Object.keys(LINK_TYPES) as LinkType[];
