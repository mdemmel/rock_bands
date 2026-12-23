/**
 * Derives atomic artist-to-artist links from the tables. Pure: tables in,
 * links out. Each link carries one piece of evidence pointing back to the
 * rows (and sources) behind it; aggregate.ts merges them into network edges.
 *
 * Rules (see the plan, §3):
 *   shared_member     a person belongs to both artists (a solo career counts)
 *   recording_credit  a performer/guest/producer/engineer credit on A's song,
 *                     by someone then in B (not then in A) → B → A
 *   songwriting       the same for songwriter credits → B → A
 *   covered           songs.original_song_id: cover artist → original artist
 *   relationships     artist rows pass through; a person end is lifted to
 *                     that person's artists. Self-pairs are dropped.
 *   romantic (shared partner)
 *                     two people who each dated or married the same person
 *                     (romantic or married rows) link their artists as
 *                     romantic, even when that partner is not a musician.
 */
import type { Certainty } from '../schema.ts';
import type { Artist, Membership, Person, Song, Tables } from '../types.ts';
import { LINK_TYPES, type LinkType } from '../linkTypes.ts';

export type EvidenceKind = 'membership' | 'credit' | 'cover' | 'relationship' | 'shared_partner';

export interface Evidence {
  kind: EvidenceKind;
  /** One plain-English sentence explaining the link. */
  summary: string;
  certainty: Certainty;
  source_ids: string[];
  /** Earliest year the evidence refers to, when known. */
  year: number | null;
  person_ids: string[];
  song_id?: string;
  credit_id?: string;
  relationship_id?: string;
  /** For a shared partner: the two romantic/married rows behind the link. */
  relationship_ids?: string[];
  membership_ids?: string[];
  /** For relationships between people: who the link runs through, e.g. "Steve Perry (formerly of Journey)". */
  via?: string[];
  /**
   * True when the person's band at the time could not be pinned down by
   * year, so the link uses all of their bands.
   */
  year_inferred?: boolean;
}

export interface Link {
  type: LinkType;
  source: string;
  target: string;
  directed: boolean;
  evidence: Evidence;
}

const CERTAINTY_RANK: Record<Certainty, number> = { uncertain: 0, reported: 1, confirmed: 2 };

/** The least certain of several certainties (a chain is as weak as its weakest link). */
export function weakest(...values: Certainty[]): Certainty {
  return values.reduce((a, b) => (CERTAINTY_RANK[b] < CERTAINTY_RANK[a] ? b : a), 'confirmed');
}

/** The most certain of several certainties. */
export function strongest(...values: Certainty[]): Certainty {
  return values.reduce((a, b) => (CERTAINTY_RANK[b] > CERTAINTY_RANK[a] ? b : a), 'uncertain');
}

export function yearRange(start: number | null, end: number | null): string {
  if (start === null && end === null) return '';
  if (start === end) return String(start);
  return `${start ?? '?'}–${end ?? ''}`;
}

const unique = (ids: string[]) => [...new Set(ids)];

/** One of a person's artist identities: a band membership or their solo career. */
export interface Affiliation {
  artist_id: string;
  membership: Membership | null;
}

export interface Lookup {
  artist: Map<string, Artist>;
  person: Map<string, Person>;
  song: Map<string, Song>;
  membershipsOf: Map<string, Membership[]>;
}

export function buildLookup(tables: Tables): Lookup {
  const membershipsOf = new Map<string, Membership[]>();
  for (const m of tables.memberships) {
    membershipsOf.set(m.person_id, [...(membershipsOf.get(m.person_id) ?? []), m]);
  }
  return {
    artist: new Map(tables.artists.map((a) => [a.artist_id, a])),
    person: new Map(tables.people.map((p) => [p.person_id, p])),
    song: new Map(tables.songs.map((s) => [s.song_id, s])),
    membershipsOf,
  };
}

function activeIn(m: Membership, year: number): boolean {
  return (m.start_year === null || m.start_year <= year) && (m.end_year === null || year <= m.end_year);
}

/**
 * The artists a person belongs to: their memberships plus their solo career.
 *
 * With a year, only memberships active that year; a solo career always counts
 * as active. Only when the person had neither (e.g. Alan Parsons engineering
 * in 1973, before his Project existed) are all their bands returned, with
 * `inferred` set so the link can say "later of" / "formerly of".
 */
export function artistsOf(
  lookup: Lookup,
  personId: string,
  year: number | null = null,
): { affiliations: Affiliation[]; inferred: boolean } {
  const memberships = lookup.membershipsOf.get(personId) ?? [];
  const solo = lookup.person.get(personId)?.solo_artist_id ?? null;
  const all: Affiliation[] = memberships.map((m) => ({ artist_id: m.artist_id, membership: m }));
  let chosen = all;
  let inferred = false;
  if (year !== null) {
    const active = all.filter((a) => activeIn(a.membership!, year));
    if (active.length > 0 || solo) chosen = active;
    else inferred = all.length > 0;
  }
  if (solo && !chosen.some((a) => a.artist_id === solo)) chosen = [...chosen, { artist_id: solo, membership: null }];
  // One entry per artist (a person can have several stints in one band).
  const seen = new Set<string>();
  return {
    affiliations: chosen.filter((a) => (seen.has(a.artist_id) ? false : (seen.add(a.artist_id), true))),
    inferred,
  };
}

