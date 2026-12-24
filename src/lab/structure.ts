/** The structural properties reported in the Matrix Structure section. */
import { numericalRank, type NumericalRank } from './dense';
import { bandwidth, components, isolatedIndices, nnz, symmetry, toDense, type Csc, type Symmetry } from './sparse';

export interface StructureMetrics {
  n: number;
  nnz: number;
  /** nnz / n². */
  density: number;
  /** 1 − density. */
  sparsity: number;
  rank: NumericalRank;
  symmetry: Symmetry;
  bandwidth: { lower: number; upper: number };
  components: { count: number; largest: number; isolated: number };
}

export function structureMetrics(A: Csc): StructureMetrics {
  const n = A.n;
  const count = nnz(A);
  const density = n === 0 ? 0 : count / (n * n);
  const comps = components(A);
  return {
    n,
    nnz: count,
    density,
    sparsity: 1 - density,
    rank: numericalRank(toDense(A)),
    symmetry: symmetry(A),
    bandwidth: bandwidth(A),
    components: { count: comps.count, largest: Math.max(0, ...comps.sizes), isolated: isolatedIndices(A).length },
  };
}
