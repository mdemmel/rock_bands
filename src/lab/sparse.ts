/**
 * Sparse matrices for the Matrix Lab, in compressed sparse column (CSC)
 * form: column j's entries are rowIdx/values[colPtr[j] .. colPtr[j+1]),
 * with row indices strictly increasing and no stored zeros. Indices are
 * 0-based. Pure functions, tested against matrices with known properties.
 */

export interface Csc {
  n: number;
  colPtr: Int32Array;
  rowIdx: Int32Array;
  values: Float64Array;
}

export interface Triplet {
  i: number;
  j: number;
  v: number;
}

/** Builds an n×n CSC matrix; duplicate (i, j) entries are summed and exact zeros dropped. */
export function cscFromTriplets(n: number, triplets: readonly Triplet[]): Csc {
  const sorted = [...triplets].sort((a, b) => a.j - b.j || a.i - b.i);
  const rows: number[] = [];
  const vals: number[] = [];
  const colPtr = new Int32Array(n + 1);
  let k = 0;
  for (let j = 0; j < n; j++) {
    colPtr[j] = rows.length;
    while (k < sorted.length && sorted[k]!.j === j) {
      const { i } = sorted[k]!;
      if (i < 0 || i >= n) throw new RangeError(`row ${i} outside 0..${n - 1}`);
      let v = 0;
      while (k < sorted.length && sorted[k]!.j === j && sorted[k]!.i === i) v += sorted[k++]!.v;
      if (v !== 0) {
        rows.push(i);
        vals.push(v);
      }
    }
  }
  if (k < sorted.length) throw new RangeError(`column ${sorted[k]!.j} outside 0..${n - 1}`);
  colPtr[n] = rows.length;
  return { n, colPtr, rowIdx: Int32Array.from(rows), values: Float64Array.from(vals) };
}

export const nnz = (A: Csc) => A.colPtr[A.n]!;

/** Every stored entry, column by column. */
export function* entries(A: Csc): Generator<Triplet> {
  for (let j = 0; j < A.n; j++) for (let p = A.colPtr[j]!; p < A.colPtr[j + 1]!; p++) yield { i: A.rowIdx[p]!, j, v: A.values[p]! };
}

export function get(A: Csc, i: number, j: number): number {
  let lo = A.colPtr[j]!;
  let hi = A.colPtr[j + 1]! - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = A.rowIdx[mid]!;
    if (r === i) return A.values[mid]!;
    if (r < i) lo = mid + 1;
    else hi = mid - 1;
  }
  return 0;
}

export function transpose(A: Csc): Csc {
  return cscFromTriplets(A.n, [...entries(A)].map(({ i, j, v }) => ({ i: j, j: i, v })));
}

/** Row-major dense copy (only for small matrices: rank and tests). */
export function toDense(A: Csc): Float64Array[] {
  const D = Array.from({ length: A.n }, () => new Float64Array(A.n));
  for (const { i, j, v } of entries(A)) D[i]![j] = v;
  return D;
}

export function identity(n: number, scale = 1): Csc {
  return cscFromTriplets(n, Array.from({ length: n }, (_, i) => ({ i, j: i, v: scale })));
}

/**
 * Lower bandwidth max{i − j : a_ij ≠ 0} and upper bandwidth
 * max{j − i : a_ij ≠ 0}; 0 for a diagonal (or empty) matrix.
 */
export function bandwidth(A: Csc): { lower: number; upper: number } {
  let lower = 0;
  let upper = 0;
  for (const { i, j } of entries(A)) {
    if (i - j > lower) lower = i - j;
    if (j - i > upper) upper = j - i;
  }
  return { lower, upper };
}

export interface Symmetry {
  /** a_ij ≠ 0 ⇔ a_ji ≠ 0 for all i, j. */
  structural: boolean;
  /** a_ij = a_ji for all i, j. */
  numerical: boolean;
  /** Off-diagonal stored entries whose mirror a_ji is zero. */
  unmatched: number;
}

export function symmetry(A: Csc): Symmetry {
  let unmatched = 0;
  let numerical = true;
  for (const { i, j, v } of entries(A)) {
    if (i === j) continue;
    const mirror = get(A, j, i);
    if (mirror === 0) unmatched++;
    if (mirror !== v) numerical = false;
  }
  return { structural: unmatched === 0, numerical, unmatched };
}

/**
 * Connected components of the undirected graph of A + Aᵀ (direction is
 * ignored, so these are weak components). Every index is in exactly one
 * component; an index with no off-diagonal entries is a component of its own.
 */
export function components(A: Csc): { count: number; label: Int32Array; sizes: number[] } {
  const n = A.n;
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const { i, j } of entries(A)) {
    if (i === j) continue;
    adj[i]!.push(j);
    adj[j]!.push(i);
  }
  const label = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  for (let s = 0; s < n; s++) {
    if (label[s] !== -1) continue;
    const c = sizes.length;
    let size = 0;
    const stack = [s];
    label[s] = c;
    while (stack.length) {
      const u = stack.pop()!;
      size++;
      for (const w of adj[u]!) {
        if (label[w] === -1) {
          label[w] = c;
          stack.push(w);
        }
      }
    }
    sizes.push(size);
  }
  return { count: sizes.length, label, sizes };
}

/** Indices with no off-diagonal entry in their row or column. */
export function isolatedIndices(A: Csc): number[] {
  const touched = new Uint8Array(A.n);
  for (const { i, j } of entries(A)) {
    if (i === j) continue;
    touched[i] = 1;
    touched[j] = 1;
  }
  return [...touched.keys()].filter((k) => !touched[k]);
}
