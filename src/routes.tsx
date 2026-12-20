import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { AboutPage } from './pages/AboutPage';
import { ArtistProfilePage } from './pages/ArtistProfilePage';
import { ArtistsPage } from './pages/ArtistsPage';
import { HomePage } from './pages/HomePage';
import { NetworkPage } from './pages/NetworkPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PlaylistsPage } from './pages/PlaylistsPage';
import { QuizPage } from './pages/QuizPage';
import { SongsPage } from './pages/SongsPage';
import { TimelinePage } from './pages/TimelinePage';

/** The route table, separate from the router so tests can render it in a MemoryRouter. */
export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="artists" element={<ArtistsPage />} />
        <Route path="artists/:artistId" element={<ArtistProfilePage />} />
        <Route path="network" element={<NetworkPage />} />
        <Route path="songs" element={<SongsPage />} />
        <Route path="timeline" element={<TimelinePage />} />
        <Route path="playlists" element={<PlaylistsPage />} />
        <Route path="quiz" element={<QuizPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
