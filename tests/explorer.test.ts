import { describe, expect, it } from 'vitest';
import { EMPTY_FILTERS, filterArtists, filterOptions, matchScore, normalize, searchAll, type ArtistFilters } from '../src/data/search.ts';
import { explorerIndex } from './helpers/explorerFixture.ts';

const index = explorerIndex();
const ids = (filters: Partial<ArtistFilters>) => filterArtists(index, { ...EMPTY_FILTERS, ...filters }).map((r) => r.artist.artist_id);

describe('normalize and matchScore', () => {
  it('ignores case, accents, punctuation, "&" and a leading "The"', () => {
    expect(normalize('The Byrds')).toBe('byrds');
    expect(normalize('Blue Öyster Cult')).toBe('blue oyster cult');
    expect(normalize('Crosby, Stills, Nash & Young')).toBe('crosby stills nash and young');
    expect(normalize("(Don't Fear) The Reaper")).toBe('dont fear the reaper');
  });

  it('ranks exact > prefix > word start > anywhere', () => {
    const q = normalize('stills');
    expect(matchScore('Stills', q)).toBeGreaterThan(matchScore('Stills and Nash', q));
    expect(matchScore('Stills and Nash', q)).toBeGreaterThan(matchScore('Crosby, Stills & Nash', q));
    expect(matchScore('Crosby, Stills & Nash', q)).toBeGreaterThan(matchScore('Distillsmith', q));
    expect(matchScore('Cream', q)).toBe(0);
  });
});

describe('searchAll (global search)', () => {
  it('finds artists, musicians and songs, best match first', () => {
    const results = searchAll(index, 'woodstock');
    expect(results.map((r) => `${r.kind}:${r.artistId}`)).toEqual(['song:crosby-stills-nash-young', 'song:joni-mitchell']);
    expect(results[0]!.detail).toBe('Song by Crosby, Stills, Nash & Young, 1970');
  });

  it('opens a musician’s first band and lists all their bands', () => {
    const [crosby] = searchAll(index, 'david crosby');
    expect(crosby).toMatchObject({ kind: 'person', artistId: 'byrds', detail: 'Member of The Byrds, Crosby, Stills, Nash & Young' });
  });

  it('shows a solo artist once, as the artist', () => {
    expect(searchAll(index, 'joni').map((r) => r.kind)).toEqual(['artist']);
  });

  it('matches without accents or "The", and returns nothing for an empty query', () => {
    expect(searchAll(index, 'oyster')[0]!.label).toBe('Blue Öyster Cult');
    expect(searchAll(index, 'the byrds')[0]).toMatchObject({ kind: 'artist', score: 100 });
    expect(searchAll(index, '   ')).toEqual([]);
  });
});

describe('filterArtists (Artists page)', () => {
  it('lists every artist, sorted by sort name, with no filters', () => {
    expect(ids({})).toEqual(['blue-oyster-cult', 'byrds', 'cream', 'crosby-stills-nash-young', 'joni-mitchell']);
  });

  it('filters by primary or secondary category', () => {
    expect(ids({ category: 'hard-rock-arena-rock' })).toEqual(['blue-oyster-cult', 'cream']);
  });

  it('filters by decade active, counting still-active artists up to now', () => {
    expect(ids({ decade: 1960 })).toEqual(['byrds', 'cream', 'crosby-stills-nash-young', 'joni-mitchell']);
    expect(ids({ decade: 2000 })).toEqual(['crosby-stills-nash-young', 'joni-mitchell']);
  });

  it('filters by origin country, skipping artists without one', () => {
    expect(ids({ origin: 'United Kingdom' })).toEqual(['cream']);
  });

  it('matches members, songs and albums, and says why', () => {
    const byMember = filterArtists(index, { ...EMPTY_FILTERS, q: 'crosby' });
    expect(byMember.map((r) => [r.artist.artist_id, r.matchedVia])).toEqual([
      ['byrds', 'Member: David Crosby'],
      ['crosby-stills-nash-young', undefined], // its own name matches
    ]);
    expect(filterArtists(index, { ...EMPTY_FILTERS, q: 'white room' })[0]!.matchedVia).toBe('Song: White Room');
    expect(filterArtists(index, { ...EMPTY_FILTERS, q: 'deja vu' })[0]!.matchedVia).toBe('Album: Déjà Vu');
  });

  it('combines text and filters', () => {
    expect(ids({ q: 'woodstock', origin: 'Canada' })).toEqual(['joni-mitchell']);
    expect(ids({ q: 'zzz' })).toEqual([]);
  });

  it('offers only filter values that occur in the data', () => {
    const options = filterOptions(index);
    expect(options.categories.map((c) => c.category_id)).toEqual(['california-folk-rock', 'british-blues-rock', 'hard-rock-arena-rock']);
    expect(options.decades).toEqual([1960, 1970, 1980, 1990, 2000, 2010, 2020]);
    expect(options.origins).toEqual(['Canada', 'United Kingdom', 'United States']);
  });
});

describe('index lookups', () => {
  it('lists members with all their other artists', () => {
    const members = index.membersOf('byrds');
    expect(members.map((m) => m.person.name)).toEqual(['David Crosby', 'Roger McGuinn']);
    expect(members[0]!.otherArtists.map((a) => a.artist_id)).toEqual(['crosby-stills-nash-young']);
  });

  it('falls back to the person’s photo for a solo artist', () => {
    expect(index.imageFor(index.artist('joni-mitchell')!)?.image_id).toBe('joni-person-photo');
    expect(index.imageFor(index.artist('cream')!)).toBeUndefined();
  });

  it('returns related artists from the derived edges', () => {
    const related = index.relatedTo('joni-mitchell').map((r) => `${r.edge.type}:${r.artist.artist_id}`);
    expect(related.sort()).toEqual(['covered:crosby-stills-nash-young', 'songwriting:crosby-stills-nash-young']);
    expect(index.relatedTo('blue-oyster-cult')).toEqual([]);
  });

  it('works out decades from active years', () => {
    expect(index.decadesOf(index.artist('cream')!)).toEqual([1960]);
    expect(index.decadesOf(index.artist('blue-oyster-cult')!)).toEqual([]);
  });
});
