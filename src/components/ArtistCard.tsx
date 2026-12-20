import { Link } from 'react-router';
import { useData } from '../context/DataContext';
import { formatYears } from '../data/index';
import { ARTIST_TYPE_LABEL } from '../data/search';
import type { Artist } from '../data/types';
import { ArtistPhoto } from './ArtistPhoto';
import { CategoryBadge } from './CategoryBadge';

interface ArtistCardProps {
  artist: Artist;
  /** Extra line, e.g. why a search matched. */
  note?: string;
  compact?: boolean;
}

/** A clickable summary of an artist: photo, name, category, type and years. */
export function ArtistCard({ artist, note, compact = false }: ArtistCardProps) {
  const data = useData();
  const years = formatYears(artist.active_start, artist.active_end);
  const color = data.category(artist.category_id)?.color;
  return (
    <Link
      to={`/artists/${artist.artist_id}`}
      className={`artist-card${compact ? ' artist-card--compact' : ''}`}
      style={color ? { borderTopColor: color } : undefined}
    >
      <ArtistPhoto artist={artist} size="sm" />
      <span className="artist-card__body">
        <span className="artist-card__name">{artist.name}</span>
        {!compact && <CategoryBadge categoryId={artist.category_id} />}
        <span className="artist-card__meta">
          {[ARTIST_TYPE_LABEL[artist.artist_type], years].filter(Boolean).join(' · ')}
        </span>
        {note && <span className="artist-card__note">{note}</span>}
      </span>
    </Link>
  );
}
