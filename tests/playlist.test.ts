import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCsv } from '../scripts/lib/csv.ts';
import { cleanTitle, importPlaylist, slugify, type PlaylistImportInput } from '../scripts/lib/playlist.ts';

const exportTable = parseCsv(readFileSync(join(import.meta.dirname, 'fixtures/playlist_export.csv'), 'utf8'));
const overrides: PlaylistImportInput['overrides'] = {
  'Crosby, Stills, Nash & Young': { primary: 'Crosby, Stills, Nash & Young', others: [] },
  'Santana,Rob Thomas': { primary: 'Santana', others: [{ name: 'Rob Thomas', suggestedRole: 'guest_performer' }] },
};

function firstRun() {
  return importPlaylist({ exportTable, artists: [], songs: [], playlistTracks: [], playlistId: 'main', overrides });
}

describe('slugify and cleanTitle', () => {
  it('makes stable ids', () => {
    expect(slugify('Blue Öyster Cult')).toBe('blue-oyster-cult');
    expect(slugify("Manfred Mann's Earth Band")).toBe('manfred-manns-earth-band');
    expect(slugify('The J. Geils Band', { dropThe: true })).toBe('j-geils-band');
    expect(slugify('Daryl Hall & John Oates')).toBe('daryl-hall-john-oates');
  });

  it('moves version suffixes and featured artists out of the title', () => {
    expect(cleanTitle('Hotel California - 2013 Remaster')).toEqual({ title: 'Hotel California', versionNote: '2013 Remaster' });
    expect(cleanTitle('Smooth (feat. Rob Thomas)')).toEqual({ title: 'Smooth', versionNote: 'feat. Rob Thomas' });
    expect(cleanTitle('In-A-Gadda-Da-Vida - Single Version').title).toBe('In-A-Gadda-Da-Vida');
    expect(cleanTitle('(Don\'t Fear) The Reaper').title).toBe("(Don't Fear) The Reaper");
  });
});

describe('importPlaylist', () => {
  it('adds stub artists, draft songs and playlist entries', () => {
    const r = firstRun();
    expect(r.added.artists).toEqual(['crosby-stills-nash-young', 'santana', 'byrds', 'band-a']);
    expect(r.artists.every((a) => a.profile_status === 'stub')).toBe(true);
    const woodstock = r.songs[0]!;
    expect(woodstock).toMatchObject({
      song_id: 'woodstock-crosby-stills-nash-young',
      title: 'Woodstock',
      version_note: '2021 Remaster',
      year: '', // never guessed from the export
      release_date_on_playlist: '1970-03-11',
      spotify_url: 'https://open.spotify.com/track/t1',
    });
    expect(r.playlistTracks).toHaveLength(4);
  });

  it('lists extra artists in a cell for review instead of guessing credits', () => {
    const r = firstRun();
    expect(r.review.some((l) => l.includes('Rob Thomas'))).toBe(true);
    expect(r.review.some((l) => l.includes('"Band A,Band B" was split'))).toBe(true);
  });

  it('changes nothing when run again on the same export', () => {
    const first = firstRun();
    const second = importPlaylist({
      exportTable,
      artists: first.artists,
      songs: first.songs,
      playlistTracks: first.playlistTracks,
      playlistId: 'main',
      overrides,
    });
    expect(second.added).toEqual({ artists: [], songs: [], tracks: 0 });
    expect(second.changedTracks).toBe(0);
    expect(second.removedTracks).toEqual([]);
    expect(second.artists).toEqual(first.artists);
    expect(second.songs).toEqual(first.songs);
    expect(second.playlistTracks).toEqual(first.playlistTracks);
  });

  it('never overwrites hand-edited rows, and matches artists by name or id', () => {
    const first = firstRun();
    const edited = first.songs.map((s) => ({ ...s }));
    edited[0]!.year = '1970';
    edited[0]!.title = 'Woodstock';
    const artists = first.artists.map((a) => (a.artist_id === 'byrds' ? { ...a, name: 'The Byrds (USA)', bio: 'Edited.' } : a));
    const again = importPlaylist({ exportTable, artists, songs: edited, playlistTracks: first.playlistTracks, playlistId: 'main', overrides });
    expect(again.songs[0]!.year).toBe('1970');
    expect(again.artists.find((a) => a.artist_id === 'byrds')!.bio).toBe('Edited.');
    expect(again.added.artists).toEqual([]);
  });

  it('marks tracks that left the playlist as removed, and restores them if they return', () => {
    const first = firstRun();
    const shorter = { ...exportTable, rows: exportTable.rows.slice(1) };
    const r = importPlaylist({ exportTable: shorter, artists: first.artists, songs: first.songs, playlistTracks: first.playlistTracks, playlistId: 'main', overrides });
    expect(r.removedTracks).toEqual(['woodstock-crosby-stills-nash-young']);
    expect(r.songs).toHaveLength(4); // the song itself is kept

    const back = importPlaylist({ exportTable, artists: r.artists, songs: r.songs, playlistTracks: r.playlistTracks, playlistId: 'main', overrides });
    expect(back.playlistTracks.find((t) => t.song_id === 'woodstock-crosby-stills-nash-young')!.status).toBe('active');
  });
});
