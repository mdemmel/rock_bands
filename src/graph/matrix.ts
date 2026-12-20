/**
 * The matrix view of the network: the same connections as the graph, as an
 * artist × artist grid. The grid is symmetric (a cell holds every visible
 * link between the two artists, whichever way it points). Pure, so tested
 * without a browser.
 */
import type { NetworkEdge } from '../data/derive/aggregate';
import type { DataIndex } from '../data/index';
import { LINK_TYPE_IDS } from '../data/linkTypes';
import type { Artist } from '../data/types';
import type { Adjacency } from './explore';

export type MatrixOrder = 'category' | 'name' | 'connections';

export const MATRIX_ORDERS: Record<MatrixOrder, string> = {
  category: 'Category',
  name: 'Name',
  connections: 'Most connected first',
};

/** Key for the cell of two artists, the same whichever order they come in. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The visible edges between two artists, in the canonical type order. */
export function cellEdges(adj: Adjacency, a: string, b: string): NetworkEdge[] {
  const edges = adj.links.get(a)?.get(b) ?? [];
  return [...edges].sort((x, y) => LINK_TYPE_IDS.indexOf(x.type) - LINK_TYPE_IDS.indexOf(y.type));
}

/**
 * The artists to show, in order. `ids` is the set to include (already limited
 * to a neighbourhood or to connected artists by the caller).
 */
export function orderArtists(data: DataIndex, adj: Adjacency, ids: ReadonlySet<string>, order: MatrixOrder): Artist[] {
  const artists = data.artists.filter((a) => ids.has(a.artist_id));
  const byName = (a: Artist, b: Artist) => data.sortKey(a).localeCompare(data.sortKey(b));
  if (order === 'name') return artists.sort(byName);
  if (order === 'connections') {
    const degree = (a: Artist) => adj.links.get(a.artist_id)?.size ?? 0;
    return artists.sort((a, b) => degree(b) - degree(a) || byName(a, b));
  }
  const rank = new Map(data.categories.map((c, i) => [c.category_id, i]));
  const categoryRank = (a: Artist) => rank.get(a.category_id ?? '') ?? data.categories.length;
  return artists.sort((a, b) => categoryRank(a) - categoryRank(b) || byName(a, b));
}

/** Number of artist pairs with at least one visible connection among `ids`. */
export function connectedPairs(adj: Adjacency, ids: ReadonlySet<string>): number {
  let n = 0;
  for (const id of ids) for (const other of adj.links.get(id)?.keys() ?? []) if (ids.has(other) && id < other) n++;
  return n;
}
