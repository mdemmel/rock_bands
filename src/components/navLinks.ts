/** Top-level destinations shown in the navigation bar, in display order. */
export const NAV_LINKS = [
  { to: '/artists', label: 'Artists' },
  { to: '/network', label: 'Network' },
  { to: '/songs', label: 'Songs' },
  { to: '/timeline', label: 'Timeline' },
  { to: '/playlists', label: 'Playlists' },
  { to: '/quiz', label: 'Quiz' },
  { to: '/about', label: 'About' },
] as const;
