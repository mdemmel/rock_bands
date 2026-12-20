import { Link } from 'react-router';
import { useData } from '../../context/DataContext';
import { formatYears, type MemberEntry } from '../../data/index';
import { Cite, CertaintyNote } from './Citations';

/** Band members with roles, years, and links to their other bands. */
export function MemberList({ members }: { members: MemberEntry[] }) {
  const data = useData();
  // Reserve a photo slot only when someone in the list has a photo.
  const anyPhoto = members.some((m) => data.image(m.person.image_id));
  return (
    <ul className="member-list">
      {members.map(({ person, stints, founding, otherArtists }) => {
        const image = data.image(person.image_id);
        const roles = [...new Set(stints.map((s) => s.role).filter(Boolean))].join('; ');
        const years = stints.map((s) => formatYears(s.start_year, s.end_year)).filter(Boolean).join(', ');
        const life = formatYears(person.birth_year, person.death_year);
        // Stints often share a note; show each note once.
        const notes = [...new Set(stints.map((s) => s.notes).filter((n): n is string => Boolean(n)))];
        return (
          <li key={person.person_id} className="member">
            {image ? (
              <img className="member__photo" src={`${import.meta.env.BASE_URL}images/${image.file}`} alt={image.alt_text} loading="lazy" />
            ) : (
              anyPhoto && <span className="member__photo member__photo--empty" aria-hidden="true" />
            )}
            <div className="member__body">
              <p className="member__name">
                {person.name}
                {life && <span className="member__life"> ({life})</span>}
                {founding && <span className="member__tag">founding member</span>}
              </p>
              <p className="member__meta">
                {[roles, years].filter(Boolean).join(' · ')}
                <Cite ids={stints.flatMap((s) => s.source_ids)} />
                {stints.map((s) => (
                  <CertaintyNote key={s.membership_id} certainty={s.certainty} />
                ))}
              </p>
              {notes.length > 0 && <p className="member__notes">{notes.join(' ')}</p>}
              {otherArtists.length > 0 && (
                <p className="member__also">
                  Also:{' '}
                  {otherArtists.map((a, i) => (
                    <span key={a.artist_id}>
                      {i > 0 && ', '}
                      <Link to={`/artists/${a.artist_id}`}>{a.name}</Link>
                      {data.soloPersonOf(a.artist_id)?.person_id === person.person_id && ' (solo)'}
                    </span>
                  ))}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
