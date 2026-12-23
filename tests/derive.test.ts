/**
 * Edge derivation on a small hand-checked fixture. The people and bands are
 * invented so the expected edges can be worked out by hand.
 *
 *   Ann:  Alpha 1960–1965, Beta 1970–1975
 *   Bob:  Alpha 1960–1970, Gamma 1971–, plus a solo career (artist "bob")
 *   Cy:   Gamma 1971– (uncertain membership)
 *   Dee:  no band at all
 *   Eve:  Beta 1970–1975 (same band as Ann)
 */
import { describe, expect, it } from 'vitest';
import type { Row, Tables } from '../src/data/types.ts';
import { row } from './helpers/rows.ts';
import { aggregateLinks, edgeKey } from '../src/data/derive/aggregate.ts';
import { artistsOf, buildLookup, deriveLinks } from '../src/data/derive/links.ts';

function fixture(): Tables {
  const artist = (artist_id: string, artist_type: 'band' | 'solo' = 'band') =>
    row('artists', { artist_id, name: artist_id[0]!.toUpperCase() + artist_id.slice(1), artist_type, profile_status: 'complete' });
  const person = (person_id: string, solo_artist_id: string | null = null) =>
    row('people', { person_id, name: person_id[0]!.toUpperCase() + person_id.slice(1), solo_artist_id });
  let n = 0;
  const member = (person_id: string, artist_id: string, start_year: number | null, end_year: number | null, extra: Partial<Row<'memberships'>> = {}) =>
    row('memberships', { membership_id: `m${++n}`, person_id, artist_id, start_year, end_year, source_ids: ['s1'], ...extra });
  const song = (song_id: string, artist_id: string, year: number | null, extra: Partial<Row<'songs'>> = {}) =>
    row('songs', { song_id, title: song_id, artist_id, year, source_ids: ['s1'], ...extra });
  const credit = (credit_id: string, song_id: string, person_id: string, credit_type: Row<'credits'>['credit_type'], extra: Partial<Row<'credits'>> = {}) =>
    row('credits', { credit_id, song_id, person_id, credit_type, source_ids: ['s2'], ...extra });
  const rel = (relationship_id: string, values: Partial<Row<'relationships'>>) =>
    row('relationships', { relationship_id, source_ids: ['s3'], ...values });

  return {
    categories: [],
    sources: [],
    images: [],
    playlists: [],
    playlist_tracks: [],
    facts: [],
    timeline_events: [],
    artists: [artist('alpha'), artist('beta'), artist('gamma'), artist('delta'), artist('bob', 'solo'), artist('loner')],
    people: [person('ann'), person('bob', 'bob'), person('cy'), person('dee'), person('eve')],
    memberships: [
      member('ann', 'alpha', 1960, 1965),
      member('ann', 'beta', 1970, 1975),
      member('bob', 'alpha', 1960, 1970),
      member('bob', 'gamma', 1971, null),
      member('cy', 'gamma', 1971, null, { certainty: 'uncertain' }),
      member('eve', 'beta', 1970, 1975),
    ],
    songs: [
      song('delta-1972', 'delta', 1972),
      song('delta-1980', 'delta', 1980),
      song('delta-1990', 'delta', 1990),
      song('beta-1972', 'beta', 1972),
      song('gamma-cover', 'gamma', 1975, { original_song_id: 'delta-1972' }),
      song('delta-self-cover', 'delta', 1985, { original_song_id: 'delta-1972' }),
    ],
    credits: [
      credit('c1', 'delta-1972', 'ann', 'performer', { detail: 'guitar' }), // Ann in Beta in 1972 → beta > delta
      credit('c2', 'delta-1980', 'ann', 'guest_performer'), // no band in 1980 → alpha & beta, inferred
      credit('c3', 'beta-1972', 'eve', 'performer'), // Eve is in Beta: in-house, no link
      credit('c4', 'delta-1972', 'ann', 'songwriter'), // songwriting is its own type
      credit('c5', 'delta-1990', 'dee', 'producer'), // Dee has no band: no link
      credit('c6', 'delta-1972', 'bob', 'engineer'), // Bob in Gamma 1972 (+ solo) → gamma & bob > delta
      credit('c7', 'delta-1972', 'eve', 'producer'), // second piece of evidence for beta > delta
    ],
    relationships: [
      rel('r1', { from_kind: 'artist', from_id: 'gamma', to_kind: 'artist', to_id: 'alpha', relationship_type: 'toured_with' }),
      rel('r2', { from_kind: 'artist', from_id: 'delta', to_kind: 'artist', to_id: 'alpha', relationship_type: 'influence' }),
      rel('r3', { from_kind: 'artist', from_id: 'alpha', to_kind: 'artist', to_id: 'delta', relationship_type: 'influence' }),
      rel('r4', { from_kind: 'person', from_id: 'ann', to_kind: 'person', to_id: 'eve', relationship_type: 'family', start_year: 1972 }), // both in Beta: self-pair
      rel('r5', { from_kind: 'person', from_id: 'ann', to_kind: 'person', to_id: 'cy', relationship_type: 'married', start_year: 1972 }), // beta–gamma
      rel('r6', { from_kind: 'person', from_id: 'bob', to_kind: 'artist', to_id: 'delta', relationship_type: 'collaboration', start_year: 1965 }), // alpha & bob – delta
      rel('r7', { from_kind: 'person', from_id: 'dee', to_kind: 'artist', to_id: 'delta', relationship_type: 'collaboration' }), // Dee: nothing
      rel('r8', { from_kind: 'artist', from_id: 'gamma', to_kind: 'artist', to_id: 'delta', relationship_type: 'opened_for', certainty: 'uncertain', source_ids: [] }),
      rel('r9', { from_kind: 'artist', from_id: 'gamma', to_kind: 'artist', to_id: 'delta', relationship_type: 'opened_for', certainty: 'confirmed' }),
    ],
  };
}

