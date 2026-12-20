import { describe, expect, it } from 'vitest';
import { buildTimeline, compareEvents, formatDay } from '../src/data/timeline';
import { explorerDataset } from './helpers/explorerFixture.ts';
import { row } from './helpers/rows.ts';

const summary = (tables = explorerDataset().tables) => buildTimeline(tables).map((i) => `${i.year} ${i.kind}: ${i.title}`);

describe('buildTimeline', () => {
  it('derives beginnings, endings, lineup changes and releases, in date order, skipping stubs', () => {
    expect(summary()).toEqual([
      '1964 formed: Joni Mitchell’s career begins',
      '1964 formed: The Byrds form in Los Angeles',
      '1966 formed: Cream form',
      '1966 release: “Eight Miles High”',
      '1967 lineup: David Crosby leaves The Byrds',
      '1968 formed: Crosby, Stills, Nash & Young form',
      '1968 release: “White Room”',
      '1968 ended: Final year of Cream',
      '1970 release: “Woodstock”',
      '1970 release: Crosby, Stills, Nash & Young cover “Woodstock”',
      '1973 ended: Final year of The Byrds',
      '2015 ended: Final year of Crosby, Stills, Nash & Young',
    ]);
  });

  it('keeps sources and certainty, and explains covers', () => {
    const items = buildTimeline(explorerDataset().tables);
    const cover = items.find((i) => i.id === 'release:woodstock-crosby-stills-nash-young')!;
    expect(cover.description).toBe('From Déjà Vu. First recorded by Joni Mitchell (1970).');
    const left = items.find((i) => i.kind === 'lineup')!;
    expect(left).toMatchObject({ sourceIds: ['src-a'], certainty: 'confirmed', artistIds: ['byrds'] });
    expect(items.find((i) => i.id === 'formed:byrds')!.sourceIds).toEqual(['src-a']);
  });

  it('groups changes to one artist in one year, and treats later stints as rejoining', () => {
    const tables = explorerDataset().tables;
    const m = (id: string, person: string, start: number, end: number | null, founding = false) =>
      row('memberships', { membership_id: id, person_id: person, artist_id: 'byrds', start_year: start, end_year: end, is_founding: founding, certainty: id === 'x2' ? 'uncertain' : 'confirmed' });
    tables.people.push(row('people', { person_id: 'gene-clark', name: 'Gene Clark' }), row('people', { person_id: 'chris-hillman', name: 'Chris Hillman' }));
    tables.memberships.push(
      m('x1', 'gene-clark', 1964, 1966, true),
      m('x2', 'chris-hillman', 1964, 1967, true),
      m('x3', 'gene-clark', 1967, 1967), // a one-year return: only "rejoins"
      m('x4', 'chris-hillman', 1969, null),
    );
    const lineup = buildTimeline(tables).filter((i) => i.kind === 'lineup');
    expect(lineup.map((i) => `${i.year}: ${i.title}`)).toEqual([
      '1966: Gene Clark leaves The Byrds',
      '1967: Chris Hillman and David Crosby leave The Byrds',
      '1967: Gene Clark rejoins The Byrds',
      '1969: Chris Hillman rejoins The Byrds',
    ]);
    expect(lineup[1]!.certainty).toBe('uncertain'); // the weakest of the group
  });

  it('includes hand-entered milestones with their dates', () => {
    const tables = explorerDataset().tables;
    tables.timeline_events.push(
      row('timeline_events', { event_id: 'e1', year: 1969, month: 8, day: 16, title: 'Woodstock', artist_ids: ['crosby-stills-nash-young'], source_ids: ['src-a'] }),
      row('timeline_events', { event_id: 'e2', year: 1969, month: 8, title: 'Earlier in August', artist_ids: ['byrds'], source_ids: ['src-a'] }),
    );
    const milestones = buildTimeline(tables).filter((i) => i.kind === 'milestone');
    expect(milestones.map((i) => i.title)).toEqual(['Woodstock', 'Earlier in August']);
  });
});

describe('helpers', () => {
  it('sorts by year, month, day, then kind', () => {
    const e = (year: number, month: number | null, day: number | null, kind: 'formed' | 'ended' | 'milestone') =>
      ({ id: '', kind, year, month, day, title: '', description: null, artistIds: [], certainty: 'confirmed' as const, sourceIds: [] });
    const sorted = [e(1970, null, null, 'ended'), e(1970, 3, null, 'milestone'), e(1970, 3, 2, 'milestone'), e(1970, null, null, 'formed')].sort(compareEvents);
    expect(sorted.map((x) => `${x.month ?? '-'}/${x.day ?? '-'}/${x.kind}`)).toEqual(['3/2/milestone', '3/-/milestone', '-/-/formed', '-/-/ended']);
  });

  it('formats a day and month', () => {
    expect(formatDay(10, 20)).toBe('20 October');
    expect(formatDay(10, null)).toBe('October');
    expect(formatDay(null, null)).toBe('');
  });
});
