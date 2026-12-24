/**
 * Sparse Cholesky factorization for the Matrix Lab.
 *
 * M = D − Â + αI, with Â = max(A, Aᵀ) (nonnegative, symmetric, zero
 * diagonal) and D = diag(Â·1). M is a graph Laplacian plus αI: symmetric
 * with λ_min(M) ≥ α > 0, so positive definite.
 *
 * For a permutation p (see symbolic.ts) the lab factors B = P M Pᵀ = L Lᵀ.
 * The factorization works on B exactly as given, in its own row/column
 * order: it applies no permutation of its own, so L is the Cholesky factor
 * of B and not of some other reordering. (The tests compare L with R's
 * Matrix::Cholesky(B, perm = FALSE), which likewise applies none.)
 *
 * Symbolic: the structure of L comes from the elimination tree (row
 * subtrees), independent of the values. Numeric: an up-looking algorithm
 * (Davis 2006, §4.8) computes row k of L by a sparse triangular solve over
 * that structure. No dense matrix is formed.
 */
import { cscFromTriplets, entries, nnz, type Csc, type Triplet } from './sparse';
import { eliminationTree, rowPatterns } from './symbolic';

/** M = D − Â + αI from a symmetric nonnegative Â with zero diagonal. */
export function regularizedLaplacian(Ahat: Csc, alpha: number): Csc {
  if (!(alpha > 0)) throw new RangeError('α must be positive');
  const n = Ahat.n;
  const degree = new Float64Array(n);
  const t: Triplet[] = [];
  for (const { i, j, v } of entries(Ahat)) {
    if (i === j) continue;
    if (v < 0) throw new RangeError('Â must be nonnegative');
    degree[j]! += v;
    t.push({ i, j, v: -v });
  }
  for (let i = 0; i < n; i++) t.push({ i, j: i, v: degree[i]! + alpha });
  return cscFromTriplets(n, t);
}

/** Entries on or below the diagonal. */
export function tril(M: Csc): Csc {
  return cscFromTriplets(M.n, [...entries(M)].filter((e) => e.i >= e.j));
}

/** Below this fraction of max|l_ij|, a stored entry of L is reported as numerically negligible. */
export const NEGLIGIBLE = 1e-14;

export interface Factorization {
  /** The lower-triangular factor, with its full symbolic structure stored (including any exact zeros). */
  L: Csc;
  /** Entries of L where tril(B) is zero: the fill-in, as (row, column) in the permuted order. */
  fill: Triplet[];
  /** nnz(tril(B)), diagonal included. */
  nnzTril: number;
  /** |struct(L)|, diagonal included: the symbolic count. */
  nnzSymbolic: number;
  /** Stored entries of L with l_ij ≠ 0 exactly. */
  nnzNumerical: number;
  /** Stored entries with 0 < |l_ij| ≤ NEGLIGIBLE · max|l|. */
  negligible: number;
  /** ‖B − L Lᵀ‖_F / ‖B‖_F. */
  residual: number;
}

/**
 * Cholesky factor of B (symmetric positive definite, both triangles stored),
 * with no reordering. Throws if a pivot is not positive.
 */
export function cholesky(B: Csc): Factorization {
  const n = B.n;
  const parent = eliminationTree(B);
  const rows = rowPatterns(B, parent);

  // Columns of L grow by appending row k at step k, so each column's rows stay sorted.
  const colRows: number[][] = Array.from({ length: n }, () => []);
  const colVals: number[][] = Array.from({ length: n }, () => []);
  const x = new Float64Array(n); // dense work vector, cleared after each row

  for (let k = 0; k < n; k++) {
    let d = 0;
    for (let p = B.colPtr[k]!; p < B.colPtr[k + 1]!; p++) {
      const i = B.rowIdx[p]!;
      if (i < k) x[i] = B.values[p]!;
      else if (i === k) d = B.values[p]!;
    }
    // Solve L(0:k−1, 0:k−1) y = B(0:k−1, k) over row k's pattern, in increasing column order.
    for (const j of rows[k]!) {
      const ljj = colVals[j]![0]!; // the diagonal is the first entry of column j
      const y = x[j]! / ljj;
      x[j] = 0;
      const r = colRows[j]!;
      const v = colVals[j]!;
      for (let q = 1; q < r.length; q++) x[r[q]!]! -= v[q]! * y;
      d -= y * y;
      colRows[j]!.push(k);
      colVals[j]!.push(y);
    }
    if (!(d > 0)) throw new Error(`matrix is not positive definite (pivot ${k + 1} is ${d})`);
    colRows[k]!.push(k);
    colVals[k]!.push(Math.sqrt(d));
  }

  const colPtr = new Int32Array(n + 1);
  for (let j = 0; j < n; j++) colPtr[j + 1] = colPtr[j]! + colRows[j]!.length;
  const L: Csc = { n, colPtr, rowIdx: Int32Array.from(colRows.flat()), values: Float64Array.from(colVals.flat()) };

  // Fill-in: entries of struct(L) outside struct(tril(B)), both in B's (permuted) coordinates.
  const inB = new Set<number>();
  for (const { i, j } of entries(B)) if (i >= j) inB.add(i * n + j);
  const fill: Triplet[] = [];
  let maxAbs = 0;
  for (const { i, j, v } of entries(L)) {
    if (!inB.has(i * n + j)) fill.push({ i, j, v });
    maxAbs = Math.max(maxAbs, Math.abs(v));
  }
  let nnzNumerical = 0;
  let negligible = 0;
  for (const v of L.values) {
    if (v !== 0) nnzNumerical++;
    if (v !== 0 && Math.abs(v) <= NEGLIGIBLE * maxAbs) negligible++;
  }

  return { L, fill, nnzTril: inB.size, nnzSymbolic: nnz(L), nnzNumerical, negligible, residual: relativeResidual(B, L) };
}

/** ‖B − L Lᵀ‖_F / ‖B‖_F, accumulating L Lᵀ = Σ_j l_j l_jᵀ sparsely over the lower triangle. */
export function relativeResidual(B: Csc, L: Csc): number {
  const n = B.n;
  const diff = new Map<number, number>();
  const add = (i: number, k: number, v: number) => diff.set(i * n + k, (diff.get(i * n + k) ?? 0) + v);
  for (const { i, j, v } of entries(B)) if (i >= j) add(i, j, v);
  for (let j = 0; j < n; j++) {
    for (let p = L.colPtr[j]!; p < L.colPtr[j + 1]!; p++) {
      for (let q = L.colPtr[j]!; q <= p; q++) add(L.rowIdx[p]!, L.rowIdx[q]!, -L.values[p]! * L.values[q]!);
    }
  }
  let num = 0;
  for (const [key, v] of diff) num += (Math.floor(key / n) === key % n ? 1 : 2) * v * v;
  let den = 0;
  for (const { v } of entries(B)) den += v * v;
  return den === 0 ? 0 : Math.sqrt(num / den);
}
