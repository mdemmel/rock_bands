/**
 * Graph questions the Network Explorer asks, answered over the connection
 * types currently switched on. Pure functions over NetworkEdge, so they are
 * tested without a browser. Direction is ignored: a path or neighbourhood
 * follows a cover from either end.
 */
import type { NetworkEdge } from '../data/derive/aggregate';
import type { LinkType } from '../data/linkTypes';

export interface Adjacency {
  /** artist id → neighbour id → the edges between the two (heaviest first). */
  links: Map<string, Map<string, NetworkEdge[]>>;
}

export function buildAdjacency(edges: readonly NetworkEdge[], visibleTypes: ReadonlySet<LinkType>): Adjacency {
  const links = new Map<string, Map<string, NetworkEdge[]>>();
  const add = (a: string, b: string, edge: NetworkEdge) => {
    let row = links.get(a);
    if (!row) links.set(a, (row = new Map()));
    const list = row.get(b);
    if (list) list.push(edge);
    else row.set(b, [edge]);
  };
  for (const edge of edges) {
    if (!visibleTypes.has(edge.type) || edge.source === edge.target) continue;
    add(edge.source, edge.target, edge);
    add(edge.target, edge.source, edge);
  }
  for (const row of links.values()) for (const list of row.values()) list.sort(byStrength);
  return { links };
}

const byStrength = (a: NetworkEdge, b: NetworkEdge) => b.weight - a.weight || a.id.localeCompare(b.id);

/** Neighbours in a stable order: most evidence first, then id. */
function neighbours(adj: Adjacency, id: string): string[] {
  const row = adj.links.get(id);
  if (!row) return [];
  const total = (n: string) => row.get(n)!.reduce((sum, e) => sum + e.weight, 0);
  return [...row.keys()].sort((a, b) => total(b) - total(a) || a.localeCompare(b));
}

/** The artist and everyone within `depth` steps of it. */
export function neighbourhood(adj: Adjacency, focus: string, depth: number): Set<string> {
  const seen = new Set([focus]);
  let frontier = [focus];
  for (let step = 0; step < depth; step++) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const n of neighbours(adj, id)) {
        if (!seen.has(n)) {
          seen.add(n);
          next.push(n);
        }
      }
    }
    frontier = next;
  }
  return seen;
}

/** Edges among a set of artists. */
export function edgesWithin(adj: Adjacency, ids: ReadonlySet<string>): Set<string> {
  const result = new Set<string>();
  for (const id of ids) {
    for (const [n, edges] of adj.links.get(id) ?? []) if (ids.has(n)) for (const e of edges) result.add(e.id);
  }
  return result;
}

export interface PathStep {
  from: string;
  to: string;
  /** The strongest edge between the two, used to explain the step. */
  edge: NetworkEdge;
  /** Every edge between the two (so all of them can be highlighted). */
  edges: NetworkEdge[];
}

/**
 * A shortest path (fewest steps) between two artists, or null when they are
 * not connected. Breadth-first with neighbours in a fixed order, so the same
 * data and types always give the same path, preferring well-evidenced links.
 */
export function shortestPath(adj: Adjacency, from: string, to: string): PathStep[] | null {
  if (from === to) return [];
  const previous = new Map<string, string>([[from, from]]);
  let frontier = [from];
  while (frontier.length > 0 && !previous.has(to)) {
    const next: string[] = [];
    for (const id of frontier) {
      for (const n of neighbours(adj, id)) {
        if (previous.has(n)) continue;
        previous.set(n, id);
        next.push(n);
      }
    }
    frontier = next;
  }
  if (!previous.has(to)) return null;
  const steps: PathStep[] = [];
  for (let at = to; at !== from; at = previous.get(at)!) {
    const prev = previous.get(at)!;
    const edges = adj.links.get(prev)!.get(at)!;
    steps.unshift({ from: prev, to: at, edge: edges[0]!, edges });
  }
  return steps;
}

/** Number of distinct artists each artist is connected to (degree centrality). */
export function connectionCounts(adj: Adjacency): Map<string, number> {
  return new Map([...adj.links].map(([id, row]) => [id, row.size]));
}

/** Node diameter in pixels when sized by connections: grows with the square root, so hubs don't swamp the picture. */
export function sizeForCount(count: number): number {
  return Math.round(Math.min(30 + 11 * Math.sqrt(count), 96));
}
