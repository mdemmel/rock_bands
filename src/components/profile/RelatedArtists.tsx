import { LINK_TYPES, LINK_TYPE_IDS } from '../../data/linkTypes';
import type { RelatedEntry } from '../../data/index';
import type { Artist } from '../../data/types';
import { ArtistCard } from '../ArtistCard';
import { EmptyState } from '../EmptyState';
import { CertaintyNote } from './Citations';

const MAX_EVIDENCE = 2;

/**
 * One row per related artist, listing each kind of connection with the
 * evidence that explains it. Uses the same edges as the network. Artists with
 * the most evidence come first.
 */
export function RelatedArtists({ related, artistName }: { related: RelatedEntry[]; artistName: string }) {
  if (related.length === 0) {
    return (
      <EmptyState title="No documented connections yet.">
        <p>Connections appear here once members, credits or relationships linking {artistName} to other artists are added to the data.</p>
      </EmptyState>
    );
  }

  const byArtist = new Map<string, { artist: Artist; entries: RelatedEntry[]; weight: number }>();
  for (const entry of related) {
    const group = byArtist.get(entry.artist.artist_id) ?? { artist: entry.artist, entries: [], weight: 0 };
    group.entries.push(entry);
    group.weight += entry.edge.weight;
    byArtist.set(entry.artist.artist_id, group);
  }
  const groups = [...byArtist.values()].sort((a, b) => b.weight - a.weight || a.artist.name.localeCompare(b.artist.name));
  const typeOrder = (e: RelatedEntry) => LINK_TYPE_IDS.indexOf(e.edge.type);

  return (
    <ul className="related">
      {groups.map(({ artist, entries }) => (
        <li key={artist.artist_id} className="related__item">
          <ArtistCard artist={artist} compact />
          <div className="related__links">
            {[...entries].sort((a, b) => typeOrder(a) - typeOrder(b)).map(({ edge }) => {
              const extra = edge.evidence.length - MAX_EVIDENCE;
              return (
                <div key={edge.id} className="related__link">
                  <p className="related__type">{LINK_TYPES[edge.type].label}</p>
                  <ul className="related__evidence">
                    {edge.evidence.slice(0, MAX_EVIDENCE).map((ev, i) => (
                      <li key={i}>
                        {ev.summary}
                        {ev.via && ev.via.length > 0 && <span className="related__via"> Via {ev.via.join(' and ')}.</span>}
                        {ev.year_inferred && (
                          <span
                            className="related__inferred"
                            title="The band this person was in at the time isn’t recorded, so all of their bands are linked."
                          >
                            {' '}
                            (band at the time inferred)
                          </span>
                        )}
                        <CertaintyNote certainty={ev.certainty} />
                      </li>
                    ))}
                    {extra > 0 && <li className="related__more">and {extra} more</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </li>
      ))}
    </ul>
  );
}
