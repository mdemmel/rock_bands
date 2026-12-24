/**
 * The artist adjacency matrix A, built from the network edges of the
 * connection types switched on.
 *
 * - Index k is the k-th artist in artists.csv row order (the "original"
 *   ordering), optionally leaving out artists with no visible connection.
 * - An undirected connection of type t between i and j contributes t to
 *   both cells (i, j) and (j, i); a directed one i → j only to (i, j).
 * - a_ij is the number of distinct types in cell (i, j) ("count"), or 1 if
 *   there is any ("binary"). Evidence counts do not enter A.
 * - There are no self-connections, so diag(A) = 0.
 */
import type { NetworkEdge } from '../data/derive/aggregate';
import { LINK_TYPE_IDS, type LinkType } from '../data/linkTypes';
import type { Artist } from '../data/types';
import { cscFromTriplets, type Csc } from './sparse';

export type Weighting = 'count' | 'binary';

export interface ArtistMatrix {
  /** Row/column k is artists[k]. */
  artists: Artist[];
  A: Csc;
  /** The connection types in cell (i, j), keyed i * n + j, in canonical type order. */
  cellTypes: Map<number, LinkType[]>;
}

export function buildArtistMatrix(
  allArtists: readonly Artist[],
  edges: readonly NetworkEdge[],
  types: ReadonlySet<LinkType>,
  options: { weighting: Weighting; includeIsolated: boolean },
): ArtistMatrix {
  const visible = edges.filter((e) => types.has(e.type) && e.source !== e.target);
  const connected = new Set(visible.flatMap((e) => [e.source, e.target]));
  const artists = allArtists.filter((a) => options.includeIsolated || connected.has(a.artist_id));
  const n = artists.length;
  const index = new Map(artists.map((a, k) => [a.artist_id, k]));

  const cells = new Map<number, Set<LinkType>>();
  const add = (i: number, j: number, t: LinkType) => {
    const key = i * n + j;
    let set = cells.get(key);
    if (!set) cells.set(key, (set = new Set()));
    set.add(t);
  };
  for (const e of visible) {
    const i = index.get(e.source);
    const j = index.get(e.target);
    if (i === undefined || j === undefined) continue;
    add(i, j, e.type);
    if (!e.directed) add(j, i, e.type);
  }

  const cellTypes = new Map<number, LinkType[]>();
  const triplets = [];
  for (const [key, set] of cells) {
    cellTypes.set(key, LINK_TYPE_IDS.filter((t) => set.has(t)));
    triplets.push({ i: Math.floor(key / n), j: key % n, v: options.weighting === 'binary' ? 1 : set.size });
  }
  return { artists, A: cscFromTriplets(n, triplets), cellTypes };
}
