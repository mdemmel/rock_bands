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
}

export const DERIVED_LINK_TYPES = {
  shared_member: { label: 'Shared member', directed: false, derived: true },
  recording_credit: {
    label: 'Recording credit',
    directed: true,
    derived: true,
    verb: 'has a member credited on a recording by',
  },
  songwriting: {
    label: 'Songwriting',
    directed: true,
    derived: true,
    verb: 'has a member who wrote a song recorded by',
  },
  covered: { label: 'Cover version', directed: true, derived: true, verb: 'covered' },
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
      .map(([id, spec]) => [id, { label: spec.label, directed: spec.directed, derived: false }]),
  ),
} as Record<LinkType, LinkTypeSpec>;

export const LINK_TYPE_IDS = Object.keys(LINK_TYPES) as LinkType[];
