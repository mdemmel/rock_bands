import { describe, expect, it } from 'vitest';
import type { NetworkEdge } from '../src/data/derive/aggregate';
import type { LinkType } from '../src/data/linkTypes';
import { buildAdjacency, connectionCounts, edgesWithin, neighbourhood, shortestPath, sizeForCount } from '../src/graph/explore';
import { parseView, serializeView } from '../src/graph/viewState';

/** A — B — C — D, plus A — E (cover, directed E → A), plus F alone with a hidden-type link to D. */
function edge(type: LinkType, source: string, target: string, weight = 1): NetworkEdge {
  return { id: `${type}:${source}|${target}`, type, source, target, directed: type === 'covered', weight, certainty: 'confirmed', year: null, evidence: [] };
}
const EDGES = [
  edge('shared_member', 'a', 'b'),
  edge('collaboration', 'a', 'b', 3),
  edge('shared_member', 'b', 'c'),
  edge('songwriting', 'c', 'd'),
  edge('covered', 'e', 'a'),
  edge('rivalry', 'd', 'f'),
];
const ALL = new Set<LinkType>(['shared_member', 'collaboration', 'songwriting', 'covered']);

describe('neighbourhood', () => {
  const adj = buildAdjacency(EDGES, ALL);

  it('finds artists one and two steps away, ignoring direction', () => {
    expect([...neighbourhood(adj, 'a', 1)].sort()).toEqual(['a', 'b', 'e']);
    expect([...neighbourhood(adj, 'a', 2)].sort()).toEqual(['a', 'b', 'c', 'e']);
    expect([...neighbourhood(adj, 'e', 1)].sort()).toEqual(['a', 'e']);
  });

  it('uses only visible types, and an isolated artist is its own neighbourhood', () => {
    expect([...neighbourhood(adj, 'f', 2)]).toEqual(['f']);
    const onlyMembers = buildAdjacency(EDGES, new Set(['shared_member']));
    expect([...neighbourhood(onlyMembers, 'c', 2)].sort()).toEqual(['a', 'b', 'c']);
  });

  it('lists the edges among a set of artists', () => {
    expect([...edgesWithin(adj, new Set(['a', 'b']))].sort()).toEqual(['collaboration:a|b', 'shared_member:a|b']);
  });
});

describe('shortestPath', () => {
  const adj = buildAdjacency(EDGES, ALL);

  it('finds the fewest steps and explains each with its strongest edge', () => {
    const path = shortestPath(adj, 'e', 'd')!;
    expect(path.map((s) => `${s.from}>${s.to}`)).toEqual(['e>a', 'a>b', 'b>c', 'c>d']);
    expect(path[1]!.edge.type).toBe('collaboration'); // weight 3 beats weight 1
    expect(path[1]!.edges).toHaveLength(2);
  });

  it('returns null when there is no path with the visible types', () => {
    expect(shortestPath(adj, 'a', 'f')).toBeNull();
    expect(shortestPath(buildAdjacency(EDGES, new Set(['shared_member'])), 'a', 'd')).toBeNull();
  });

  it('is empty from an artist to itself', () => {
    expect(shortestPath(adj, 'a', 'a')).toEqual([]);
  });
});

describe('connection counts', () => {
  it('counts distinct neighbours, not edges', () => {
    const counts = connectionCounts(buildAdjacency(EDGES, ALL));
    expect(counts.get('a')).toBe(2); // b (two edges) and e
    expect(counts.get('f')).toBeUndefined();
  });

  it('grows node size with the square root, up to a cap', () => {
    expect(sizeForCount(0)).toBe(30);
    expect(sizeForCount(4)).toBe(52);
    expect(sizeForCount(100)).toBe(96);
  });
});

describe('view in the address', () => {
  const defaults = new Set<LinkType>(['shared_member', 'covered']);
  const exists = (id: string) => ['eagles', 'joni-mitchell'].includes(id);
  const roundTrip = (query: string) => serializeView(parseView(new URLSearchParams(query), defaults, exists), defaults).toString();

  it('leaves defaults out', () => {
    expect(roundTrip('')).toBe('');
    expect(roundTrip('types=covered,shared_member')).toBe('');
  });

  it('keeps types, focus, depth, path, size and isolated', () => {
    expect(roundTrip('types=covered&focus=eagles&depth=2&size=connections&isolated=0')).toBe(
      'types=covered&focus=eagles&depth=2&size=connections&isolated=0',
    );
    expect(roundTrip('path=eagles,joni-mitchell')).toBe('path=eagles%2Cjoni-mitchell');
    expect(roundTrip('types=none')).toBe('types=none');
  });

  it('keeps the matrix view and its order', () => {
    expect(roundTrip('view=matrix&order=connections')).toBe('view=matrix&order=connections');
    expect(roundTrip('view=graph&order=category')).toBe('');
    expect(roundTrip('view=bogus&order=bogus')).toBe('');
  });

  it('ignores unknown artists and types, and a path wins over a focus', () => {
    expect(roundTrip('focus=nobody&types=shared_member,bogus')).toBe('types=shared_member');
    expect(roundTrip('path=eagles,nobody')).toBe('');
    expect(roundTrip('focus=eagles&path=eagles,joni-mitchell')).toBe('path=eagles%2Cjoni-mitchell');
  });
});
