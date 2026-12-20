import type { ReactNode } from 'react';

interface PlaceholderPageProps {
  eyebrow?: string;
  title: string;
  lede: string;
  /** Which milestone delivers this page, shown as a note while it is a stub. */
  comingIn?: string;
  children?: ReactNode;
}

/** Shared shell for pages that are not implemented yet. */
export function PlaceholderPage({ eyebrow, title, lede, comingIn, children }: PlaceholderPageProps) {
  return (
    <div className="page">
      {eyebrow && <p className="page-eyebrow">{eyebrow}</p>}
      <h1>{title}</h1>
      <p className="page-lede">{lede}</p>
      {children}
      {comingIn && <p className="placeholder-note">This page is a placeholder. It will be built in {comingIn}.</p>}
    </div>
  );
}
