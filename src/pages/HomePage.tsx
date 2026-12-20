import { Link } from 'react-router';
import { PlaceholderPage } from '../components/PlaceholderPage';

// M0 only: a swatch strip to review the category palette from tokens.css.
// From M1 the categories come from data/categories.csv.
const PALETTE_PREVIEW = [
  'british-blues-rock',
  'british-invasion',
  'california-folk-rock',
  'psychedelia-progressive',
  'southern-american-roots',
  'hard-arena-rock',
  'fm-soft-rock',
];

export function HomePage() {
  return (
    <PlaceholderPage
      eyebrow="A field guide to classic rock"
      title="Who Plays This Again?"
      lede="Identify the artist behind the song, discover the history, and follow the threads that connect the bands."
      comingIn="later milestones, once the artist and network explorers exist"
    >
      <p>
        Start with the <Link to="/artists">artists</Link> or explore the <Link to="/network">network</Link>.
      </p>
      <ul className="swatches" aria-label="Category palette preview">
        {PALETTE_PREVIEW.map((token) => (
          <li key={token}>
            <span style={{ background: `var(--cat-${token})` }} aria-hidden="true" />
            <code>{token}</code>
          </li>
        ))}
      </ul>
    </PlaceholderPage>
  );
}
