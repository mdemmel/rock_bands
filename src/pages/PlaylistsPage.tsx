import { SpotifyLink } from '../components/SpotifyLink';
import { useData } from '../context/DataContext';

/** The companion Spotify playlist(s), from data/playlists.csv. */
export function PlaylistsPage() {
  const { playlists, playlist_tracks } = useData().dataset.tables;
  return (
    <div className="page">
      <p className="page-eyebrow">Listen</p>
      <h1>Playlist</h1>
      {playlists.map((p) => {
        const songs = playlist_tracks.filter((t) => t.playlist_id === p.playlist_id && t.status === 'active').length;
        return (
          <section key={p.playlist_id} className="playlist" aria-labelledby={`playlist-${p.playlist_id}`}>
            <h2 id={`playlist-${p.playlist_id}`} className="playlist__title">
              {p.title}
            </h2>
            {p.description && <p className="page-lede">{p.description}</p>}
            <p className="playlist__meta">
              {songs} {songs === 1 ? 'song' : 'songs'}
            </p>
            <SpotifyLink url={p.spotify_url} label="Open the playlist on Spotify" />
          </section>
        );
      })}
    </div>
  );
}
