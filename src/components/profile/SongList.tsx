import { Link } from 'react-router';
import { useData } from '../../context/DataContext';
import type { Credit, Song } from '../../data/types';
import { SpotifyLink } from '../SpotifyLink';
import { Cite, CertaintyNote } from './Citations';

const CREDIT_LABEL: Record<Credit['credit_type'], string> = {
  songwriter: 'Written by',
  performer: 'Featuring',
  guest_performer: 'Guest',
  producer: 'Produced by',
  engineer: 'Engineered by',
};
const CREDIT_ORDER: Credit['credit_type'][] = ['songwriter', 'guest_performer', 'performer', 'producer', 'engineer'];

/** Songs with year, album, credits, cover relationships and Spotify links. */
export function SongList({ songs }: { songs: Song[] }) {
  const data = useData();
  return (
    <ul className="song-list">
      {songs.map((song) => {
        const credits = data.creditsOf(song.song_id);
        const original = song.original_song_id ? data.song(song.original_song_id) : undefined;
        const originalArtist = original ? data.artist(original.artist_id) : undefined;
        const covers = data.coversOf(song.song_id);
        return (
          <li key={song.song_id} className="song">
            <div className="song__head">
              <span className="song__title">{song.title}</span>
              {song.is_essential && <span className="song__tag">essential</span>}
              <SpotifyLink url={song.spotify_url} label={`Play “${song.title}” on Spotify`} compact />
            </div>
            <p className="song__meta">
              {[song.year ?? 'Year not yet sourced', song.album].filter(Boolean).join(' · ')}
              <Cite ids={song.source_ids} />
            </p>
            {CREDIT_ORDER.map((type) => {
              const people = credits.filter((c) => c.credit_type === type);
              if (people.length === 0) return null;
              return (
                <p key={type} className="song__credit">
                  {CREDIT_LABEL[type]}{' '}
                  {people.map((c, i) => (
                    <span key={c.credit_id}>
                      {i > 0 && ', '}
                      {data.person(c.person_id)?.name ?? c.person_id}
                      {c.detail && ` (${lowerFirst(c.detail)})`}
                      <CertaintyNote certainty={c.certainty} />
                    </span>
                  ))}
                  <Cite ids={people.flatMap((c) => c.source_ids)} />
                </p>
              );
            })}
            {original && originalArtist && (
              <p className="song__credit">
                Cover of the {original.year ?? ''} original by{' '}
                <Link to={`/artists/${originalArtist.artist_id}`}>{originalArtist.name}</Link>
              </p>
            )}
            {covers.length > 0 && (
              <p className="song__credit">
                Covered by{' '}
                {covers.map((c, i) => {
                  const a = data.artist(c.artist_id);
                  return (
                    <span key={c.song_id}>
                      {i > 0 && ', '}
                      {a ? <Link to={`/artists/${a.artist_id}`}>{a.name}</Link> : c.artist_id}
                      {c.year ? ` (${c.year})` : ''}
                    </span>
                  );
                })}
              </p>
            )}
            {song.notes && <p className="song__notes">{song.notes}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** "Lead vocals" → "lead vocals", but leaves "Eric Clapton" or "ELO" alone. */
function lowerFirst(text: string): string {
  return /^[A-Z][a-z]/.test(text) && !/^[A-Z][a-z]+ [A-Z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;
}
