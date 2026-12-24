import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cholesky, regularizedLaplacian, tril } from '../src/lab/cholesky';
import { symmetricEigen } from '../src/lab/dense';
import { computeOrdering, ORDERING_IDS, randomOrder, symmetrize } from '../src/lab/orderings';
import { cscFromTriplets, get, identity, nnz, toDense, type Csc, type Triplet } from '../src/lab/sparse';
import { permuteSymmetric } from '../src/lab/symbolic';

interface Reference {
  n: number;
  upper: [number, number][];
  amd_perm: number[];
  amd_nnz_l: number;
  amd_l: [number, number, number][];
}
const { _about, ...cases } = JSON.parse(readFileSync(new URL('./fixtures/lab-reference.json', import.meta.url), 'utf8')) as Record<
  string,
  Reference
> & { _about: unknown };

const undirected = (n: number, pairs: [number, number][], w = 1) =>
  cscFromTriplets(n, pairs.flatMap(([i, j]): Triplet[] => [{ i, j, v: w }, { i: j, j: i, v: w }]));
const star = (m: number) => undirected(m + 1, Array.from({ length: m }, (_, k): [number, number] => [0, k + 1]));
const path = (n: number) => undirected(n, Array.from({ length: n - 1 }, (_, k): [number, number] => [k, k + 1]));
const complete = (n: number) => {
  const pairs: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  return undirected(n, pairs);
};
const factor = (Ahat: Csc, p: number[], alpha = 1) => cholesky(permuteSymmetric(regularizedLaplacian(Ahat, alpha), p));
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Fill by dense Gaussian elimination on the pattern, as an independent count. */
function denseFill(B: Csc): number {
  const n = B.n;
  const nz = toDense(B).map((row) => Array.from(row, (v) => v !== 0));
  let fill = 0;
  for (let k = 0; k < n; k++) {
    for (let i = k + 1; i < n; i++) {
      if (!nz[i]![k]) continue;
      for (let j = k + 1; j <= i; j++) {
        if (nz[j]![k] && !nz[i]![j]) {
          nz[i]![j] = nz[j]![i] = true;
          fill++;
        }
      }
    }
  }
  return fill;
}

describe('the regularized Laplacian M = D − Â + αI', () => {
  it.each([0.001, 1, 10])('is symmetric positive definite with λ_min ≥ α (α = %s)', (alpha) => {
    const M = regularizedLaplacian(undirected(6, [[0, 1], [1, 2], [3, 4]], 2), alpha);
    const D = toDense(M);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) expect(D[i]![j]).toBe(D[j]![i]);
    const { values } = symmetricEigen(D);
    expect(values[0]).toBeGreaterThanOrEqual(alpha - 1e-12);
    expect(values[0]).toBeCloseTo(alpha, 12); // a zero-degree vertex and the constant vector give exactly α
  });

  it('rejects α ≤ 0', () => {
    expect(() => regularizedLaplacian(path(3), 0)).toThrow();
  });
});

describe('Cholesky on matrices with known factors', () => {
  it('identity and diagonal: L = sqrt(diag), no fill', () => {
    const I = cholesky(identity(5));
    expect(I.nnzSymbolic).toBe(5);
    expect(I.fill).toHaveLength(0);
    const D = cholesky(cscFromTriplets(3, [4, 9, 2].map((v, k) => ({ i: k, j: k, v }))));
    expect([...D.L.values]).toEqual([2, 3, Math.SQRT2]);
  });

  it('path graph in natural order: bidiagonal L, no fill', () => {
    const f = factor(path(8), range(8));
    expect(f.fill).toHaveLength(0);
    expect(f.nnzSymbolic).toBe(8 + 7);
  });

  it('complete graph: tril(M) is already full, so no fill', () => {
    const f = factor(complete(6), range(6));
    expect(f.fill).toHaveLength(0);
    expect(f.nnzSymbolic).toBe(21);
  });

  it('disconnected graph: no fill between components', () => {
    const f = factor(undirected(7, [[0, 1], [1, 2], [0, 2], [3, 4], [5, 6], [4, 5]]), range(7));
    expect(f.fill).toHaveLength(0);
    for (const { i, j } of f.fill) expect([i, j].every((x) => x < 3) || [i, j].every((x) => x >= 3)).toBe(true);
  });
});

