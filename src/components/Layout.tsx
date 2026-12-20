import type { MouseEvent } from 'react';
import { Outlet } from 'react-router';
import { NavBar } from './NavBar';

export function Layout() {
  return (
    <div className="app">
      <a href="#main" className="skip-link" onClick={skipToMain}>
        Skip to content
      </a>
      <NavBar />
      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <p>Who Plays This Again? — a field guide to classic rock.</p>
      </footer>
    </div>
  );
}

// With HashRouter, a plain "#main" link would be read as a route change,
// so move focus manually instead.
function skipToMain(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  document.getElementById('main')?.focus();
}
