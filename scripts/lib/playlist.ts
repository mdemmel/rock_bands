/**
 * Merges a Spotify playlist export into artists, songs and playlist_tracks.
 *
 * Safe to re-run: tracks are matched on their Spotify track id and artists on
 * their name (or id). Existing artist and song rows are never modified, so
 * hand edits survive. New ones are appended as drafts: artists as stubs, songs
 * without an original year (the export's dates often belong to compilations).
 * Only playlist_tracks, which mirrors the export, is updated in place.
 */
import { columnNames } from '../../src/data/schema.ts';
import type { RawRow, RawTable } from './csv.ts';

/** How to read one "Artist" cell of the export. */
export interface ArtistCellOverride {
  /** Name of the primary performing artist. */
  primary: string;
  /** Other names in the cell, with the role they probably played (for review only). */
  others: { name: string; suggestedRole: string }[];
}

export interface PlaylistImportInput {
  exportTable: RawTable;
  artists: RawRow[];
  songs: RawRow[];
  playlistTracks: RawRow[];
  playlistId: string;
  overrides: Record<string, ArtistCellOverride>;
}

export interface PlaylistImportResult {
  artists: RawRow[];
  songs: RawRow[];
  playlistTracks: RawRow[];
  added: { artists: string[]; songs: string[]; tracks: number };
  changedTracks: number;
  removedTracks: string[];
  /** Things a person should look at (extra artists in a cell, etc.). */
  review: string[];
}

/** Lowercase slug with accents, apostrophes and a leading "the" removed. */
export function slugify(text: string, { dropThe = false } = {}): string {
  let s = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (dropThe) s = s.replace(/^the-/, '');
  return s;
}

/** Name key for matching: case, accents, punctuation, "&"/"and" and a leading "the" ignored. */
function nameKey(name: string): string {
  return slugify(name.replace(/&/g, ' and '), { dropThe: true });
}

const SUFFIX_RE = /\s+-\s+([^-]*\b(?:remaster(?:ed)?|version|edit|mono|stereo|mix|live|demo|single)\b[^-]*)$/i;
const FEAT_RE = /\s*[([]\s*(feat\.?|featuring|with)\s+([^)\]]+)[)\]]/i;

/** Splits "Hotel California - 2013 Remaster" into title + version note. */
export function cleanTitle(raw: string): { title: string; versionNote: string } {
  const notes: string[] = [];
  let title = raw.trim();
  const feat = FEAT_RE.exec(title);
  if (feat) {
    notes.push(`feat. ${feat[2]!.trim()}`);
    title = title.replace(FEAT_RE, '').trim();
  }
  const suffix = SUFFIX_RE.exec(title);
  if (suffix) {
    notes.unshift(suffix[1]!.trim());
    title = title.slice(0, suffix.index).trim();
  }
  return { title, versionNote: notes.join('; ') };
}

function emptyRow(table: 'artists' | 'songs' | 'playlist_tracks'): RawRow {
  return Object.fromEntries(columnNames(table).map((c) => [c, '']));
}

export function importPlaylist(input: PlaylistImportInput): PlaylistImportResult {
  const artists = input.artists.map((r) => ({ ...r }));
  const songs = input.songs.map((r) => ({ ...r }));
  const playlistTracks = input.playlistTracks.map((r) => ({ ...r }));
  const result: PlaylistImportResult = {
    artists,
    songs,
    playlistTracks,
    added: { artists: [], songs: [], tracks: 0 },
    changedTracks: 0,
    removedTracks: [],
    review: [],
  };

  const artistByKey = new Map<string, RawRow>();
  for (const a of artists) {
    artistByKey.set(nameKey(a.name ?? ''), a);
    artistByKey.set(a.artist_id ?? '', a);
  }
  const songByTrack = new Map(songs.filter((s) => s.spotify_track_id).map((s) => [s.spotify_track_id!, s]));
  const songIds = new Set(songs.map((s) => s.song_id));
  const trackRow = new Map(
    playlistTracks.filter((t) => t.playlist_id === input.playlistId).map((t) => [t.song_id!, t]),
  );
  const seenSongIds = new Set<string>();

  const findOrAddArtist = (name: string): RawRow => {
    const existing = artistByKey.get(nameKey(name)) ?? artistByKey.get(slugify(name, { dropThe: true }));
    if (existing) return existing;
    const row = emptyRow('artists');
    row.artist_id = slugify(name, { dropThe: true });
    row.name = name;
    row.artist_type = 'band';
    row.profile_status = 'stub';
    artists.push(row);
    artistByKey.set(nameKey(name), row);
    artistByKey.set(row.artist_id, row);
    result.added.artists.push(row.artist_id);
    result.review.push(`New artist "${name}" added as a band stub: check artist_type and add a category.`);
    return row;
  };

  for (const track of input.exportTable.rows) {
    const trackId = track['Spotify Track Id'] ?? '';
    const rawTitle = track['Song'] ?? '';
    const cell = track['Artist'] ?? '';
    if (!trackId || !rawTitle || !cell) {
      result.review.push(`Skipped export row #${track['#'] ?? '?'}: missing track id, title or artist.`);
      continue;
    }

    let song = songByTrack.get(trackId);
    if (!song) {
      const override = input.overrides[cell];
      let primary: string;
      if (override) {
        primary = override.primary;
        for (const o of override.others) {
          result.review.push(`"${rawTitle}": also credited to ${o.name} (${o.suggestedRole}). Add a person and credit if confirmed.`);
        }
      } else {
        const names = cell.split(',').map((n) => n.trim()).filter(Boolean);
        primary = names[0]!;
        if (names.length > 1) {
          result.review.push(`"${rawTitle}": artist cell "${cell}" was split; took "${primary}" as performer. Check, and add it to ARTIST_CELL_OVERRIDES.`);
        }
      }
      const artist = findOrAddArtist(primary);
      const { title, versionNote } = cleanTitle(rawTitle);
      const base = `${slugify(title)}-${artist.artist_id}`;
      let songId = base;
      for (let n = 2; songIds.has(songId); n++) songId = `${base}-${n}`;

      song = emptyRow('songs');
      Object.assign(song, {
        song_id: songId,
        title,
        version_note: versionNote,
        artist_id: artist.artist_id,
        album_on_playlist: track['Album'] ?? '',
        release_date_on_playlist: track['Album Date'] ?? '',
        spotify_track_id: trackId,
        isrc: track['ISRC'] ?? '',
        spotify_url: `https://open.spotify.com/track/${trackId}`,
      });
      songs.push(song);
      songIds.add(songId);
      songByTrack.set(trackId, song);
      result.added.songs.push(songId);
    }

    const songId = song.song_id!;
    seenSongIds.add(songId);
    const wanted = {
      position: track['#'] ?? '',
      added_at: track['Added At'] ?? '',
      status: 'active',
    };
    const existing = trackRow.get(songId);
    if (!existing) {
      const row = emptyRow('playlist_tracks');
      Object.assign(row, { playlist_id: input.playlistId, song_id: songId, ...wanted });
      playlistTracks.push(row);
      trackRow.set(songId, row);
      result.added.tracks++;
    } else if (Object.entries(wanted).some(([k, v]) => existing[k] !== v)) {
      Object.assign(existing, wanted);
      result.changedTracks++;
    }
  }

  for (const [songId, row] of trackRow) {
    if (!seenSongIds.has(songId) && row.status !== 'removed') {
      row.status = 'removed';
      result.removedTracks.push(songId);
    }
  }

  return result;
}