const edges = () => aggregateLinks(deriveLinks(fixture()));
const byId = () => new Map(edges().map((e) => [e.id, e]));

describe('artistsOf', () => {
  const lookup = buildLookup(fixture());
  const ids = (person: string, year?: number) => artistsOf(lookup, person, year ?? null).affiliations.map((a) => a.artist_id);

  it('lists every band plus the solo career when no year is given', () => {
    expect(ids('bob')).toEqual(['alpha', 'gamma', 'bob']);
  });

  it('keeps only bands active in the given year', () => {
    expect(ids('ann', 1962)).toEqual(['alpha']);
    expect(ids('ann', 1972)).toEqual(['beta']);
    expect(ids('bob', 1972)).toEqual(['gamma', 'bob']);
  });

  it('falls back to every band, flagged as inferred, only when nothing was active', () => {
    expect(artistsOf(lookup, 'ann', 1980)).toMatchObject({ inferred: true });
    expect(ids('ann', 1980)).toEqual(['alpha', 'beta']);
    // A solo career counts as active, so Bob in 1950 is just "bob", not inferred.
    expect(artistsOf(lookup, 'bob', 1950)).toMatchObject({ inferred: false });
    expect(ids('bob', 1950)).toEqual(['bob']);
  });
});

describe('deriveLinks + aggregateLinks', () => {
  it('produces exactly the hand-checked set of edges', () => {
    expect(edges().map((e) => `${e.id} w${e.weight}`)).toEqual([
      'collaboration:alpha|delta w1',
      'collaboration:bob|delta w1',
      'covered:gamma>delta w1',
      'influence:alpha>delta w1',
      'influence:delta>alpha w1',
      'married:beta|gamma w1',
      'opened_for:gamma>delta w2',
      'recording_credit:alpha>delta w1',
      'recording_credit:beta>delta w3',
      'recording_credit:bob>delta w1',
      'recording_credit:gamma>delta w1',
      'shared_member:alpha|beta w1',
      'shared_member:alpha|bob w1',
      'shared_member:alpha|gamma w1',
      'shared_member:bob|gamma w1',
      'songwriting:beta>delta w1',
      'toured_with:alpha|gamma w1',
    ]);
  });

  it('orders undirected pairs by id and keeps the direction of directed ones', () => {
    const e = byId();
    expect(e.get('toured_with:alpha|gamma')).toMatchObject({ source: 'alpha', target: 'gamma', directed: false }); // entered as gamma → alpha
    expect(e.get('influence:alpha>delta')!.directed).toBe(true);
    expect(e.get('influence:delta>alpha')!.directed).toBe(true); // A→B and B→A stay separate
    expect(edgeKey('shared_member', 'zeta', 'alpha', false)).toBe('shared_member:alpha|zeta');
  });

  it('derives shared members, including a solo career', () => {
    const e = byId().get('shared_member:alpha|bob')!;
    expect(e.evidence[0]!.summary).toBe('Bob: Alpha (1960–1970) and Bob (solo).');
    expect(byId().get('shared_member:alpha|beta')!.evidence[0]).toMatchObject({
      kind: 'membership',
      person_ids: ['ann'],
      source_ids: ['s1'],
      year: 1960,
    });
  });

  it('uses the band a credited person was in at the time of the recording', () => {
    const e = byId();
    // Ann was in Beta in 1972, so her 1972 credit links Beta, not Alpha.
    const beta = e.get('recording_credit:beta>delta')!;
    expect(beta.evidence.map((x) => x.credit_id)).toEqual(['c1', 'c7', 'c2']);
    expect(beta.evidence[0]!.summary).toBe('Ann (then of Beta) played on “delta-1972” by Delta (1972), guitar.');
    expect(beta.evidence[0]!.source_ids).toEqual(['s2', 's1']); // the credit's and the membership's sources
    // In 1980 Ann had no band, so both of hers are used and flagged.
    const alpha = e.get('recording_credit:alpha>delta')!;
    expect(alpha.evidence[0]).toMatchObject({ credit_id: 'c2', year_inferred: true });
    expect(alpha.evidence[0]!.summary).toContain('Ann (formerly of Alpha) guested on');
  });

  it('skips in-house credits and people with no band', () => {
    const credits = edges().flatMap((e) => e.evidence.map((x) => x.credit_id)).filter(Boolean);
    expect(credits).not.toContain('c3'); // Eve on her own band's song
    expect(credits).not.toContain('c5'); // Dee has no band
  });

  it('counts engineer credits and solo careers as recording links', () => {
    expect(byId().get('recording_credit:gamma>delta')!.evidence[0]!.credit_id).toBe('c6');
    expect(byId().get('recording_credit:bob>delta')!.evidence[0]!.summary).toBe('Bob engineered “delta-1972” by Delta (1972).');
  });

  it('keeps songwriting separate from recording credits', () => {
    expect(byId().get('songwriting:beta>delta')!.evidence[0]!.credit_id).toBe('c4');
  });

  it('derives covers from original_song_id and ignores an artist covering itself', () => {
    const e = byId().get('covered:gamma>delta')!;
    expect(e.evidence[0]).toMatchObject({ kind: 'cover', song_id: 'gamma-cover' });
    expect(e.evidence[0]!.summary).toBe('Gamma recorded “gamma-cover” (1975), first recorded by Delta (1972).');
    expect([...byId().keys()].some((k) => k.startsWith('covered:delta'))).toBe(false);
  });

  it('lifts person relationships to their artists and drops self-pairs', () => {
    const e = byId();
    expect(e.get('married:beta|gamma')!.evidence[0]!.via).toEqual(['Ann (then of Beta)', 'Cy (then of Gamma)']);
    expect([...e.keys()].some((k) => k.startsWith('family:'))).toBe(false); // Ann and Eve are both in Beta
    // Bob in 1965: Alpha (active) plus his solo career.
    expect(e.get('collaboration:alpha|delta')!.evidence[0]!.via).toEqual(['Bob (then of Alpha)']);
    expect(e.has('collaboration:bob|delta')).toBe(true);
    // Dee has no artist, so her relationship has no network edge.
    expect(edges().some((x) => x.evidence.some((ev) => ev.relationship_id === 'r7'))).toBe(false);
  });

  it('carries certainty through: an edge is uncertain only if all its evidence is', () => {
    const e = byId();
    expect(e.get('opened_for:gamma>delta')).toMatchObject({ weight: 2, certainty: 'confirmed' });
    expect(e.get('shared_member:alpha|gamma')!.certainty).toBe('confirmed'); // Bob, confirmed
    expect(e.get('shared_member:bob|gamma')!.certainty).toBe('confirmed');
    const only = aggregateLinks(deriveLinks({ ...fixture(), relationships: [fixture().relationships[7]!] }));
    expect(only.find((x) => x.type === 'opened_for')!.certainty).toBe('uncertain');
  });

  it('uses the weakest membership in a shared-member chain', () => {
    const t = fixture();
    t.memberships.push(row('memberships', { membership_id: 'm99', person_id: 'cy', artist_id: 'delta', start_year: 1980, end_year: 1985, source_ids: ['s1'] }));
    const e = aggregateLinks(deriveLinks(t)).find((x) => x.id === 'shared_member:delta|gamma')!;
    expect(e.certainty).toBe('uncertain'); // Cy's Gamma membership is uncertain
  });

  it('links the artists of two people who had the same partner as romantic', () => {
    const t = fixture();
    // Dee (no band) dated Bob in 1965 and married Cy in 1975.
    t.relationships.push(
      row('relationships', { relationship_id: 'p1', from_kind: 'person', from_id: 'bob', to_kind: 'person', to_id: 'dee', relationship_type: 'romantic', start_year: 1965, end_year: 1966, source_ids: ['s4'] }),
      row('relationships', { relationship_id: 'p2', from_kind: 'person', from_id: 'dee', to_kind: 'person', to_id: 'cy', relationship_type: 'married', start_year: 1975, source_ids: ['s5'], certainty: 'reported' }),
    );
    const e = new Map(aggregateLinks(deriveLinks(t)).map((x) => [x.id, x]));
    // Bob in 1965: Alpha + solo; Cy in 1975: Gamma.
    expect(e.has('romantic:alpha|gamma')).toBe(true);
    expect(e.has('romantic:bob|gamma')).toBe(true);
    const ev = e.get('romantic:alpha|gamma')!.evidence[0]!;
    expect(ev).toMatchObject({
      kind: 'shared_partner',
      certainty: 'reported',
      source_ids: ['s4', 's5'],
      year: 1965,
      person_ids: ['bob', 'cy', 'dee'],
      relationship_ids: ['p1', 'p2'],
      via: ['Bob (then of Alpha)', 'Cy (then of Gamma)'],
    });
    expect(ev.summary).toBe('Dee was the partner of both Bob (together 1965–1966) and Cy (married 1975–).');
    // Ann (Beta) married Cy in 1972: Ann and Dee share Cy, but Dee has no artist.
    expect([...e.keys()].filter((k) => k.startsWith('romantic:'))).toEqual(['romantic:alpha|gamma', 'romantic:bob|gamma']);
  });

  it('records the earliest year on each edge', () => {
    expect(byId().get('recording_credit:beta>delta')!.year).toBe(1972);
    expect(byId().get('toured_with:alpha|gamma')!.year).toBeNull();
  });
});
