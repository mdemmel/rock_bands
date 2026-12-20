import type { Image } from '../data/types';

/** "Photo: Matt Gibbons, CC BY 2.0 (source)". Every part is optional except the creator. */
export function ImageCredit({ image }: { image: Image }) {
  return (
    <figcaption className="image-credit">
      Photo: {image.creator}
      {image.year ? `, ${image.year}` : ''}
      {image.license && (
        <>
          {' · '}
          {image.license_url ? (
            <a href={image.license_url} target="_blank" rel="noreferrer">
              {image.license}
            </a>
          ) : (
            image.license
          )}
        </>
      )}
      {image.source_url && (
        <>
          {' · '}
          <a href={image.source_url} target="_blank" rel="noreferrer">
            source
          </a>
        </>
      )}
    </figcaption>
  );
}
