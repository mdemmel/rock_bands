/**
 * Timeline events. Most come straight from data that already exists, so
 * nothing is entered twice:
 *
 * - formed / ended: an artist's active_start and active_end
 * - lineup:         members joining, rejoining and leaving (memberships)
 * - release:        songs with a sourced release year (songs)
 * - milestone:      hand-entered events (timeline_events.csv): landmark
 *                   albums, concerts, tragedies, honours…
 *
 * Each derived event keeps the certainty and sources of the row it comes from.
 * Stubs are left out: they have no sourced years yet.
 */
import { weakest } from './derive/links.ts';
import type { Certainty } from './schema.ts';
import type { Artist, Membership, Tables } from './types.ts';

export type EventKind = 'formed' | 'lineup' | 'release' | 'milestone' | 'ended';

export const EVENT_KINDS: Record<EventKind, { label: string; description: string }> = {
  formed: { label: 'Beginnings', description: 'Bands forming and careers starting' },
  lineup: { label: 'Lineup changes', description: 'Members joining, rejoining and leaving' },
  release: { label: 'Song releases', description: 'Songs in the guide, by year of first release' },
  milestone: { label: 'Milestones', description: 'Landmark albums, concerts, honours and tragedies' },
  ended: { label: 'Endings', description: 'An artist’s final year of activity' },
};
export const EVENT_KIND_IDS = Object.keys(EVENT_KINDS) as EventKind[];

export interface TimelineItem {
  id: string;
  kind: EventKind;
  year: number;
  month: number | null;
  day: number | null;
  title: string;
  description: string | null;
  artistIds: string[];
  certainty: Certainty;
  sourceIds: string[];
}

const KIND_ORDER: Record<EventKind, number> = { formed: 0, lineup: 1, release: 2, milestone: 3, ended: 4 };

export function compareEvents(a: TimelineItem, b: TimelineItem): number {
  return (
    a.year - b.year ||
    (a.month ?? 13) - (b.month ?? 13) ||
    (a.day ?? 32) - (b.day ?? 32) ||
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
    a.title.localeCompare(b.title)
  );
}