const CREDIT_PHRASE: Record<string, string> = {
  performer: 'played on',
  guest_performer: 'guested on',
  producer: 'produced',
  engineer: 'engineered',
  songwriter: 'wrote',
};

export function deriveLinks(tables: Tables): Link[] {
  const lookup = buildLookup(tables);
  const links: Link[] = [];
  const artistName = (id: string) => lookup.artist.get(id)?.name ?? id;
  const personName = (id: string) => lookup.person.get(id)?.name ?? id;
  /** "Steve Perry (formerly of Journey)": a person seen through one of their artists at a given year. */
  const via = (personId: string, a: Affiliation, year: number | null) => {
    const m = a.membership;
    if (!m) return personName(personId);
    const when =
      year === null
        ? ''
        : m.start_year !== null && m.start_year > year
          ? 'later '
          : m.end_year !== null && m.end_year < year
            ? 'formerly '
            : 'then ';
    return `${personName(personId)} (${when}of ${artistName(a.artist_id)})`;
  };
  const push = (type: LinkType, source: string, target: string, evidence: Evidence) => {
    if (source === target) return;
    if (!lookup.artist.has(source) || !lookup.artist.has(target)) return;
    links.push({ type, source, target, directed: LINK_TYPES[type].directed, evidence });
  };

  // Shared members (including a person's solo career). A person can have
  // several stints in one band; all of them are evidence for the pair.
  for (const person of tables.people) {
    const byArtist = new Map<string, Membership[]>();
    for (const m of lookup.membershipsOf.get(person.person_id) ?? []) {
      byArtist.set(m.artist_id, [...(byArtist.get(m.artist_id) ?? []), m]);
    }
    if (person.solo_artist_id && !byArtist.has(person.solo_artist_id)) byArtist.set(person.solo_artist_id, []);
    const ids = [...byArtist.keys()];
    const stints = (artistId: string) => {
      const ms = byArtist.get(artistId)!;
      if (ms.length === 0) return `${artistName(artistId)} (solo)`;
      const years = ms.map((m) => yearRange(m.start_year, m.end_year)).filter(Boolean);
      return years.length ? `${artistName(artistId)} (${years.join(', ')})` : artistName(artistId);
    };
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i]!;
        const b = ids[j]!;
        const ms = [...byArtist.get(a)!, ...byArtist.get(b)!];
        const years = ms.map((m) => m.start_year).filter((y): y is number => y !== null);
        push('shared_member', a, b, {
          kind: 'membership',
          summary: `${person.name}: ${stints(a)} and ${stints(b)}.`,
          certainty: weakest(...ms.map((m) => m.certainty)),
          source_ids: unique(ms.length ? ms.flatMap((m) => m.source_ids) : person.source_ids),
          year: years.length ? Math.min(...years) : null,
          person_ids: [person.person_id],
          membership_ids: ms.map((m) => m.membership_id),
        });
      }
    }
  }

  // Recording and songwriting credits.
  for (const credit of tables.credits) {
    const song = lookup.song.get(credit.song_id);
    if (!song) continue;
    const songwriting = credit.credit_type === 'songwriter';
    // A credit from someone in the performing artist at the time is in-house.
    const ownSolo = lookup.person.get(credit.person_id)?.solo_artist_id === song.artist_id;
    const memberThen = (lookup.membershipsOf.get(credit.person_id) ?? []).some(
      (m) => m.artist_id === song.artist_id && (song.year === null || activeIn(m, song.year)),
    );
    if (ownSolo || memberThen) continue;
    const { affiliations, inferred } = artistsOf(lookup, credit.person_id, song.year);
    const yearInferred = inferred || song.year === null;
    for (const a of affiliations) {
      const detail = credit.detail ? `, ${credit.detail}` : '';
      const when = song.year ? ` (${song.year})` : '';
      push(songwriting ? 'songwriting' : 'recording_credit', a.artist_id, song.artist_id, {
        kind: 'credit',
        summary: `${via(credit.person_id, a, song.year)} ${CREDIT_PHRASE[credit.credit_type]} “${song.title}” by ${artistName(song.artist_id)}${when}${detail}.`,
        certainty: weakest(credit.certainty, a.membership?.certainty ?? 'confirmed'),
        source_ids: unique([...credit.source_ids, ...(a.membership?.source_ids ?? [])]),
        year: song.year,
        person_ids: [credit.person_id],
        song_id: song.song_id,
        credit_id: credit.credit_id,
        ...(yearInferred ? { year_inferred: true } : {}),
      });
    }
  }

  // Covers.
  for (const song of tables.songs) {
    if (!song.original_song_id) continue;
    const original = lookup.song.get(song.original_song_id);
    if (!original) continue;
    const when = (y: number | null) => (y ? ` (${y})` : '');
    push('covered', song.artist_id, original.artist_id, {
      kind: 'cover',
      summary: `${artistName(song.artist_id)} recorded “${song.title}”${when(song.year)}, first recorded by ${artistName(original.artist_id)}${when(original.year)}.`,
      certainty: 'confirmed',
      source_ids: unique([...song.source_ids, ...original.source_ids]),
      year: song.year,
      person_ids: [],
      song_id: song.song_id,
    });
  }

  // Hand-entered relationships; person ends become that person's artists.
  for (const rel of tables.relationships) {
    const year = rel.start_year;
    const ends = (kind: string, id: string): { ids: string[]; via: Map<string, string>; inferred: boolean } => {
      if (kind === 'artist') return { ids: [id], via: new Map(), inferred: false };
      const r = artistsOf(lookup, id, year);
      return {
        ids: r.affiliations.map((a) => a.artist_id),
        // A person's own solo career needs no "via" note.
        via: new Map(r.affiliations.filter((a) => a.membership).map((a) => [a.artist_id, via(id, a, year)])),
        inferred: r.inferred,
      };
    };
    const from = ends(rel.from_kind, rel.from_id);
    const to = ends(rel.to_kind, rel.to_id);
    const nameOf = (kind: string, id: string) => (kind === 'artist' ? artistName(id) : personName(id));
    const label = LINK_TYPES[rel.relationship_type].label.toLowerCase();
    const summary =
      rel.description ?? `${nameOf(rel.from_kind, rel.from_id)} and ${nameOf(rel.to_kind, rel.to_id)}: ${label}.`;
    const persons = [rel.from_kind === 'person' ? rel.from_id : null, rel.to_kind === 'person' ? rel.to_id : null].filter(
      (p): p is string => p !== null,
    );
    const seen = new Set<string>();
    for (const s of from.ids) {
      for (const t of to.ids) {
        const pair = LINK_TYPES[rel.relationship_type].directed ? `${s}>${t}` : [s, t].sort().join('|');
        if (seen.has(pair)) continue;
        seen.add(pair);
        push(rel.relationship_type, s, t, {
          kind: 'relationship',
          summary,
          certainty: rel.certainty,
          source_ids: rel.source_ids,
          year,
          person_ids: persons,
          relationship_id: rel.relationship_id,
          ...(from.via.size || to.via.size
            ? { via: [from.via.get(s), to.via.get(t)].filter((v): v is string => v !== undefined) }
            : {}),
          ...(from.inferred || to.inferred ? { year_inferred: true } : {}),
        });
      }
    }
  }

  // Shared partners: two people who each had a romantic or married
  // relationship with the same person. Lifted to their artists as "romantic".
  const PARTNER_TYPES = new Set(['romantic', 'married']);
  const partnersOf = new Map<string, { partner: string; rel: (typeof tables.relationships)[number] }[]>();
  for (const rel of tables.relationships) {
    if (!PARTNER_TYPES.has(rel.relationship_type) || rel.from_kind !== 'person' || rel.to_kind !== 'person') continue;
    for (const [hub, partner] of [
      [rel.to_id, rel.from_id],
      [rel.from_id, rel.to_id],
    ] as const) {
      partnersOf.set(hub, [...(partnersOf.get(hub) ?? []), { partner, rel }]);
    }
  }
  const tie = (rel: (typeof tables.relationships)[number]) => {
    const kind = rel.relationship_type === 'married' ? 'married' : 'together';
    const years = yearRange(rel.start_year, rel.end_year);
    return years ? `${kind} ${years}` : kind;
  };
  for (const [hub, entries] of partnersOf) {
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        const x = entries[i]!;
        const y = entries[j]!;
        if (x.partner === y.partner) continue;
        const ax = artistsOf(lookup, x.partner, x.rel.start_year);
        const ay = artistsOf(lookup, y.partner, y.rel.start_year);
        const years = [x.rel.start_year, y.rel.start_year].filter((v): v is number => v !== null);
        const summary = `${personName(hub)} was the partner of both ${personName(x.partner)} (${tie(x.rel)}) and ${personName(y.partner)} (${tie(y.rel)}).`;
        const seen = new Set<string>();
        for (const a of ax.affiliations) {
          for (const b of ay.affiliations) {
            const pair = [a.artist_id, b.artist_id].sort().join('|');
            if (seen.has(pair)) continue;
            seen.add(pair);
            const viaA = a.membership ? via(x.partner, a, x.rel.start_year) : null;
            const viaB = b.membership ? via(y.partner, b, y.rel.start_year) : null;
            const vias = [viaA, viaB].filter((v): v is string => v !== null);
            push('romantic', a.artist_id, b.artist_id, {
              kind: 'shared_partner',
              summary,
              certainty: weakest(x.rel.certainty, y.rel.certainty),
              source_ids: unique([...x.rel.source_ids, ...y.rel.source_ids]),
              year: years.length ? Math.min(...years) : null,
              person_ids: [x.partner, y.partner, hub],
              relationship_ids: [x.rel.relationship_id, y.rel.relationship_id],
              ...(vias.length ? { via: vias } : {}),
              ...(ax.inferred || ay.inferred ? { year_inferred: true } : {}),
            });
          }
        }
      }
    }
  }

  return links;
}
