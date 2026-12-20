/**
 * Lookups over the dataset for the UI. Pure: createIndex(dataset) builds every
 * map once, so components never scan tables themselves. The app passes the
 * real dataset in through DataContext; tests pass a small fixture.
 */
import type { NetworkEdge } from './derive/aggregate.ts';
import type {
  Artist,
  Category,
  Credit,
  Dataset,
  Fact,
  Image,
  Membership,
  Person,
  Song,
  Source,
} from './types.ts';

export interface MemberEntry {
  person: Person;
  /** All of this person's stints in the artist, earliest first. */
  stints: Membership[];
  founding: boolean;
  /** Other artists this person belongs to (bands and solo career). */
  otherArtists: Artist[];
}

export interface RelatedEntry {
  artist: Artist;
  edge: NetworkEdge;
  /** For directed edges: does the edge point from this artist to the other one? */
  outgoing: boolean;
}

export interface DataIndex {
  dataset: Dataset;
  categories: Category[];
  /** Every artist, sorted by sort name. */
  artists: Artist[];
  artist(id: string): Artist | undefined;
  person(id: string): Person | undefined;
  song(id: string): Song | undefined;
  category(id: string | null): Category | undefined;
  image(id: string | null): Image | undefined;
  source(id: string): Source | undefined;
  /** Sort key: sort_name, or the name without a leading "The". */
  sortKey(artist: Artist): string;
  /** The artist's photo, or for a solo artist the photo of the person. */
  imageFor(artist: Artist): Image | undefined;
  membersOf(artistId: string): MemberEntry[];
  /** The person whose solo career this artist is, if any. */
  soloPersonOf(artistId: string): Person | undefined;
  /** Bands a person belongs to, except `exceptArtistId`, with their stints. */
  bandsOf(personId: string, exceptArtistId?: string): { artist: Artist; stints: Membership[] }[];
  /** Songs by the artist: essential first, then by year. */
  songsOf(artistId: string): Song[];
  creditsOf(songId: string): Credit[];
  /** Recordings that cover this song. */
  coversOf(songId: string): Song[];
  factsOf(artistId: string): Fact[];
  edgesOf(artistId: string): NetworkEdge[];
  /** Related artists, one entry per edge, ordered by weight then name. */
  relatedTo(artistId: string): RelatedEntry[];
  /** Decades (1960, 1970, …) the artist was active in; empty when unknown. */
  decadesOf(artist: Artist): number[];
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const byStart = (a: Membership, b: Membership) => (a.start_year ?? 9999) - (b.start_year ?? 9999);

export function createIndex(dataset: Dataset, options: { currentYear?: number } = {}): DataIndex {
  const { tables, edges } = dataset;
  const currentYear = options.currentYear ?? new Date().getFullYear();

  const artistMap = new Map(tables.artists.map((a) => [a.artist_id, a]));
  const personMap = new Map(tables.people.map((p) => [p.person_id, p]));
  const songMap = new Map(tables.songs.map((s) => [s.song_id, s]));
  const categoryMap = new Map(tables.categories.map((c) => [c.category_id, c]));
  const imageMap = new Map(tables.images.map((i) => [i.image_id, i]));
  const sourceMap = new Map(tables.sources.map((s) => [s.source_id, s]));
  const soloPerson = new Map(
    tables.people.filter((p) => p.solo_artist_id).map((p) => [p.solo_artist_id!, p]),
  );

  const membershipsByArtist = new Map<string, Membership[]>();
  const membershipsByPerson = new Map<string, Membership[]>();
  for (const m of tables.memberships) {
    push(membershipsByArtist, m.artist_id, m);
    push(membershipsByPerson, m.person_id, m);
  }
  const songsByArtist = new Map<string, Song[]>();
  const covers = new Map<string, Song[]>();
  for (const s of tables.songs) {
    push(songsByArtist, s.artist_id, s);
    if (s.original_song_id) push(covers, s.original_song_id, s);
  }
  const creditsBySong = new Map<string, Credit[]>();
  for (const c of tables.credits) push(creditsBySong, c.song_id, c);
  const factsByArtist = new Map<string, Fact[]>();
  for (const f of tables.facts) push(factsByArtist, f.artist_id, f);
  const edgesByArtist = new Map<string, NetworkEdge[]>();
  for (const e of edges) {
    push(edgesByArtist, e.source, e);
    push(edgesByArtist, e.target, e);
  }

  const sortKey = (a: Artist) => (a.sort_name ?? a.name.replace(/^the\s+/i, '')).toLocaleLowerCase();
  const artists = [...tables.artists].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

  const bandsOf = (personId: string, exceptArtistId?: string) => {
    const groups = new Map<string, Membership[]>();
    for (const m of [...(membershipsByPerson.get(personId) ?? [])].sort(byStart)) {
      if (m.artist_id !== exceptArtistId) push(groups, m.artist_id, m);
    }
    return [...groups].flatMap(([id, stints]) => {
      const artist = artistMap.get(id);
      return artist ? [{ artist, stints }] : [];
    });
  };

  const index: DataIndex = {
    dataset,
    categories: tables.categories,
    artists,
    artist: (id) => artistMap.get(id),
    person: (id) => personMap.get(id),
    song: (id) => songMap.get(id),
    category: (id) => (id ? categoryMap.get(id) : undefined),
    image: (id) => (id ? imageMap.get(id) : undefined),
    source: (id) => sourceMap.get(id),
    sortKey,

    imageFor(artist) {
      return index.image(artist.image_id) ?? index.image(soloPerson.get(artist.artist_id)?.image_id ?? null);
    },

    membersOf(artistId) {
      const groups = new Map<string, Membership[]>();
      for (const m of membershipsByArtist.get(artistId) ?? []) push(groups, m.person_id, m);
      const entries: MemberEntry[] = [];
      for (const [personId, stints] of groups) {
        const person = personMap.get(personId);
        if (!person) continue;
        stints.sort(byStart);
        const others = bandsOf(personId, artistId).map((b) => b.artist);
        const solo = person.solo_artist_id ? artistMap.get(person.solo_artist_id) : undefined;
        if (solo && solo.artist_id !== artistId) others.push(solo);
        entries.push({ person, stints, founding: stints.some((s) => s.is_founding === true), otherArtists: others });
      }
      return entries.sort(
        (a, b) =>
          Number(b.founding) - Number(a.founding) ||
          (a.stints[0]!.start_year ?? 9999) - (b.stints[0]!.start_year ?? 9999) ||
          a.person.name.localeCompare(b.person.name),
      );
    },

    soloPersonOf: (artistId) => soloPerson.get(artistId),
    bandsOf,

    songsOf(artistId) {
      return [...(songsByArtist.get(artistId) ?? [])].sort(
        (a, b) =>
          Number(b.is_essential === true) - Number(a.is_essential === true) ||
          (a.year ?? 9999) - (b.year ?? 9999) ||
          a.title.localeCompare(b.title),
      );
    },

    creditsOf: (songId) => creditsBySong.get(songId) ?? [],
    coversOf: (songId) => covers.get(songId) ?? [],
    factsOf: (artistId) => factsByArtist.get(artistId) ?? [],
    edgesOf: (artistId) => edgesByArtist.get(artistId) ?? [],

    relatedTo(artistId) {
      const entries: RelatedEntry[] = [];
      for (const edge of edgesByArtist.get(artistId) ?? []) {
        const otherId = edge.source === artistId ? edge.target : edge.source;
        const artist = artistMap.get(otherId);
        if (artist) entries.push({ artist, edge, outgoing: edge.source === artistId });
      }
      return entries.sort((a, b) => b.edge.weight - a.edge.weight || sortKey(a.artist).localeCompare(sortKey(b.artist)));
    },

    decadesOf(artist) {
      if (artist.active_start === null) return [];
      const end = Math.min(artist.active_end ?? currentYear, currentYear);
      const decades: number[] = [];
      for (let d = Math.floor(artist.active_start / 10) * 10; d <= end; d += 10) decades.push(d);
      return decades;
    },
  };
  return index;
}

/** "1964–1967", "1973–", "1991", or "" when unknown. */
export { yearRange as formatYears } from './derive/links.ts';
