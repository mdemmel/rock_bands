/**
 * Symmetric orderings of the artist matrix. Each returns a permutation p
 * (p[k] = original index at position k; see symbolic.ts). The graph
 * orderings (degree, RCM, AMD, spectral) work on Â = max(A, Aᵀ), whose
 * pattern is that of A + Aᵀ: direction plays no part in an ordering.
 */
import { amdOrder } from './amd';
import { symmetricEigen } from './dense';
import { columnCounts, eliminationTree, permuteSymmetric, postorder } from './symbolic';
import { cscFromTriplets, components, entries, get, type Csc } from './sparse';

export type OrderingId = 'original' | 'alphabetical' | 'chronological' | 'degree' | 'random' | 'rcm' | 'amd' | 'spectral';

export const ORDERINGS: Record<OrderingId, { label: string; description: string }> = {
  original: { label: 'Original', description: 'artists.csv row order (P = I)' },
  alphabetical: { label: 'Alphabetical', description: 'by sort name' },
  chronological: { label: 'Chronological', description: 'by year formed; unknown years last, ties by sort name' },
  degree: { label: 'Ascending degree', description: 'by degree in the graph of Â, ties by original index' },
  random: { label: 'Random', description: 'uniform permutation from a seeded generator (Mulberry32, Fisher–Yates)' },
  rcm: { label: 'Reverse Cuthill–McKee', description: 'SPARSPAK GENRCM rules: George–Liu pseudo-peripheral start, neighbours by increasing degree, reversed per component' },
  amd: { label: 'Approximate minimum degree', description: 'SuiteSparse AMD (dense = 10, aggressive absorption), then CHOLMOD’s column-count-weighted etree postorder' },
  spectral: { label: 'Spectral', description: 'by the Fiedler vector of the Laplacian of Â, per connected component' },
};

export const ORDERING_IDS = Object.keys(ORDERINGS) as OrderingId[];

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Â = max(A, Aᵀ) entrywise, without the diagonal. Symmetric, pattern of A + Aᵀ. */
export function symmetrize(A: Csc): Csc {
  const triplets = [];
  for (const { i, j, v } of entries(A)) {
    if (i === j) continue;
    const m = Math.max(v, get(A, j, i));
    triplets.push({ i, j, v: m });
    if (get(A, j, i) === 0) triplets.push({ i: j, j: i, v: m });
  }
  return cscFromTriplets(A.n, triplets);
}

function neighbours(S: Csc): number[][] {
  return range(S.n).map((j) => Array.from(S.rowIdx.subarray(S.colPtr[j]!, S.colPtr[j + 1]!)).filter((i) => i !== j));
}

export function degreeOrder(S: Csc): number[] {
  const nb = neighbours(S);
  return range(S.n).sort((a, b) => nb[a]!.length - nb[b]!.length || a - b);
}

/** Mulberry32: a small, well-mixed 32-bit generator; the same seed gives the same permutation everywhere. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomOrder(n: number, seed: number): number[] {
  const rand = mulberry32(seed);
  const p = range(n);
  for (let k = n - 1; k > 0; k--) {
    const r = Math.floor(rand() * (k + 1));
    [p[k], p[r]] = [p[r]!, p[k]!];
  }
  return p;
}

/** Breadth-first level structure from `root` over unnumbered nodes, neighbours in index order. */
function levels(nb: number[][], root: number, numbered: Uint8Array): number[][] {
  const seen = new Set([root]);
  const out = [[root]];
  for (;;) {
    const next: number[] = [];
    for (const u of out[out.length - 1]!) {
      for (const w of nb[u]!) {
        if (!numbered[w] && !seen.has(w)) {
          seen.add(w);
          next.push(w);
        }
      }
    }
    if (!next.length) return out;
    out.push(next);
  }
}

/**
 * Reverse Cuthill–McKee, following the rules of SPARSPAK's GENRCM (George
 * and Liu, 1981), which R's spam package uses:
 * - components are numbered in turn, each starting from its lowest
 *   unnumbered index;
 * - the start node is made pseudo-peripheral by the George–Liu iteration:
 *   move to the first node of minimum degree in the last level of the
 *   level structure, and stop after the first move that does not add a
 *   level (keeping that node);
 * - numbering is breadth-first from it, each node's unnumbered neighbours
 *   added by increasing degree (a stable sort, so ties keep index order);
 * - each component's Cuthill–McKee order is reversed in place.
 *
 * `spamCompatible` reproduces one difference in the Fortran 90 GENRCM that
 * spam ships: its insertion sort never compares the first neighbour added
 * from a node, which therefore stays first. With it, the result is
 * identical to spam's GENRCM (checked in the tests); without it, all newly
 * added neighbours are sorted, as in SPARSPAK.
 */
