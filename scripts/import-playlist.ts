/**
 * npm run import:playlist [-- path/to/export.csv] [--playlist <id>]
 *
 * Merges a Spotify playlist export (default: spotify_playlist.csv) into
 * data/artists.csv, data/songs.csv and data/playlist_tracks.csv. Safe to run
 * again whenever the export changes: hand-edited rows are never overwritten.
 */
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { columnNames } from '../src/data/schema.ts';
import { ARTIST_CELL_OVERRIDES, DEFAULT_PLAYLIST_ID } from './import-config.ts';
import { readCsv, writeCsv } from './lib/csv.ts';
import { importPlaylist } from './lib/playlist.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = argv.indexOf('--playlist');
const playlistId = flag >= 0 ? argv[flag + 1]! : DEFAULT_PLAYLIST_ID;
const exportPath = resolve(argv.find((a, i) => !a.startsWith('--') && i !== flag + 1) ?? join(root, 'spotify_playlist.csv'));

const exportTable = readCsv(exportPath);
if (!exportTable) {
  console.error(`Export not found: ${exportPath}`);
  process.exit(1);
}

const file = (name: string) => join(root, 'data', name);
const rowsOf = (name: string) => readCsv(file(name))?.rows ?? [];

const result = importPlaylist({
  exportTable,
  artists: rowsOf('artists.csv'),
  songs: rowsOf('songs.csv'),
  playlistTracks: rowsOf('playlist_tracks.csv'),
  playlistId,
  overrides: ARTIST_CELL_OVERRIDES,
});

writeCsv(file('artists.csv'), columnNames('artists'), result.artists);
writeCsv(file('songs.csv'), columnNames('songs'), result.songs);
writeCsv(file('playlist_tracks.csv'), columnNames('playlist_tracks'), result.playlistTracks);

const { added } = result;
console.log(`Playlist "${playlistId}" from ${exportPath}`);
console.log(`  ${added.artists.length} new artists, ${added.songs.length} new songs, ${added.tracks} new playlist entries`);
console.log(`  ${result.changedTracks} playlist entries changed, ${result.removedTracks.length} marked removed`);
for (const id of result.removedTracks) console.log(`    removed from playlist: ${id}`);
if (result.review.length) {
  console.log('\nTo review:');
  for (const line of result.review) console.log(`  - ${line}`);
}
console.log('\nNext: npm run data to validate.');
