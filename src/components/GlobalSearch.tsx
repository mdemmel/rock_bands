import { useId, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import { useData } from '../context/DataContext';
import { searchAll, type SearchResult } from '../data/search';

const KIND_LABEL: Record<SearchResult['kind'], string> = { artist: 'Artist', person: 'Musician', song: 'Song' };

/**
 * Typeahead across artists, musicians and songs (ARIA combobox pattern).
 * Choosing a result opens that artist's page; Enter with nothing highlighted
 * opens the full search on the Artists page.
 */
export function GlobalSearch() {
  const data = useData();
  const navigate = useNavigate();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const results = open ? searchAll(data, query, 8) : [];

  const close = () => {
    setOpen(false);
    setActive(-1);
  };
  const choose = (result: SearchResult) => {
    navigate(`/artists/${result.artistId}`);
    setQuery('');
    close();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const picked = results[active];
      if (picked) choose(picked);
      else if (query.trim()) {
        navigate(`/artists?q=${encodeURIComponent(query.trim())}`);
        setQuery('');
        close();
      }
    } else if (e.key === 'Escape') {
      close();
    }
  };

  return (
    <div className="global-search">
      <label className="navbar__search">
        <span className="visually-hidden">Search artists, musicians and songs</span>
        <input
          type="search"
          placeholder="Search…"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={close}
          onKeyDown={onKeyDown}
        />
      </label>
      {results.length > 0 && (
        <ul id={listId} role="listbox" className="global-search__results" aria-label="Search results">
          {results.map((r, i) => (
            <li
              key={`${r.kind}-${r.id}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`global-search__result${i === active ? ' is-active' : ''}`}
              // mousedown, not click: it fires before the input's blur closes the list.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(r);
              }}
            >
              <span className="global-search__kind">{KIND_LABEL[r.kind]}</span>
              <span className="global-search__label">{r.label}</span>
              <span className="global-search__detail">{r.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
