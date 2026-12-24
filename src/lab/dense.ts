/**
 * Small dense linear algebra for the Matrix Lab, used only where a dense
 * method is the honest answer at this size (n ≈ 100): singular values for
 * the numerical rank.
 */

export const EPS = 2 ** -52;

/**
 * Singular values of a square row-major matrix, descending, by one-sided
 * (Hestenes) Jacobi: orthogonalise the columns by plane rotations until every
 * pair is orthogonal to working precision; the singular values are then the
 * column norms. Accurate to high relative precision, and O(n³) per sweep.
 */
export function singularValues(rows: readonly Float64Array[]): number[] {
  const n = rows.length;
  // Work on columns: U[j] is column j of the matrix.
  const U = Array.from({ length: n }, (_, j) => Float64Array.from(rows, (r) => r[j]!));
  for (let sweep = 0; sweep < 80; sweep++) {
    let rotated = false;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const up = U[p]!;
        const uq = U[q]!;
        let alpha = 0;
        let beta = 0;
        let gamma = 0;
        for (let k = 0; k < n; k++) {
          alpha += up[k]! * up[k]!;
          beta += uq[k]! * uq[k]!;
          gamma += up[k]! * uq[k]!;
        }
        if (gamma === 0 || Math.abs(gamma) <= EPS * Math.sqrt(alpha * beta)) continue;
        rotated = true;
        const zeta = (beta - alpha) / (2 * gamma);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let k = 0; k < n; k++) {
          const a = up[k]!;
          const b = uq[k]!;
          up[k] = c * a - s * b;
          uq[k] = s * a + c * b;
        }
      }
    }
    if (!rotated) break;
  }
  return U.map((col) => Math.hypot(...col)).sort((a, b) => b - a);
}

export interface NumericalRank {
  rank: number;
  nullity: number;
  /** Singular values at or below this count as zero: n · ε · σ_max. */
  tolerance: number;
  sigmaMax: number;
  /** Smallest singular value above the tolerance (0 when the matrix is zero). */
  sigmaMinNonzero: number;
}

/** rank = #{σ_k > n · ε · σ_max} (the MATLAB/NumPy default tolerance). */
export function numericalRank(rows: readonly Float64Array[]): NumericalRank {
  const n = rows.length;
  const sigma = singularValues(rows);
  const sigmaMax = sigma[0] ?? 0;
  const tolerance = n * EPS * sigmaMax;
  const kept = sigma.filter((s) => s > tolerance);
  return { rank: kept.length, nullity: n - kept.length, tolerance, sigmaMax, sigmaMinNonzero: kept.at(-1) ?? 0 };
}

/**
 * Eigenvalues (ascending) and orthonormal eigenvectors of a symmetric
 * row-major matrix, by the cyclic Jacobi method. vectors[k] belongs to
 * values[k]. Used for spectral ordering and to check that permutations
 * preserve the spectrum.
 */
export function symmetricEigen(rows: readonly Float64Array[]): { values: number[]; vectors: Float64Array[] } {
  const n = rows.length;
  const a = rows.map((r) => Float64Array.from(r));
  const v = Array.from({ length: n }, (_, i) => {
    const row = new Float64Array(n);
    row[i] = 1;
    return row;
  });
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p]![q]! ** 2;
    if (off === 0) break;
    let total = 0;
    for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) total += a[p]![q]! ** 2;
    if (off <= (EPS * EPS * total) / 4) break;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p]![q]!;
        if (apq === 0) continue;
        const theta = (a[q]![q]! - a[p]![p]!) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(1 + theta * theta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          // Columns p and q of A.
          const akp = a[k]![p]!;
          const akq = a[k]![q]!;
          a[k]![p] = c * akp - s * akq;
          a[k]![q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          // Rows p and q of A.
          const apk = a[p]![k]!;
          const aqk = a[q]![k]!;
          a[p]![k] = c * apk - s * aqk;
          a[q]![k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          // Accumulate the rotations: columns of V are the eigenvectors.
          const vkp = v[k]![p]!;
          const vkq = v[k]![q]!;
          v[k]![p] = c * vkp - s * vkq;
          v[k]![q] = s * vkp + c * vkq;
        }
      }
    }
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => a[x]![x]! - a[y]![y]! || x - y);
  return {
    values: order.map((i) => a[i]![i]!),
    vectors: order.map((i) => Float64Array.from(v, (row) => row[i]!)),
  };
}
