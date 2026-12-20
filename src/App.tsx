import { HashRouter } from 'react-router';
import { ScrollToTop } from './components/ScrollToTop';
import { DataProvider } from './context/DataContext';
import { dataIndex } from './dataset';
import { AppRoutes } from './routes';

export function App() {
  return (
    <DataProvider index={dataIndex}>
      <HashRouter>
        <ScrollToTop />
        <AppRoutes />
      </HashRouter>
    </DataProvider>
  );
}
