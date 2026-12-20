import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { NAV_LINKS } from './navLinks';
import './NavBar.css';

export function NavBar() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <header className="navbar">
      <div className="navbar__inner">
        <Link to="/" className="navbar__wordmark">
          Who Plays This Again?
        </Link>

        <button
          type="button"
          className="navbar__toggle"
          aria-expanded={menuOpen}
          aria-controls="primary-nav"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="visually-hidden">{menuOpen ? 'Close menu' : 'Open menu'}</span>
          <span className="navbar__toggle-bars" aria-hidden="true" />
        </button>

        <div id="primary-nav" className={`navbar__menu${menuOpen ? ' is-open' : ''}`}>
          <nav aria-label="Primary">
            <ul className="navbar__links">
              {NAV_LINKS.map((link) => (
                <li key={link.to}>
                  <NavLink to={link.to} className="navbar__link">
                    {link.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className="navbar__tools">
            {/* Placeholder: global search is wired up in M3. */}
            <label className="navbar__search">
              <span className="visually-hidden">Search artists, musicians and songs</span>
              <input type="search" placeholder="Search…" disabled title="Search arrives in a later milestone" />
            </label>
            {/* Placeholder: random artist discovery arrives in M6. */}
            <button type="button" className="navbar__random" disabled title="Random artist arrives in a later milestone">
              Random artist
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
