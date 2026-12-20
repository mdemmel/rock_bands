/**
 * A small dataset for the explorer tests: a full profile (Byrds, with photo),
 * a solo artist with no band photo but a person photo, a stub with no years,
 * origin or connections, a cover, and a member in two bands.
 */
import { aggregateLinks } from '../../src/data/derive/aggregate.ts';
import { deriveLinks } from '../../src/data/derive/links.ts';
import { createIndex } from '../../src/data/index.ts';
import type { Dataset } from '../../src/data/types.ts';
import { emptyTables, row } from './rows.ts';

export function explorerDataset(): Dataset {
  const t = emptyTables();
  t.categories = [
    row('categories', { category_id: 'california-folk-rock', name: 'California and folk rock', color: '#8C9D7C' }),
    row('categories', { category_id: 'british-blues-rock', name: 'British blues rock', color: '#B77D60' }),
    row('categories', { category_id: 'hard-rock-arena-rock', name: 'Hard rock and arena rock', color: '#7797A6' }),
    row('categories', { category_id: 'fm-soft-rock', name: 'FM radio and soft rock', color: '#B98B96' }),
  ];
  t.sources = [row('sources', { source_id: 'src-a', title: 'Source A', url: 'https://example.org/a' })];
  t.images = [
    row('images', { image_id: 'byrds-photo', file: 'artists/byrds.jpg', alt_text: 'The Byrds in 1965', creator: 'Someone', license: 'Public domain', source_url: 'https://example.org/f' }),
    row('images', { image_id: 'joni-person-photo', file: 'people/joni.jpg', alt_text: 'Joni Mitchell on stage', creator: 'Someone else' }),
  ];
  t.artists = [
    row('artists', {
      artist_id: 'byrds', name: 'The Byrds', sort_name: 'Byrds, The', artist_type: 'band', category_id: 'california-folk-rock',
      origin_city: 'Los Angeles', origin_country: 'United States', active_start: 1964, active_end: 1973,
      bio: 'A test bio of the Byrds.', spotify_url: 'https://open.spotify.com/artist/byrds', image_id: 'byrds-photo',
      profile_status: 'complete', source_ids: ['src-a'],
    }),
    row('artists', {
      artist_id: 'crosby-stills-nash-young', name: 'Crosby, Stills, Nash & Young', artist_type: 'supergroup',
      category_id: 'california-folk-rock', origin_country: 'United States', active_start: 1968, active_end: 2015, profile_status: 'partial',
    }),
    row('artists', {
      artist_id: 'cream', name: 'Cream', artist_type: 'supergroup', category_id: 'british-blues-rock', secondary_category_id: 'hard-rock-arena-rock',
      origin_country: 'United Kingdom', active_start: 1966, active_end: 1968, profile_status: 'partial',
    }),
    row('artists', {
      artist_id: 'joni-mitchell', name: 'Joni Mitchell', sort_name: 'Mitchell, Joni', artist_type: 'solo', category_id: 'california-folk-rock',
      origin_country: 'Canada', active_start: 1964, profile_status: 'complete',
    }),
    row('artists', { artist_id: 'blue-oyster-cult', name: 'Blue Öyster Cult', artist_type: 'band', category_id: 'hard-rock-arena-rock', profile_status: 'stub' }),
  ];
  t.people = [
    row('people', { person_id: 'david-crosby', name: 'David Crosby', birth_year: 1941, death_year: 2023 }),
    row('people', { person_id: 'roger-mcguinn', name: 'Roger McGuinn' }),
    row('people', { person_id: 'eric-clapton', name: 'Eric Clapton' }),
    row('people', { person_id: 'joni-mitchell', name: 'Joni Mitchell', solo_artist_id: 'joni-mitchell', image_id: 'joni-person-photo' }),
  ];
  const m = (id: string, person_id: string, artist_id: string, start_year: number, end_year: number | null, is_founding = true) =>
    row('memberships', { membership_id: id, person_id, artist_id, start_year, end_year, is_founding, role: 'guitar', source_ids: ['src-a'] });
  t.memberships = [
    m('m1', 'roger-mcguinn', 'byrds', 1964, 1973),
    m('m2', 'david-crosby', 'byrds', 1964, 1967),
    m('m3', 'david-crosby', 'crosby-stills-nash-young', 1968, 2015),
    m('m4', 'eric-clapton', 'cream', 1966, 1968),
  ];
  t.songs = [
    row('songs', { song_id: 'eight-miles-high-byrds', title: 'Eight Miles High', artist_id: 'byrds', year: 1966, album: 'Fifth Dimension', is_essential: true, spotify_url: 'https://open.spotify.com/track/x' }),
    row('songs', { song_id: 'woodstock-joni-mitchell', title: 'Woodstock', artist_id: 'joni-mitchell', year: 1970, album: 'Ladies of the Canyon' }),
    row('songs', { song_id: 'woodstock-crosby-stills-nash-young', title: 'Woodstock', artist_id: 'crosby-stills-nash-young', year: 1970, album: 'Déjà Vu', original_song_id: 'woodstock-joni-mitchell' }),
    row('songs', { song_id: 'white-room-cream', title: 'White Room', artist_id: 'cream', year: 1968 }),
    row('songs', { song_id: 'dont-fear-the-reaper-blue-oyster-cult', title: "(Don't Fear) The Reaper", artist_id: 'blue-oyster-cult' }),
  ];
  t.credits = [
    row('credits', { credit_id: 'c1', song_id: 'woodstock-crosby-stills-nash-young', person_id: 'joni-mitchell', credit_type: 'songwriter', source_ids: ['src-a'] }),
  ];
  t.facts = [row('facts', { fact_id: 'f1', artist_id: 'byrds', text: 'A test fact about the Byrds.', certainty: 'reported', source_ids: ['src-a'] })];
  return { tables: t, edges: aggregateLinks(deriveLinks(t)) };
}

export function explorerIndex() {
  return createIndex(explorerDataset(), { currentYear: 2026 });
}
