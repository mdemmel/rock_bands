import { Link, useParams } from 'react-router';
import { ArtistPhoto } from '../components/ArtistPhoto';
import { CategoryBadge } from '../components/CategoryBadge';
import { EmptyState } from '../components/EmptyState';
import { SpotifyLink } from '../components/SpotifyLink';
import { CitationProvider, Cite, SourceList } from '../components/profile/Citations';
import { FactList } from '../components/profile/FactList';
import { MemberList } from '../components/profile/MemberList';
import { RelatedArtists } from '../components/profile/RelatedArtists';
import { SongList } from '../components/profile/SongList';
import { useData } from '../context/DataContext';
import { formatYears } from '../data/index';
import { ARTIST_TYPE_LABEL } from '../data/search';
import './ArtistProfilePage.css';

export function ArtistProfilePage() {
  const { artistId = '' } = useParams();
  const data = useData();
  const artist = data.artist(artistId);

  if (!artist) {
    return (
      <div className="page">
        <EmptyState title="We don’t have that artist.">
          <p>
            <Link to="/artists">Browse all artists</Link>
          </p>
        </EmptyState>
      </div>
    );
  }

  const members = data.membersOf(artist.artist_id);
  const soloPerson = data.soloPersonOf(artist.artist_id);
  const bands = soloPerson ? data.bandsOf(soloPerson.person_id) : [];
  const songs = data.songsOf(artist.artist_id);
  const facts = data.factsOf(artist.artist_id);
  const related = data.relatedTo(artist.artist_id);
  const origin = [artist.origin_city, artist.origin_region, artist.origin_country].filter(Boolean).join(', ');
  const years = formatYears(artist.active_start, artist.active_end);

  // Footnote numbers follow the order sections appear on the page.
  const sourceIds = [
    ...artist.source_ids,
    ...(soloPerson?.source_ids ?? []),
    ...bands.flatMap((b) => b.stints.flatMap((s) => s.source_ids)),
    ...members.flatMap((m) => m.stints.flatMap((s) => s.source_ids)),
    ...songs.flatMap((s) => [...s.source_ids, ...data.creditsOf(s.song_id).flatMap((c) => c.source_ids)]),
    ...facts.flatMap((f) => f.source_ids),
  ];

  return (
    <CitationProvider sourceIds={sourceIds}>
      <article className="page profile">
        <p className="profile__back">
          <Link to="/artists">← All artists</Link>
        </p>

        <header className="profile__header">
          <ArtistPhoto artist={artist} size="lg" withCredit />
          <div className="profile__intro">
            <p className="page-eyebrow">{ARTIST_TYPE_LABEL[artist.artist_type]}</p>
            <h1 className="profile__name">{artist.name}</h1>
            <p className="profile__badges">
              <CategoryBadge categoryId={artist.category_id} />
              <CategoryBadge categoryId={artist.secondary_category_id} />
            </p>
            <dl className="profile__facts">
              {origin && (
                <>
                  <dt>From</dt>
                  <dd>{origin}</dd>
                </>
              )}
              {years && (
                <>
                  <dt>Active</dt>
                  <dd>{artist.active_end === null ? `${artist.active_start} onward` : years}</dd>
                </>
              )}
            </dl>
            <div className="profile__links">
              <SpotifyLink url={artist.spotify_url} />
              {data.edgesOf(artist.artist_id).length > 0 && (
                <Link className="profile__network-link" to={`/network?focus=${encodeURIComponent(artist.artist_id)}`}>
                  See its connections in the network
                </Link>
              )}
              {artist.profile_status !== 'stub' && artist.active_start && (
                <Link className="profile__network-link" to={`/timeline?artist=${encodeURIComponent(artist.artist_id)}`}>
                  See its timeline
                </Link>
              )}
            </div>
            {artist.profile_status !== 'complete' && (
              <p className="profile__status">
                {artist.profile_status === 'stub'
                  ? 'This profile hasn’t been written yet. For now it lists only what the playlist tells us.'
                  : 'This profile is still being filled in.'}
              </p>
            )}
          </div>
        </header>

        {artist.bio && (
          <section className="profile__section profile__bio" aria-label="Biography">
            <p>
              {artist.bio}
              <Cite ids={artist.source_ids} />
            </p>
          </section>
        )}

        {members.length > 0 && (
          <section className="profile__section" aria-labelledby="members">
            <h2 id="members">Members</h2>
            <MemberList members={members} />
          </section>
        )}

        {bands.length > 0 && soloPerson && (
          <section className="profile__section" aria-labelledby="bands">
            <h2 id="bands">Bands</h2>
            <ul className="band-list">
              {bands.map(({ artist: band, stints }) => (
                <li key={band.artist_id}>
                  <Link to={`/artists/${band.artist_id}`}>{band.name}</Link>
                  {' · '}
                  {stints.map((s) => formatYears(s.start_year, s.end_year)).filter(Boolean).join(', ')}
                  {stints[0]?.role && ` · ${stints[0].role}`}
                  <Cite ids={stints.flatMap((s) => s.source_ids)} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {songs.length > 0 && (
          <section className="profile__section" aria-labelledby="songs">
            <h2 id="songs">Songs</h2>
            <SongList songs={songs} />
          </section>
        )}

        {facts.length > 0 && (
          <section className="profile__section" aria-labelledby="facts">
            <h2 id="facts">Did you know?</h2>
            <FactList facts={facts} />
          </section>
        )}

        <section className="profile__section" aria-labelledby="related">
          <h2 id="related">Connections</h2>
          <RelatedArtists related={related} artistName={artist.name} />
        </section>

        {sourceIds.length > 0 && (
          <section className="profile__section profile__sources" aria-labelledby="sources">
            <h2 id="sources">Sources</h2>
            <SourceList />
          </section>
        )}
      </article>
    </CitationProvider>
  );
}
