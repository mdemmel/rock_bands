import { lazy, Suspense } from 'react';

// The lab's numerical code loads only when the page opens.
const MatrixLab = lazy(() => import('./MatrixLab'));

export function MatrixLabPage() {
  return (
    <Suspense fallback={<p className="lab-page__loading">Loading the lab…</p>}>
      <MatrixLab />
    </Suspense>
  );
}
