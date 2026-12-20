import { useState } from 'react';
import { useData } from '../context/DataContext';
import type { Artist } from '../data/types';
import { ImageCredit } from './ImageCredit';

interface ArtistPhotoProps {
  artist: Artist;
  size?: 'sm' | 'md' | 'lg';
  /** Show the photographer/license line under the photo. */
  withCredit?: boolean;
}

/**
 * The artist's photo, or a lettered tile in the category color when there is
 * no photo (or the file fails to load).
 */
export function ArtistPhoto({ artist, size = 'md', withCredit = false }: ArtistPhotoProps) {
  const data = useData();
  const image = data.imageFor(artist);
  const [failed, setFailed] = useState(false);
  const color = data.category(artist.category_id)?.color ?? 'var(--color-rule)';

  if (!image || failed) {
    return (
      <div className={`artist-photo artist-photo--${size} artist-photo--monogram`} style={{ background: color }} aria-hidden="true">
        <span>{monogram(artist.name)}</span>
      </div>
    );
  }

  return (
    <figure className={`artist-photo artist-photo--${size}`}>
      <img
        src={`${import.meta.env.BASE_URL}images/${image.file}`}
        alt={size === 'sm' ? '' : image.alt_text}
        loading="lazy"
        onError={() => setFailed(true)}
      />
      {withCredit && <ImageCredit image={image} />}
    </figure>
  );
}

/** "The Byrds" → "B", "Crosby, Stills, Nash & Young" → "CS". */
export function monogram(name: string): string {
  const words = name
    .replace(/^the\s+/i, '')
    .split(/[\s,&]+/)
    .filter((w) => /^[\p{L}\d]/u.test(w));
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}
