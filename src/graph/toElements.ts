/**
 * Turns the dataset into Cytoscape elements. Pure, so it is unit-tested
 * without a browser. Every edge is always present; the canvas hides edges of
 * switched-off types with a class, so nodes never move when types are toggled.
 */
import type { ElementDefinition } from 'cytoscape';
import type { DataIndex } from '../data/index';
import type { Dataset } from '../data/types';
import { LINK_TYPE_IDS, type LinkType } from '../data/linkTypes';
import { NODE_SIZE, UNCONNECTED_SIZE } from './style';

export interface NodeData {
  id: string;
  label: string;
  category: string | null;
  color: string;
  /** URL of the photo, if any. */
  image: string | null;
  /** True when the artist has no connections of any type. */
  unconnected: boolean;
  /** Diameter in pixels (changed when sizing by connections). */
  size: number;
}

export interface EdgeData {
  id: string;
  source: string;
  target: string;
  type: LinkType;
  weight: number;
  /** Drawn width in pixels, growing gently with the amount of evidence. */
  width: number;
}

const UNCATEGORIZED = '#B8B0A0';

export function edgeWidth(weight: number): number {
  return Math.min(2.4 + Math.log2(weight) * 1.4, 7);
}

export function toElements(index: DataIndex, imageBase = '/'): ElementDefinition[] {
  const connected = new Set(index.dataset.edges.flatMap((e) => [e.source, e.target]));
  const nodes: ElementDefinition[] = index.artists.map((artist) => {
    const image = index.imageFor(artist);
    const data: NodeData = {
      id: artist.artist_id,
      label: artist.name,
      category: artist.category_id,
      color: index.category(artist.category_id)?.color ?? UNCATEGORIZED,
      image: image ? `${imageBase}images/${image.file}` : null,
      unconnected: !connected.has(artist.artist_id),
      size: connected.has(artist.artist_id) ? NODE_SIZE : UNCONNECTED_SIZE,
    };
    const classes = [image ? 'has-image' : '', data.unconnected ? 'unconnected' : ''].filter(Boolean).join(' ');
    return { group: 'nodes', data, classes };
  });
  const edges: ElementDefinition[] = index.dataset.edges.map((edge) => {
    const data: EdgeData = {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: edge.type,
      weight: edge.weight,
      width: edgeWidth(edge.weight),
    };
    const classes = [
      `type-${edge.type}`,
      edge.directed ? 'directed' : '',
      edge.certainty === 'uncertain' ? 'uncertain' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return { group: 'edges', data, classes };
  });
  return [...nodes, ...edges];
}

/** The link types that occur in the data, with how many edges each has. */
export function linkTypeCounts(index: DataIndex): Map<LinkType, number> {
  const counts = new Map<LinkType, number>();
  for (const e of index.dataset.edges) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  return counts;
}

/** A connection type needs at least this many links to appear in the network. */
export const MIN_LINKS_PER_TYPE = 3;

/**
 * The dataset as the Network page sees it: connection types with fewer than
 * MIN_LINKS_PER_TYPE links are left out (they stay on artist profiles).
 */
export function withoutRareLinkTypes(dataset: Dataset): Dataset {
  const counts = new Map<LinkType, number>();
  for (const e of dataset.edges) counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  const edges = dataset.edges.filter((e) => (counts.get(e.type) ?? 0) >= MIN_LINKS_PER_TYPE);
  return edges.length === dataset.edges.length ? dataset : { ...dataset, edges };
}

/** linkTypeCounts in the canonical type order, for the Connections checklist. */
export function orderedTypeCounts(index: DataIndex): Map<LinkType, number> {
  const counts = linkTypeCounts(index);
  return new Map(LINK_TYPE_IDS.filter((t) => counts.has(t)).map((t) => [t, counts.get(t)!]));
}
