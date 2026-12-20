/**
 * Hand-maintained rules for reading the Spotify playlist export.
 *
 * The export's "Artist" cell joins several artists with commas, but some band
 * names contain commas themselves. Cells listed here are read as given; any
 * other cell with a comma is split, its first name taken as the performer, and
 * the rest listed for review.
 */
import type { ArtistCellOverride } from './lib/playlist.ts';

export const ARTIST_CELL_OVERRIDES: Record<string, ArtistCellOverride> = {
  'Crosby, Stills, Nash & Young': { primary: 'Crosby, Stills, Nash & Young', others: [] },
  'Santana,Rob Thomas': {
    primary: 'Santana',
    others: [{ name: 'Rob Thomas', suggestedRole: 'guest_performer' }],
  },
  'America,George Martin': {
    primary: 'America',
    others: [{ name: 'George Martin', suggestedRole: 'producer (check which release)' }],
  },
  'Paul McCartney,Wings': {
    primary: 'Wings',
    others: [{ name: 'Paul McCartney', suggestedRole: 'member of Wings' }],
  },
};

/** The playlist the export belongs to (a row in data/playlists.csv). */
export const DEFAULT_PLAYLIST_ID = 'main';
