import { describe, expect, it } from 'vitest';
import type { NetworkEdge } from '../src/data/derive/aggregate';
import type { LinkType } from '../src/data/linkTypes';
import type { Artist } from '../src/data/types';
import { buildArtistMatrix } from '../src/lab/adjacency';
import { numericalRank, singularValues } from '../src/lab/dense';
import { cscFromTriplets, get, identity, nnz, transpose, type Triplet } from '../src/lab/sparse';
import { structureMetrics } from '../src/lab/structure';

// ---- Small graphs with known properties (adjacency matrices, 0-based) ----

const undirected = (n: number, pairs: [number, number][]) =>
  cscFromTriplets(n, pairs.flatMap(([i, j]): Triplet[] => [{ i, j, v: 1 }, { i: j, j: i, v: 1 }]));
const path = (n: number) => undirected(n, Array.from({ length: n - 1 }, (_, k): [number, number] => [k, k + 1]));
/** Star on m + 1 vertices with the centre at index `centre`. */
const star = (m: number, centre = 0) =>
  undirected(m + 1, Array.from({ length: m + 1 }, (_, k) => k).filter((k) => k !== centre).map((k): [number, number] => [centre, k]));
const complete = (n: number) => {
  const pairs: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  return undirected(n, pairs);
};

describe('sparse storage', () => {
  it('sums duplicates, drops zeros and keeps rows sorted', () => {
    const A = cscFromTriplets(3, [
      { i: 2, j: 0, v: 1 },
      { i: 0, j: 0, v: 1 },
      { i: 2, j: 0, v: 2 },
      { i: 1, j: 1, v: 1 },
      { i: 1, j: 1, v: -1 },
    ]);
    expect(nnz(A)).toBe(2);
    expect([...A.rowIdx]).toEqual([0, 2]);
    expect(get(A, 2, 0)).toBe(3);
    expect(get(A, 1, 1)).toBe(0);
  });

  it('transposes', () => {
    const A = cscFromTriplets(3, [{ i: 0, j: 2, v: 5 }]);
    expect(get(transpose(A), 2, 0)).toBe(5);
    expect(get(transpose(A), 0, 2)).toBe(0);
  });
});

describe('numerical rank', () => {
  it('gets singular values right', () => {
    const s = singularValues([Float64Array.of(3, 0), Float64Array.of(4, 5)]);
    expect(s[0]).toBeCloseTo(Math.sqrt(45), 12);
    expect(s[1]).toBeCloseTo(Math.sqrt(5), 12);
  });

  it('gives rank 0 for the zero matrix', () => {
    expect(numericalRank([new Float64Array(3), new Float64Array(3), new Float64Array(3)])).toMatchObject({ rank: 0, nullity: 3 });
  });
});

describe('structure of matrices with known properties', () => {
  it('identity', () => {
    const m = structureMetrics(identity(5));
    expect(m).toMatchObject({ n: 5, nnz: 5, density: 0.2, bandwidth: { lower: 0, upper: 0 } });
    expect(m.rank).toMatchObject({ rank: 5, nullity: 0 });
    expect(m.symmetry).toEqual({ structural: true, numerical: true, unmatched: 0 });
    expect(m.components).toEqual({ count: 5, largest: 1, isolated: 5 });
  });

  it('diagonal with a zero', () => {
    const D = cscFromTriplets(4, [1, 2, 0, 4].map((v, k) => ({ i: k, j: k, v })));
    const m = structureMetrics(D);
    expect(m.nnz).toBe(3);
    expect(m.rank).toMatchObject({ rank: 3, nullity: 1 });
    expect(m.bandwidth).toEqual({ lower: 0, upper: 0 });
  });

  it('path graph: tridiagonal, singular exactly when n is odd', () => {
    for (const n of [4, 5, 8, 9]) {
      const m = structureMetrics(path(n));
      expect(m.nnz).toBe(2 * (n - 1));
      expect(m.bandwidth).toEqual({ lower: 1, upper: 1 });
      expect(m.components.count).toBe(1);
      expect(m.rank.rank).toBe(n % 2 === 0 ? n : n - 1);
    }
  });

  it('star graph: rank 2, bandwidth set by where the centre sits', () => {
    const m = structureMetrics(star(6));
    expect(m).toMatchObject({ n: 7, nnz: 12, bandwidth: { lower: 6, upper: 6 } });
    expect(m.rank.rank).toBe(2);
    expect(structureMetrics(star(6, 3)).bandwidth).toEqual({ lower: 3, upper: 3 });
  });

  it('complete graph: full rank, full bandwidth', () => {
    const m = structureMetrics(complete(6));
    expect(m).toMatchObject({ nnz: 30, bandwidth: { lower: 5, upper: 5 } });
    expect(m.rank.rank).toBe(6);
    expect(m.density).toBeCloseTo(30 / 36);
  });

  it('disconnected graph: counts components and isolated vertices', () => {
    // P3 on {0,1,2}, an edge {3,4}, and 5 alone.
    const A = undirected(6, [[0, 1], [1, 2], [3, 4]]);
    expect(structureMetrics(A).components).toEqual({ count: 3, largest: 3, isolated: 1 });
  });

  it('tells structural from numerical symmetry, and directed entries', () => {
    const oneWay = cscFromTriplets(3, [{ i: 2, j: 0, v: 1 }]);
    expect(structureMetrics(oneWay).symmetry).toEqual({ structural: false, numerical: false, unmatched: 1 });
    expect(structureMetrics(oneWay).bandwidth).toEqual({ lower: 2, upper: 0 });
    const unequal = cscFromTriplets(2, [{ i: 0, j: 1, v: 1 }, { i: 1, j: 0, v: 2 }]);
    expect(structureMetrics(unequal).symmetry).toEqual({ structural: true, numerical: false, unmatched: 0 });
  });
});

describe('the artist matrix', () => {
  const artist = (id: string) => ({ artist_id: id, name: id }) as Artist;
  const artists = ['a', 'b', 'c', 'd'].map(artist);
  const edge = (type: LinkType, source: string, target: string, directed: boolean) =>
    ({ id: `${type}:${source}-${target}`, type, source, target, directed, weight: 3 }) as NetworkEdge;
  const edges = [
    edge('shared_member', 'a', 'b', false),
    edge('friendship', 'a', 'b', false),
    edge('covered', 'c', 'a', true),
    edge('romantic', 'b', 'c', false),
  ];
  const all = new Set<LinkType>(['shared_member', 'friendship', 'covered', 'romantic']);

  it('counts distinct types per cell; undirected types fill both cells, directed only one', () => {
    const { A, cellTypes } = buildArtistMatrix(artists, edges, all, { weighting: 'count', includeIsolated: true });
    expect(A.n).toBe(4);
    expect(get(A, 0, 1)).toBe(2);
    expect(get(A, 1, 0)).toBe(2);
    expect(get(A, 2, 0)).toBe(1);
    expect(get(A, 0, 2)).toBe(0);
    expect(cellTypes.get(0 * 4 + 1)).toEqual(['shared_member', 'friendship']);
    expect(nnz(A)).toBe(5);
  });

  it('can be binary, and can leave out artists without visible connections', () => {
    const { A, artists: kept } = buildArtistMatrix(artists, edges, new Set<LinkType>(['shared_member', 'friendship']), {
      weighting: 'binary',
      includeIsolated: false,
    });
    expect(kept.map((a) => a.artist_id)).toEqual(['a', 'b']);
    expect(get(A, 0, 1)).toBe(1);
    expect(nnz(A)).toBe(2);
  });
});
