import { lazy, Suspense } from 'react';

// Cytoscape is large, so the explorer (and the library) load only when this page opens.
const NetworkExplorer = lazy(() => import('./NetworkExplorer'));

export function NetworkPage() {
  return (
    <Suspense fallback={<p className="network-page__loading">Loading the network…</p>}>
      <NetworkExplorer />
    </Suspense>
  );
}
