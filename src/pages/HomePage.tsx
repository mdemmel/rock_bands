import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useData } from '../context/DataContext';
import './HomePage.css';

interface Method {
  to: string;
  title: string;
  blurb: string;
  destination: string;
  icon: ReactNode;
}

/** A record: grooves, label and spindle hole. */
const RecordIcon = (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="21" className="home-icon__fill" />
    <circle cx="24" cy="24" r="16.5" className="home-icon__groove" />
    <circle cx="24" cy="24" r="13" className="home-icon__groove" />
    <circle cx="24" cy="24" r="7.5" className="home-icon__accent" />
    <circle cx="24" cy="24" r="1.6" className="home-icon__hole" />
  </svg>
);

/** A small graph: five nodes and their edges. */
const NetworkIcon = (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <g className="home-icon__line">
      <line x1="11" y1="13" x2="26" y2="22" />
      <line x1="26" y1="22" x2="38" y2="11" />
      <line x1="26" y1="22" x2="36" y2="36" />
      <line x1="11" y1="13" x2="13" y2="35" />
      <line x1="13" y1="35" x2="36" y2="36" />
    </g>
    <circle cx="11" cy="13" r="4.5" className="home-icon__fill" />
    <circle cx="38" cy="11" r="4" className="home-icon__fill" />
    <circle cx="13" cy="35" r="4" className="home-icon__fill" />
    <circle cx="36" cy="36" r="4.5" className="home-icon__fill" />
    <circle cx="26" cy="22" r="5.5" className="home-icon__accent" />
  </svg>
);

/** A sparse matrix: diagonal entries, a few off-diagonal ones and fill-in. */
const MATRIX_CELLS: [number, number, 'fill' | 'accent'][] = [
  [0, 0, 'fill'], [1, 1, 'fill'], [2, 2, 'fill'], [3, 3, 'fill'], [4, 4, 'fill'],
  [2, 0, 'fill'], [0, 2, 'fill'], [4, 1, 'fill'], [1, 4, 'fill'], [3, 2, 'fill'], [2, 3, 'fill'],
  [4, 2, 'accent'], [3, 1, 'accent'],
];
const MatrixIcon = (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <rect x="3.5" y="3.5" width="41" height="41" className="home-icon__frame" />
    {MATRIX_CELLS.map(([i, j, kind]) => (
      <rect key={`${i}${j}`} x={6 + j * 7.4} y={6 + i * 7.4} width="6.4" height="6.4" className={`home-icon__${kind}`} />
    ))}
  </svg>
);

const METHODS: Method[] = [
  {
    to: '/artists',
    title: 'Meet the Nodes',
    blurb: 'Discover the artists, their stories, and greatest hits.',
    destination: 'Artist directory',
    icon: RecordIcon,
  },
  {
    to: '/network',
    title: 'Follow the Edges',
    blurb: 'Explore musical connections and degrees of separation.',
    destination: 'Network explorer',
    icon: NetworkIcon,
  },
  {
    to: '/lab',
    title: 'Factorize Rock & Roll',
    blurb: 'Experiment with sparse matrices, permutations, and fill-in.',
    destination: 'Sparse Matrix Lab',
    icon: MatrixIcon,
  },
];

export function HomePage() {
  const { dataset } = useData();
  const { categories, artists } = dataset.tables;
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of artists) if (a.category_id) m.set(a.category_id, (m.get(a.category_id) ?? 0) + 1);
    return m;
  }, [artists]);

  return (
    <div className="page home">
      <header className="home__intro">
        <p className="page-eyebrow">A field guide to classic rock</p>
        <h1>Who Plays This Again?</h1>
        <p className="home__subtitle">
          An application of numerical linear algebra to the important problem of remembering who plays what.
        </p>
      </header>

      <section className="home__section" aria-labelledby="home-methods">
        <h2 id="home-methods" className="home__heading">
          Choose your method of exploration
        </h2>
        <ul className="home-methods">
          {METHODS.map((m) => (
            <li key={m.to}>
              <Link to={m.to} className="home-method">
                <span className="home-method__icon">{m.icon}</span>
                <span className="home-method__title">{m.title}</span>
                <span className="home-method__blurb">{m.blurb}</span>
                <span className="home-method__go">
                  {m.destination} <span aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="home__section" aria-labelledby="home-landscape">
        <h2 id="home-landscape" className="home__heading">
          The Musical Landscape
        </h2>
        <ul className="home-landscape">
          {categories.map((c) => {
            const count = counts.get(c.category_id) ?? 0;
            return (
              <li key={c.category_id}>
                <Link
                  to={`/artists?category=${encodeURIComponent(c.category_id)}`}
                  className="home-category"
                  style={{ borderLeftColor: c.color }}
                >
                  <span className="home-category__head">
                    <span className="home-category__dot" style={{ background: c.color }} aria-hidden="true" />
                    <span className="home-category__name">{c.name}</span>
                  </span>
                  <code className="home-category__code">{c.category_id}</code>
                  {c.description && <span className="home-category__description">{c.description}</span>}
                  <span className="home-category__count">
                    {count} {count === 1 ? 'artist' : 'artists'}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="home__dedication">Dedicated to the pursuit of good music and efficient matrix computations.</p>
    </div>
  );
}
