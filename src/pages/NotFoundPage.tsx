import { Link } from 'react-router';
import { PlaceholderPage } from '../components/PlaceholderPage';

export function NotFoundPage() {
  return (
    <PlaceholderPage eyebrow="404" title="Off the record" lede="There is nothing at this address.">
      <p>
        <Link to="/">Back to the start</Link>
      </p>
    </PlaceholderPage>
  );
}
