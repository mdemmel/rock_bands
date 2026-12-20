/**
 * Merges atomic links into network edges: one edge per (type, pair), with
 * every piece of evidence kept. Undirected pairs are keyed in id order, so
 * A–B and B–A merge; directed pairs keep their order, so A→B and B→A stay
 * separate. Different types between the same pair stay separate edges.
 */
import type { Certainty } from '../schema.ts';
import type { LinkType } from '../linkTypes.ts';
import { strongest, type Evidence, type Link } from './links.ts';

export interface NetworkEdge {
  /** Stable key, e.g. "shared_member:byrds|crosby-stills-nash-young" or "songwriting:joni-mitchell>crosby-stills-nash-young". */
  id: string;
  type: LinkType;
  source: string;
  target: string;
  directed: boolean;
  /** Number of pieces of evidence. */
  weight: number;
  /** The best-supported evidence decides: an edge is uncertain only if all of it is. */
  certainty: Certainty;
  /** Earliest year in the evidence, when known. */
  year: number | null;
  evidence: Evidence[];
}

export function edgeKey(type: LinkType, source: string, target: string, directed: boolean): string {
  if (directed) return `${type}:${source}>${target}`;
  const [a, b] = [source, target].sort();
  return `${type}:${a}|${b}`;
}

export function aggregateLinks(links: Link[]): NetworkEdge[] {
  const edges = new Map<string, NetworkEdge>();
  for (const link of links) {
    const id = edgeKey(link.type, link.source, link.target, link.directed);
    let edge = edges.get(id);
    if (!edge) {
      const [source, target] = link.directed ? [link.source, link.target] : [link.source, link.target].sort() as [string, string];
      edge = { id, type: link.type, source, target, directed: link.directed, weight: 0, certainty: 'uncertain', year: null, evidence: [] };
      edges.set(id, edge);
    }
    edge.evidence.push(link.evidence);
  }
  for (const edge of edges.values()) {
    edge.weight = edge.evidence.length;
    edge.certainty = strongest(...edge.evidence.map((e) => e.certainty));
    const years = edge.evidence.map((e) => e.year).filter((y): y is number => y !== null);
    edge.year = years.length ? Math.min(...years) : null;
    edge.evidence.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  }
  return [...edges.values()].sort((a, b) => a.id.localeCompare(b.id));
}
