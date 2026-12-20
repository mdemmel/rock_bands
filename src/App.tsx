import { HashRouter, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { ScrollToTop } from './components/ScrollToTop';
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

export function App() {
  return (
    <HashRouter>
      <ScrollToTop />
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
    </HashRouter>
  );
}
