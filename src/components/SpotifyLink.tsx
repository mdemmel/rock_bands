/** An external "Listen on Spotify" link; renders nothing without a URL. */
export function SpotifyLink({ url, label = 'Listen on Spotify', compact = false }: { url: string | null; label?: string; compact?: boolean }) {
  if (!url) return null;
  return (
    <a className={`spotify-link${compact ? ' spotify-link--compact' : ''}`} href={url} target="_blank" rel="noreferrer">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <circle cx="12" cy="12" r="11" fill="currentColor" />
        <path d="M6.5 9.2c3.8-1.1 8-.8 11.2 1M7.2 12.4c3-.8 6.3-.5 8.9.9M7.9 15.4c2.4-.6 4.8-.4 6.8.7" stroke="var(--color-surface)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </svg>
      {compact ? <span className="visually-hidden">{label}</span> : label}
    </a>
  );
}