export function rcmOrder(S: Csc, options: { spamCompatible?: boolean } = {}): number[] {
  const n = S.n;
  const nb = neighbours(S);
  const deg = nb.map((l) => l.length);
  const numbered = new Uint8Array(n);
  const order: number[] = [];
  for (let s = 0; s < n; s++) {
    if (numbered[s]) continue;
    let root = s;
    let ls = levels(nb, root, numbered);
    const size = ls.flat().length;
    while (ls.length > 1 && ls.length < size) {
      const last = ls[ls.length - 1]!;
      let candidate = last[0]!;
      for (const u of last) if (deg[u]! < deg[candidate]!) candidate = u;
      // As in SPARSPAK's FNROOT, the candidate becomes the root even when it
      // does not add a level; the search stops there.
      root = candidate;
      const lc = levels(nb, candidate, numbered);
      if (lc.length <= ls.length) break;
      ls = lc;
    }
    const queue = [root];
    numbered[root] = 1;
    for (let h = 0; h < queue.length; h++) {
      const added = nb[queue[h]!]!.filter((w) => !numbered[w]);
      for (const w of added) numbered[w] = 1;
      const byDeg = (a: number, b: number) => deg[a]! - deg[b]!; // Array.prototype.sort is stable
      if (options.spamCompatible) queue.push(...added.slice(0, 1), ...added.slice(1).sort(byDeg));
      else queue.push(...added.sort(byDeg));
    }
    order.push(...queue.reverse());
  }
  return order;
}

/**
 * AMD as R's Matrix::Cholesky(perm = TRUE) applies it through CHOLMOD:
 * the SuiteSparse AMD permutation q, then the postorder of the elimination
 * tree of Â(q, q) with children by increasing column count of L. The
 * postorder is an equivalent reordering, so nnz(L) is that of q.
 */
export function amdCholmodOrder(S: Csc): number[] {
  const q = amdOrder(S.n, S.colPtr, S.rowIdx);
  const Sq = permuteSymmetric(S, q);
  const parent = eliminationTree(Sq);
  const post = postorder(parent, columnCounts(Sq, parent));
  return Array.from(post, (k) => q[k]!);
}

/**
 * Spectral ordering. Components are taken largest first (ties by smallest
 * index). Within a component of size ≥ 3, nodes are sorted by their entry
 * in the Fiedler vector (eigenvector of the second-smallest eigenvalue of
 * the weighted Laplacian D − Â of the component), ties by index; the sign is
 * fixed so the entry of largest magnitude is positive. If λ₂ is repeated the
 * Fiedler vector is not unique and the order depends on the eigensolver.
 */
export function spectralOrder(S: Csc): number[] {
  const { label, count } = components(S);
  const members: number[][] = Array.from({ length: count }, () => []);
  for (let i = 0; i < S.n; i++) members[label[i]!]!.push(i);
  members.sort((a, b) => b.length - a.length || a[0]! - b[0]!);
  const order: number[] = [];
  for (const comp of members) {
    if (comp.length < 3) {
      order.push(...comp);
      continue;
    }
    const local = new Map(comp.map((g, k) => [g, k]));
    const L = comp.map(() => new Float64Array(comp.length));
    comp.forEach((g, k) => {
      for (let p = S.colPtr[g]!; p < S.colPtr[g + 1]!; p++) {
        const other = local.get(S.rowIdx[p]!);
        if (other === undefined || other === k) continue;
        L[k]![other]! -= S.values[p]!;
        L[k]![k]! += S.values[p]!;
      }
    });
    const fiedler = symmetricEigen(L).vectors[1]!;
    let big = 0;
    for (let k = 1; k < fiedler.length; k++) if (Math.abs(fiedler[k]!) > Math.abs(fiedler[big]!)) big = k;
    const sign = fiedler[big]! < 0 ? -1 : 1;
    order.push(...comp.map((g, k) => ({ g, x: sign * fiedler[k]! })).sort((a, b) => a.x - b.x || a.g - b.g).map((e) => e.g));
  }
  return order;
}

export interface OrderingInputs {
  /** Sort names, index-aligned with the matrix. */
  sortKeys: readonly string[];
  /** Year formed, or null. */
  years: readonly (number | null)[];
  seed: number;
}

export function computeOrdering(id: OrderingId, A: Csc, inputs: OrderingInputs, S = symmetrize(A)): number[] {
  const n = A.n;
  const byName = (a: number, b: number) => inputs.sortKeys[a]!.localeCompare(inputs.sortKeys[b]!) || a - b;
  switch (id) {
    case 'original':
      return range(n);
    case 'alphabetical':
      return range(n).sort(byName);
    case 'chronological':
      return range(n).sort((a, b) => {
        const ya = inputs.years[a] ?? Infinity;
        const yb = inputs.years[b] ?? Infinity;
        return ya === yb ? byName(a, b) : ya - yb;
      });
    case 'degree':
      return degreeOrder(S);
    case 'random':
      return randomOrder(n, inputs.seed);
    case 'rcm':
      return rcmOrder(S);
    case 'amd':
      return amdCholmodOrder(S);
    case 'spectral':
      return spectralOrder(S);
  }
}