describe('star graph: elimination order decides the fill', () => {
  const m = 6;
  it('eliminating the centre first fills the whole lower triangle', () => {
    const f = factor(star(m), range(m + 1)); // centre is index 0
    expect(f.fill).toHaveLength((m * (m - 1)) / 2);
    expect(f.nnzSymbolic).toBe(((m + 1) * (m + 2)) / 2);
  });

  it('eliminating the leaves first gives no fill', () => {
    const f = factor(star(m), [...range(m + 1).slice(1), 0]); // centre last
    expect(f.fill).toHaveLength(0);
    expect(f.nnzSymbolic).toBe(2 * m + 1);
  });
});

describe('fill is counted in permuted coordinates', () => {
  it.each([1, 2, 3, 4, 5])('matches dense elimination of P M Pᵀ (random graph, seed %i)', (seed) => {
    const n = 20;
    const t: [number, number][] = randomOrder(n * n, seed)
      .slice(0, 30)
      .map((k): [number, number] => [Math.floor(k / n), k % n])
      .filter(([i, j]) => i < j);
    const Ahat = undirected(n, t);
    for (const p of [range(n), randomOrder(n, seed + 100)]) {
      const B = permuteSymmetric(regularizedLaplacian(Ahat, 1), p);
      const f = cholesky(B);
      expect(f.fill).toHaveLength(denseFill(B));
      for (const { i, j } of f.fill) expect(get(B, i, j)).toBe(0); // zero in P M Pᵀ, not merely in M
      expect(f.nnzSymbolic).toBe(f.nnzTril + f.fill.length);
    }
  });
});

describe.each(Object.entries(cases))('%s, against R', (_name, ref) => {
  const Ahat = undirected(ref.n, ref.upper);
  const B = permuteSymmetric(regularizedLaplacian(Ahat, 1), ref.amd_perm);
  const f = cholesky(B);

  it('L equals R’s Cholesky(P M Pᵀ, perm = FALSE), so no internal permutation was applied', () => {
    expect(nnz(f.L)).toBe(ref.amd_l.length);
    for (const [i, j, x] of ref.amd_l) expect(get(f.L, i, j)).toBeCloseTo(x, 12);
  });

  it('nnz(L) matches CHOLMOD', () => {
    expect(f.nnzSymbolic).toBe(ref.amd_nnz_l);
  });

  it('every ordering gives a small residual ‖PMPᵀ − LLᵀ‖_F / ‖PMPᵀ‖_F', () => {
    const inputs = { sortKeys: range(ref.n).map(String), years: range(ref.n).map(() => null), seed: 3 };
    for (const id of ORDERING_IDS) {
      const p = computeOrdering(id, Ahat, inputs, symmetrize(Ahat));
      expect(factor(Ahat, p).residual).toBeLessThan(1e-14);
    }
  });
});

describe('convention checks', () => {
  it('L is the factor of P M Pᵀ, not of M (unless P = I)', () => {
    const Ahat = star(5);
    const M = regularizedLaplacian(Ahat, 1);
    const p = [5, 4, 3, 2, 1, 0];
    const f = cholesky(permuteSymmetric(M, p));
    expect(f.residual).toBeLessThan(1e-14);
    // The same L does not factor M itself.
    const mismatch = cholesky(M);
    expect(mismatch.nnzSymbolic).not.toBe(f.nnzSymbolic);
  });

  it('nnz(tril) is unchanged by permutation', () => {
    const M = regularizedLaplacian(star(5), 1);
    expect(nnz(tril(permuteSymmetric(M, [3, 1, 4, 0, 5, 2])))).toBe(nnz(tril(M)));
  });

  it('refuses a matrix that is not positive definite', () => {
    expect(() => cholesky(undirected(2, [[0, 1]]))).toThrow(/positive definite/);
  });
});

it('fixtures come from scripts/lab-reference.R', () => {
  expect(_about).toMatchObject({ generated_by: 'scripts/lab-reference.R' });
});
