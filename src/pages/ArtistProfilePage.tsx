import { Link, useParams } from 'react-router';
import { PlaceholderPage } from '../components/PlaceholderPage';

export function ArtistProfilePage() {
  const { artistId } = useParams();

  return (
    <PlaceholderPage
      eyebrow="Artist profile"
      title={artistId ?? 'Unknown artist'}
      lede="Photograph, biography, members, essential songs, facts, Spotify link and related artists."
      comingIn="M3"
    >
      <p>
        <Link to="/artists">← All artists</Link>
      </p>
    </PlaceholderPage>
  );
}
