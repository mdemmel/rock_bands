/**
 * Symmetric permutation and the symbolic side of Cholesky: elimination tree,
 * column counts of L, and postorderings. Textbook algorithms (Liu 1990;
 * Davis, Direct Methods for Sparse Linear Systems, 2006), written for this
 * project.
 *
 * Permutation convention, used throughout the lab: a permutation is an array
 * p with p[k] = the original index placed at position k. Its matrix P has
 * P[k, p[k]] = 1, so (P A Pᵀ)[k, l] = A[p[k], p[l]].
 */
import { cscFromTriplets, entries, type Csc } from './sparse';

export function isPermutation(p: ArrayLike<number>, n: number): boolean {
  if (p.length !== n) return false;
  const seen = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    const v = p[k]!;
    if (!Number.isInteger(v) || v < 0 || v >= n || seen[v]) return false;
    seen[v] = 1;
  }
  return true;
}

export function inversePermutation(p: ArrayLike<number>): Int32Array {
  const inv = new Int32Array(p.length);
  for (let k = 0; k < p.length; k++) inv[p[k]!] = k;
  return inv;
}

/** P A Pᵀ: entry (i, j) of A moves to (pinv[i], pinv[j]). */
export function permuteSymmetric(A: Csc, p: ArrayLike<number>): Csc {
  if (!isPermutation(p, A.n)) throw new Error('not a permutation');
  const pinv = inversePermutation(p);
  return cscFromTriplets(
    A.n,
    [...entries(A)].map(({ i, j, v }) => ({ i: pinv[i]!, j: pinv[j]!, v })),
  );
}

/**
 * Elimination tree of a matrix with symmetric pattern: parent[j] is the
 * smallest i > j with l_ij ≠ 0, or −1 for a root. Liu's algorithm with path
 * compression, reading the upper triangle (rows i < k of column k).
 */
export function eliminationTree(S: Csc): Int32Array {
  const n = S.n;
  const parent = new Int32Array(n).fill(-1);
  const ancestor = new Int32Array(n).fill(-1);
  for (let k = 0; k < n; k++) {
    for (let p = S.colPtr[k]!; p < S.colPtr[k + 1]!; p++) {
      let i = S.rowIdx[p]!;
      while (i !== -1 && i < k) {
        const next = ancestor[i]!;
        ancestor[i] = k;
        if (next === -1) parent[i] = k;
        i = next;
      }
    }
  }
  return parent;
}

/**
 * Row patterns of L (strictly lower part), from the row subtrees of the
 * elimination tree: row k of L holds every node on the tree paths from each
 * i < k with s_ik ≠ 0 up to k. Exact for any numerical values, i.e. the
 * symbolic pattern.
 */
export function rowPatterns(S: Csc, parent: Int32Array): number[][] {
  const n = S.n;
  const mark = new Int32Array(n).fill(-1);
  const rows: number[][] = [];
  for (let k = 0; k < n; k++) {
    const row: number[] = [];
    mark[k] = k;
    for (let p = S.colPtr[k]!; p < S.colPtr[k + 1]!; p++) {
      let i = S.rowIdx[p]!;
      if (i >= k) continue;
      while (mark[i] !== k) {
        row.push(i);
        mark[i] = k;
        i = parent[i]!;
      }
    }
    rows.push(row.sort((a, b) => a - b));
  }
  return rows;
}

/** Nonzeros in each column of L, diagonal included. */
export function columnCounts(S: Csc, parent: Int32Array): Int32Array {
  const counts = new Int32Array(S.n).fill(1);
  for (const row of rowPatterns(S, parent)) for (const j of row) counts[j]!++;
  return counts;
}

/**
 * Postorder of a forest. Children are visited in increasing order of
 * (weight, index), with weights clamped to [0, n − 1]; roots in index order.
 * With unit weights this is the plain postorder. With the column counts of
 * L as weights it is the postorder CHOLMOD applies after AMD (each node's
 * heaviest children last), which keeps the fill unchanged.
 */
export function postorder(parent: Int32Array, weight?: ArrayLike<number>): Int32Array {
  const n = parent.length;
  const children: number[][] = Array.from({ length: n }, () => []);
  for (let j = 0; j < n; j++) if (parent[j]! >= 0) children[parent[j]!]!.push(j);
  const w = (j: number) => (weight ? Math.min(Math.max(weight[j]!, 0), n - 1) : 0);
  for (const list of children) list.sort((a, b) => w(a) - w(b) || a - b);
  const post = new Int32Array(n);
  let k = 0;
  for (let root = 0; root < n; root++) {
    if (parent[root] !== -1) continue;
    // Iterative depth-first search: (node, next child to visit).
    const stack: [number, number][] = [[root, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1]!;
      const kids = children[top[0]]!;
      if (top[1] < kids.length) stack.push([kids[top[1]++]!, 0]);
      else {
        post[k++] = top[0];
        stack.pop();
      }
    }
  }
  return post;
}