export function buildTimeline(tables: Tables): TimelineItem[] {
  const artists = new Map(tables.artists.map((a) => [a.artist_id, a]));
  const people = new Map(tables.people.map((p) => [p.person_id, p]));
  const included = (a: Artist | undefined): a is Artist => Boolean(a && a.profile_status !== 'stub');
  const items: TimelineItem[] = [];

  for (const a of tables.artists) {
    if (!included(a)) continue;
    if (a.active_start) {
      const place = a.origin_city ? ` in ${a.origin_city}` : '';
      items.push({
        id: `formed:${a.artist_id}`,
        kind: 'formed',
        year: a.active_start,
        month: null,
        day: null,
        title: a.artist_type === 'solo' ? `${a.name}’s career begins` : `${a.name} form${place}`,
        description: null,
        artistIds: [a.artist_id],
        certainty: 'confirmed',
        sourceIds: a.source_ids.slice(0, 1), // the artist's main article comes first
      });
    }
    if (a.active_end) {
      items.push({
        id: `ended:${a.artist_id}`,
        kind: 'ended',
        year: a.active_end,
        month: null,
        day: null,
        title: a.artist_type === 'solo' ? `${a.name}’s final active year` : `Final year of ${a.name}`,
        description: a.active_start ? `Active ${a.active_start}–${a.active_end}.` : null,
        artistIds: [a.artist_id],
        certainty: 'confirmed',
        sourceIds: a.source_ids.slice(0, 1), // the artist's main article comes first
      });
    }
  }

  // Lineup changes, from each person's stints in each artist. Changes to one
  // artist in one year are grouped, so a breakup or reunion is one event.
  type Change = { verb: 'joins' | 'rejoins' | 'leaves'; m: Membership; name: string };
  const changes = new Map<string, Change[]>();
  const addChange = (artistId: string, year: number, change: Change) => {
    const key = `${artistId}|${year}|${change.verb}`;
    changes.set(key, [...(changes.get(key) ?? []), change]);
  };
  const stints = new Map<string, Membership[]>();
  for (const m of tables.memberships) {
    const key = `${m.person_id}|${m.artist_id}`;
    stints.set(key, [...(stints.get(key) ?? []), m]);
  }
  for (const list of stints.values()) {
    list.sort((x, y) => (x.start_year ?? 0) - (y.start_year ?? 0));
    list.forEach((m, i) => {
      const artist = artists.get(m.artist_id);
      const person = people.get(m.person_id);
      if (!included(artist) || !person || artist.artist_type === 'solo') return;
      if (m.start_year && (i > 0 || !m.is_founding)) {
        addChange(artist.artist_id, m.start_year, { verb: i > 0 ? 'rejoins' : 'joins', m, name: person.name });
      }
      // A departure, unless: the artist ended that year; the person died that
      // year (milestones cover deaths); the next stint starts at once; or the
      // stint began that same year (a one-year stint is just its "rejoins").
      const next = list[i + 1];
      const leaves =
        m.end_year &&
        m.end_year !== m.start_year &&
        (artist.active_end === null || m.end_year < artist.active_end) &&
        person.death_year !== m.end_year &&
        !(next?.start_year && next.start_year <= m.end_year);
      if (leaves) addChange(artist.artist_id, m.end_year!, { verb: 'leaves', m, name: person.name });
    });
  }
  for (const [key, group] of changes) {
    const [artistId, year, verb] = key.split('|') as [string, string, Change['verb']];
    const artist = artists.get(artistId)!;
    group.sort((x, y) => x.name.localeCompare(y.name));
    const single = group.length === 1;
    const plural = { joins: 'join', rejoins: 'rejoin', leaves: 'leave' }[verb];
    items.push({
      id: `lineup:${key}`,
      kind: 'lineup',
      year: Number(year),
      month: null,
      day: null,
      title: `${listNames(group.map((c) => c.name))} ${single ? verb : plural} ${artist.name}`,
      description: single && verb !== 'leaves' && group[0]!.m.role ? `${capitalise(group[0]!.m.role)}.` : null,
      artistIds: [artistId],
      certainty: weakest(...group.map((c) => c.m.certainty)),
      sourceIds: [...new Set(group.flatMap((c) => c.m.source_ids))],
    });
  }

  for (const s of tables.songs) {
    const artist = artists.get(s.artist_id);
    if (!s.year || !included(artist)) continue;
    const original = s.original_song_id ? tables.songs.find((o) => o.song_id === s.original_song_id) : undefined;
    const originalArtist = original ? artists.get(original.artist_id) : undefined;
    items.push({
      id: `release:${s.song_id}`,
      kind: 'release',
      year: s.year,
      month: null,
      day: null,
      title: original ? `${artist.name} cover “${s.title}”` : `“${s.title}”`,
      description: [
        s.album ? `From ${s.album}.` : null,
        originalArtist ? `First recorded by ${originalArtist.name}${original?.year ? ` (${original.year})` : ''}.` : null,
      ]
        .filter(Boolean)
        .join(' ') || null,
      artistIds: [artist.artist_id],
      certainty: 'confirmed',
      sourceIds: s.source_ids,
    });
  }

  for (const e of tables.timeline_events) {
    items.push({
      id: `event:${e.event_id}`,
      kind: 'milestone',
      year: e.year,
      month: e.month,
      day: e.day,
      title: e.title,
      description: e.description,
      artistIds: e.artist_ids,
      certainty: e.certainty,
      sourceIds: e.source_ids,
    });
  }

  return items.sort(compareEvents);
}

/** "A", "A and B", "A, B and C", "A, B and 3 others". */
function listNames(names: string[]): string {
  if (names.length <= 3) return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
  return `${names.slice(0, 2).join(', ')} and ${names.length - 2} others`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "20 October", "October", or "" when only the year is known. */
export function formatDay(month: number | null, day: number | null): string {
  if (!month) return '';
  return day ? `${day} ${MONTHS[month - 1]}` : MONTHS[month - 1]!;
}
