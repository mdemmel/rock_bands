/**
 * The Sparse Matrix Lab: the artist network as a sparse matrix. One set of
 * controls (connection types, weighting, isolated artists) drives one
 * adjacency matrix A shared by every section.
 *
 * The controls live in the page address, like the Network page:
 *   #/lab?types=shared_member,romantic&weights=binary&isolated=0&order=amd
 */
import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { LinkTypeChecklist } from '../components/network/LinkTypeChecklist';
import { SpyPlot, type SpyEntry, type SpyLabel } from '../components/lab/SpyPlot';
import { useData } from '../context/DataContext';
import { createIndex } from '../data/index';
import { LINK_TYPES, LINK_TYPE_IDS, type LinkType } from '../data/linkTypes';
import { INITIALLY_HIDDEN } from '../graph/linkStyles';
import { orderedTypeCounts, withoutRareLinkTypes } from '../graph/toElements';
import { buildArtistMatrix, type ArtistMatrix, type Weighting } from '../lab/adjacency';
import { cholesky, regularizedLaplacian, type Factorization } from '../lab/cholesky';
import { computeOrdering, ORDERING_IDS, ORDERINGS, symmetrize, type OrderingId } from '../lab/orderings';
import { bandwidth, entries, get, type Csc } from '../lab/sparse';
import { permuteSymmetric } from '../lab/symbolic';
import { structureMetrics, type StructureMetrics } from '../lab/structure';
import './MatrixLab.css';

type LabTab = 'structure' | 'reordering' | 'factorization';
const LAB_TABS: { id: LabTab; label: string }[] = [
  { id: 'structure', label: 'Matrix Structure' },
  { id: 'reordering', label: 'Matrix Reordering' },
  { id: 'factorization', label: 'Sparse Factorization' },
];
const isLabTab = (value: string | null): value is LabTab => LAB_TABS.some((t) => t.id === value);

interface LabState {
  /** The section shown. */
  tab: LabTab;
  types: Set<LinkType>;
  weighting: Weighting;
  includeIsolated: boolean;
  /** The ordering shown in the Reordering (and later Factorization) section. */
  ordering: OrderingId;
  /** Seed of the random ordering. */
  seed: number;
  /** Regularization α in M = D − Â + αI. */
  alpha: number;
}

const DEFAULT_ORDERING: OrderingId = 'rcm';
const DEFAULT_ALPHA = 1;
const ALPHA_MIN = 1e-3;
const ALPHA_MAX = 10;

function parseAlpha(value: string | null): number {
  const a = Number(value);
  return value !== null && Number.isFinite(a) && a >= ALPHA_MIN && a <= ALPHA_MAX ? a : DEFAULT_ALPHA;
}

const isLinkType = (value: string): value is LinkType => (LINK_TYPE_IDS as string[]).includes(value);

function parseLab(params: URLSearchParams, defaultTypes: ReadonlySet<LinkType>): LabState {
  const types = params.get('types');
  const tab = params.get('tab');
  return {
    tab: isLabTab(tab) ? tab : 'structure',
    types: types === null ? new Set(defaultTypes) : new Set(types === 'none' ? [] : types.split(',').filter(isLinkType)),
    weighting: params.get('weights') === 'binary' ? 'binary' : 'count',
    includeIsolated: params.get('isolated') !== '0',
    ordering: (ORDERING_IDS as string[]).includes(params.get('order') ?? '') ? (params.get('order') as OrderingId) : DEFAULT_ORDERING,
    seed: /^\d{1,9}$/.test(params.get('seed') ?? '') ? Number(params.get('seed')) : 1,
    alpha: parseAlpha(params.get('alpha')),
  };
}

function serializeLab(state: LabState, defaultTypes: ReadonlySet<LinkType>): URLSearchParams {
  const params = new URLSearchParams();
  if (state.tab !== 'structure') params.set('tab', state.tab);
  const same = state.types.size === defaultTypes.size && [...state.types].every((t) => defaultTypes.has(t));
  if (!same) params.set('types', state.types.size === 0 ? 'none' : LINK_TYPE_IDS.filter((t) => state.types.has(t)).join(','));
  if (state.weighting === 'binary') params.set('weights', 'binary');
  if (!state.includeIsolated) params.set('isolated', '0');
  if (state.ordering !== DEFAULT_ORDERING) params.set('order', state.ordering);
  if (state.seed !== 1) params.set('seed', String(state.seed));
  if (state.alpha !== DEFAULT_ALPHA) params.set('alpha', String(state.alpha));
  return params;
}

export default function MatrixLab() {
  const all = useData();
  // The same connection types as the Network page (rare types left out).
  const data = useMemo(() => {
    const dataset = withoutRareLinkTypes(all.dataset);
    return dataset === all.dataset ? all : createIndex(dataset);
  }, [all]);
  const typeCounts = useMemo(() => orderedTypeCounts(data), [data]);
  const defaultTypes = useMemo(() => new Set([...typeCounts.keys()].filter((t) => !INITIALLY_HIDDEN.includes(t))), [typeCounts]);

  const [params, setParams] = useSearchParams();
  const state = useMemo(() => parseLab(params, defaultTypes), [params, defaultTypes]);
  const update = (change: Partial<LabState>) => setParams(serializeLab({ ...state, ...change }, defaultTypes), { replace: true });
  // Arrow keys, Home and End move between tabs (WAI-ARIA tabs pattern).
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const k = LAB_TABS.findIndex((t) => t.id === state.tab);
    const n = LAB_TABS.length;
    const moves: Record<string, number> = { ArrowRight: (k + 1) % n, ArrowLeft: (k + n - 1) % n, Home: 0, End: n - 1 };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const id = LAB_TABS[next]!.id;
    update({ tab: id });
    document.getElementById(`lab-tab-${id}`)?.focus();
  };

  const matrix = useMemo(
    () =>
      buildArtistMatrix(data.dataset.tables.artists, data.dataset.edges, state.types, {
        weighting: state.weighting,
        includeIsolated: state.includeIsolated,
      }),
    [data, state.types, state.weighting, state.includeIsolated],
  );
  const metrics = useMemo(() => structureMetrics(matrix.A), [matrix]);
  const sortKeys = useMemo(() => matrix.artists.map((a) => data.sortKey(a)), [matrix, data]);
  const orderings = useOrderings(matrix, sortKeys, state.seed);
  const labels = useMemo<SpyLabel[]>(
    () => matrix.artists.map((a) => ({ name: a.name, color: data.category(a.category_id)?.color ?? 'var(--color-rule)' })),
    [matrix, data],
  );

  return (
    <div className="lab-page">
      <header className="lab-page__header">
        <p className="page-eyebrow">Matrix Lab</p>
        <h1>Sparse Matrix Lab</h1>
        <p className="lab-page__lede">
          The artist network as a sparse matrix <var>A</var> ∈ ℝ<sup>n×n</sup>. The controls choose which connections contribute; every
          section uses the same <var>A</var>.
        </p>
      </header>

      <div className="lab-page__body">
        <aside className="lab-controls network-controls">
          <LinkTypeChecklist
            typeCounts={typeCounts}
            visibleTypes={state.types}
            onVisibleTypesChange={(types) => update({ types })}
            note="Counts are network links. Types with fewer than three links are left out, as on the Network page."
          />
          <fieldset className="network-controls__group">
            <legend>Entries</legend>
            <label className="network-controls__check">
              <input type="radio" name="weights" checked={state.weighting === 'count'} onChange={() => update({ weighting: 'count' })} />
              <span>
                <var>a</var>
                <sub>ij</sub> = number of connection types
              </span>
            </label>
            <label className="network-controls__check">
              <input type="radio" name="weights" checked={state.weighting === 'binary'} onChange={() => update({ weighting: 'binary' })} />
              <span>
                <var>a</var>
                <sub>ij</sub> = 1 if any connection (pattern)
              </span>
            </label>
          </fieldset>
          <label className="network-controls__check">
            <input type="checkbox" checked={state.includeIsolated} onChange={(e) => update({ includeIsolated: e.target.checked })} />
            Include artists without connections (zero rows and columns)
          </label>
        </aside>

        <main className="lab-page__main">
          <div className="lab-tabs" role="tablist" aria-label="Matrix Lab sections" onKeyDown={onTabKey}>
            {LAB_TABS.map((t, k) => (
              <button
                key={t.id}
                id={`lab-tab-${t.id}`}
                type="button"
                role="tab"
                className={`lab-tabs__tab${state.tab === t.id ? ' is-active' : ''}`}
                aria-selected={state.tab === t.id}
                aria-controls={`lab-panel-${t.id}`}
                tabIndex={state.tab === t.id ? 0 : -1}
                onClick={() => update({ tab: t.id })}
              >
                <span className="lab-section__number">{k + 1}</span>
                {t.label}
              </button>
            ))}
          </div>
          <div className="lab-tabs__panel" role="tabpanel" id={`lab-panel-${state.tab}`} aria-labelledby={`lab-tab-${state.tab}`}>
            {state.tab === 'structure' && (
              <StructureSection matrix={matrix} metrics={metrics} labels={labels} weighting={state.weighting} />
            )}
            {state.tab === 'reordering' && (
              <ReorderingSection
                matrix={matrix}
                labels={labels}
                orderings={orderings}
                ordering={state.ordering}
                seed={state.seed}
                onOrderingChange={(ordering) => update({ ordering })}
                onSeedChange={(seed) => update({ seed })}
              />
            )}
            {state.tab === 'factorization' && (
              <FactorizationSection
                matrix={matrix}
                labels={labels}
                orderings={orderings}
                ordering={state.ordering}
                alpha={state.alpha}
                onOrderingChange={(ordering) => update({ ordering })}
                onAlphaChange={(alpha) => update({ alpha })}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

// ---- 1. Matrix Structure --------------------------------------------------

function StructureSection({
  matrix,
  metrics: m,
  labels,
  weighting,
}: {
  matrix: ArtistMatrix;
  metrics: StructureMetrics;
  labels: SpyLabel[];
  weighting: Weighting;
}) {
  const spy = useMemo<SpyEntry[]>(() => [...entries(matrix.A)].map(({ i, j }) => ({ i, j, kind: 'original' })), [matrix]);
  const n = matrix.A.n;
  const describe = (i: number, j: number) => <EntryTip matrix={matrix} i={i} j={j} />;

  const yesNo = (b: boolean) => (b ? 'yes' : 'no');
  const pct = (x: number) => `${(100 * x).toFixed(2)}%`;
  const rows: [ReactNode, ReactNode, ReactNode][] = [
    ['Dimensions', `${n} × ${n}`, 'rows and columns are artists, in artists.csv order'],
    ['Nonzeros', m.nnz, <>nnz(<var>A</var>) = #{'{'}(i, j) : <var>a</var><sub>ij</sub> ≠ 0{'}'}</>],
    ['Density', pct(m.density), <>nnz(<var>A</var>) / n²</>],
    ['Sparsity', pct(m.sparsity), '1 − density'],
    [
      'Numerical rank',
      m.rank.rank,
      <>
        #{'{'}σ<sub>k</sub> &gt; τ{'}'}, τ = n·ε·σ<sub>1</sub> = {m.rank.tolerance.toExponential(1)} (one-sided Jacobi SVD)
      </>,
    ],
    ['Nullity', m.rank.nullity, <>n − rank = dim null(<var>A</var>)</>],
    [
      'Symmetric',
      <>
        structurally {yesNo(m.symmetry.structural)}, numerically {yesNo(m.symmetry.numerical)}
      </>,
      <>
        <var>a</var>
        <sub>ij</sub> ≠ 0 ⇔ <var>a</var>
        <sub>ji</sub> ≠ 0; <var>A</var> = <var>A</var>
        <sup>T</sup>
        {m.symmetry.unmatched > 0 && ` (${m.symmetry.unmatched} one-way entries, from directed types)`}
      </>,
    ],
    [<>Lower bandwidth <var>b</var><sub>l</sub></>, m.bandwidth.lower, <>max{'{'}i − j : <var>a</var><sub>ij</sub> ≠ 0{'}'}</>],
    [<>Upper bandwidth <var>b</var><sub>u</sub></>, m.bandwidth.upper, <>max{'{'}j − i : <var>a</var><sub>ij</sub> ≠ 0{'}'}</>],
    [
      'Connected components',
      m.components.count,
      <>
        of the graph of <var>A</var> + <var>A</var>
        <sup>T</sup>: largest {m.components.largest}, isolated {m.components.isolated}
      </>,
    ],
  ];

  return (
    <section className="lab-section" aria-labelledby="lab-structure">
      <h2 id="lab-structure" className="visually-hidden">
        Matrix Structure
      </h2>
      <p className="lab-section__definition">
        <var>a</var>
        <sub>ij</sub> = {weighting === 'count' ? 'number of switched-on connection types linking artist i to artist j' : '1 if any switched-on connection links artist i to artist j'}
        . An undirected type sets <var>a</var>
        <sub>ij</sub> and <var>a</var>
        <sub>ji</sub>; a directed type i → j sets <var>a</var>
        <sub>ij</sub> only. The amount of evidence behind a link does not enter <var>A</var>. diag(<var>A</var>) = 0.
      </p>
      <div className="lab-section__grid lab-structure">
        <figure className="lab-figure">
          <SpyPlot labels={labels} entries={spy} describe={describe} label={`Sparsity pattern of A: ${n} by ${n}, ${m.nnz} nonzeros`} />
          <figcaption>
            Sparsity pattern of <var>A</var>. Ticks show each artist’s category; hover for the entry.
          </figcaption>
        </figure>
        <table className="lab-metrics">
          <tbody>
            {rows.map(([name, value, definition], k) => (
              <tr key={k}>
                <th scope="row">{name}</th>
                <td className="lab-metrics__value">{value}</td>
                <td className="lab-metrics__definition">{definition}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}


// ---- 2. Matrix Reordering -------------------------------------------------

type Orderings = ReturnType<typeof useOrderings>;

interface ReorderingProps {
  matrix: ArtistMatrix;
  labels: SpyLabel[];
  orderings: Orderings;
  ordering: OrderingId;
  seed: number;
  onOrderingChange: (id: OrderingId) => void;
  onSeedChange: (seed: number) => void;
}

/** Every ordering of A with P A Pᵀ and its bandwidths; shared with the factorization section. */
function useOrderings(matrix: ArtistMatrix, sortKeys: string[], seed: number) {
  return useMemo(() => {
    const S = symmetrize(matrix.A);
    const inputs = { sortKeys, years: matrix.artists.map((a) => a.active_start), seed };
    return new Map(
      ORDERING_IDS.map((id) => {
        const p = computeOrdering(id, matrix.A, inputs, S);
        const PAPt = permuteSymmetric(matrix.A, p);
        return [id, { p, PAPt, bandwidth: bandwidth(PAPt) }] as const;
      }),
    );
  }, [matrix, sortKeys, seed]);
}

const spyEntries = (M: Csc): SpyEntry[] => [...entries(M)].map(({ i, j }) => ({ i, j, kind: 'original' }));

function ReorderingSection({ matrix, labels, orderings: all, ordering, seed, onOrderingChange, onSeedChange }: ReorderingProps) {
  const chosen = all.get(ordering)!;
  const n = matrix.A.n;
  const pinv = useMemo(() => {
    const inv = new Int32Array(n);
    chosen.p.forEach((orig, k) => (inv[orig] = k));
    return inv;
  }, [chosen, n]);
  const permutedLabels = useMemo(() => chosen.p.map((k) => labels[k]!), [chosen, labels]);
  const originalSpy = useMemo(() => spyEntries(matrix.A), [matrix]);
  const permutedSpy = useMemo(() => spyEntries(chosen.PAPt), [chosen]);
  const original = all.get('original')!.bandwidth;

  // Hover is shared as a pair of original indices, so the same entry is marked in both plots.
  const [hovered, setHovered] = useState<{ i: number; j: number } | null>(null);

  const describeOriginal = (i: number, j: number) => <EntryTip matrix={matrix} i={i} j={j} />;
  const describePermuted = (k: number, l: number) => (
    <EntryTip matrix={matrix} i={chosen.p[k]!} j={chosen.p[l]!} position={[k, l]} />
  );

  return (
    <section className="lab-section" aria-labelledby="lab-reordering">
      <h2 id="lab-reordering" className="visually-hidden">
        Matrix Reordering
      </h2>
      <p className="lab-section__definition">
        A permutation p places artist p<sub>k</sub> at position k; its matrix <var>P</var> has <var>P</var>
        <sub>k, p<sub>k</sub></sub> = 1, so <var>A</var>
        <sub>P</sub> = <var>PAP</var>
        <sup>T</sup> has (<var>A</var>
        <sub>P</sub>)<sub>kl</sub> = <var>a</var>
        <sub>p<sub>k</sub>p<sub>l</sub></sub>. Graph orderings use <var>Â</var> = max(<var>A</var>, <var>A</var>
        <sup>T</sup>), the pattern of <var>A</var> + <var>A</var>
        <sup>T</sup>.
      </p>

      <div className="lab-toolbar">
        <label>
          Ordering{' '}
          <select value={ordering} onChange={(e) => onOrderingChange(e.target.value as OrderingId)}>
            {ORDERING_IDS.map((id) => (
              <option key={id} value={id}>
                {ORDERINGS[id].label}
              </option>
            ))}
          </select>
        </label>
        {ordering === 'random' && (
          <label>
            Seed{' '}
            <input
              type="number"
              min={0}
              max={999999999}
              value={seed}
              onChange={(e) => {
                const v = Math.trunc(Number(e.target.value));
                if (Number.isFinite(v) && v >= 0 && v <= 999999999) onSeedChange(v);
              }}
            />
          </label>
        )}
        <span className="lab-toolbar__note">{ORDERINGS[ordering].description}</span>
      </div>

      <div className="lab-pair">
        <figure className="lab-figure">
          <SpyPlot
            labels={labels}
            entries={originalSpy}
            describe={describeOriginal}
            size={500}
            names={false}
            linked={hovered}
            onHoverCell={setHovered}
            label={`Sparsity pattern of A in the original order, ${n} by ${n}`}
          />
          <figcaption>
            <var>A</var>, original order: <var>b</var>
            <sub>l</sub> = {original.lower}, <var>b</var>
            <sub>u</sub> = {original.upper}
          </figcaption>
        </figure>
        <figure className="lab-figure">
          <SpyPlot
            labels={permutedLabels}
            entries={permutedSpy}
            describe={describePermuted}
            size={500}
            names={false}
            linked={hovered && { i: pinv[hovered.i]!, j: pinv[hovered.j]! }}
            onHoverCell={(c) => setHovered(c && { i: chosen.p[c.i]!, j: chosen.p[c.j]! })}
            label={`Sparsity pattern of P A P transpose, ${ORDERINGS[ordering].label} ordering`}
          />
          <figcaption>
            <var>PAP</var>
            <sup>T</sup>, {ORDERINGS[ordering].label.toLowerCase()}: <var>b</var>
            <sub>l</sub> = {chosen.bandwidth.lower}, <var>b</var>
            <sub>u</sub> = {chosen.bandwidth.upper}
          </figcaption>
        </figure>
      </div>
      <p className="lab-section__note">
        Both plots use the same scale and colours; the ticks show each artist’s category. Hovering an entry marks the same pair of artists in
        the other plot.
      </p>

      <table className="lab-compare">
        <caption>Bandwidth by ordering (click a row to show it)</caption>
        <thead>
          <tr>
            <th scope="col">Ordering</th>
            <th scope="col" className="num">
              <var>b</var>
              <sub>l</sub>
            </th>
            <th scope="col" className="num">
              <var>b</var>
              <sub>u</sub>
            </th>
          </tr>
        </thead>
        <tbody>
          {ORDERING_IDS.map((id) => {
            const b = all.get(id)!.bandwidth;
            return (
              <tr key={id} className={id === ordering ? 'is-selected' : undefined} onClick={() => onOrderingChange(id)}>
                <th scope="row">
                  <button type="button" className="link-button" onClick={() => onOrderingChange(id)} aria-pressed={id === ordering}>
                    {ORDERINGS[id].label}
                  </button>
                </th>
                <td className="num">{b.lower}</td>
                <td className="num">{b.upper}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

/** Hover text for an entry of A, given by original indices; `position` is its place in P A Pᵀ. */
function EntryTip({ matrix, i, j, position }: { matrix: ArtistMatrix; i: number; j: number; position?: [number, number] }) {
  const n = matrix.A.n;
  const v = get(matrix.A, i, j);
  const types = matrix.cellTypes.get(i * n + j) ?? [];
  return (
    <>
      <p className="spy__tip-head">
        {position ? (
          <>
            ({position[0] + 1}, {position[1] + 1}) ← <var>a</var>
            <sub>
              {i + 1},{j + 1}
            </sub>
          </>
        ) : (
          <>
            ({i + 1}, {j + 1}): <var>a</var>
            <sub>ij</sub>
          </>
        )}{' '}
        = {v}
        {v === 0 && i !== j && ' (structural zero)'}
      </p>
      <p>
        Row: {matrix.artists[i]!.name}
        <br />
        Column: {matrix.artists[j]!.name}
      </p>
      {types.length > 0 && (
        <ul>
          {types.map((t) => (
            <li key={t}>
              {LINK_TYPES[t].label}
              {LINK_TYPES[t].directed && ` (row ${LINK_TYPES[t].verb} column)`}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---- 3. Sparse Factorization ----------------------------------------------

interface FactorizationProps {
  matrix: ArtistMatrix;
  labels: SpyLabel[];
  orderings: Orderings;
  ordering: OrderingId;
  alpha: number;
  onOrderingChange: (id: OrderingId) => void;
  onAlphaChange: (alpha: number) => void;
}

interface FactorRow {
  id: OrderingId;
  bandwidth: number;
  nnzL: number;
  fill: number;
  fillRatio: number;
}

type FactorSortKey = Exclude<keyof FactorRow, 'id'>;

const FACTOR_COLUMNS: { key: FactorSortKey; label: ReactNode }[] = [
  { key: 'bandwidth', label: <>bandwidth</> },
  { key: 'nnzL', label: <>nnz(<var>L</var>)</> },
  { key: 'fill', label: 'fill-in' },
  { key: 'fillRatio', label: 'fill ratio' },
];

const sig = (x: number, digits = 3) => Number(x.toPrecision(digits));

function FactorizationSection({ matrix, labels, orderings, ordering, alpha, onOrderingChange, onAlphaChange }: FactorizationProps) {
  const n = matrix.A.n;
  const M = useMemo(() => regularizedLaplacian(symmetrize(matrix.A), alpha), [matrix, alpha]);
  const factors = useMemo(() => {
    const out = new Map<OrderingId, { B: Csc; f: Factorization } | { error: string }>();
    for (const id of ORDERING_IDS) {
      const B = permuteSymmetric(M, orderings.get(id)!.p);
      try {
        out.set(id, { B, f: cholesky(B) });
      } catch (e) {
        out.set(id, { error: (e as Error).message });
      }
    }
    return out;
  }, [M, orderings]);

  const p = orderings.get(ordering)!.p;
  const chosen = factors.get(ordering)!;
  const pinv = useMemo(() => {
    const inv = new Int32Array(n);
    p.forEach((orig, k) => (inv[orig] = k));
    return inv;
  }, [p, n]);
  const permutedLabels = useMemo(() => p.map((k) => labels[k]!), [p, labels]);

  const rows = useMemo<FactorRow[]>(
    () =>
      ORDERING_IDS.flatMap((id) => {
        const r = factors.get(id)!;
        if ('error' in r) return [];
        return [{ id, bandwidth: bandwidth(r.B).lower, nnzL: r.f.nnzSymbolic, fill: r.f.fill.length, fillRatio: r.f.nnzSymbolic / r.f.nnzTril }];
      }),
    [factors],
  );
  const [sort, setSort] = useState<{ key: FactorSortKey; dir: 1 | -1 }>({ key: 'nnzL', dir: 1 });
  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => sort.dir * (a[sort.key] - b[sort.key]) || ORDERING_IDS.indexOf(a.id) - ORDERING_IDS.indexOf(b.id)),
    [rows, sort],
  );

  const spyM = useMemo(() => spyEntries(M), [M]);
  const spyB = useMemo(() => ('B' in chosen ? spyEntries(chosen.B) : []), [chosen]);
  const spyL = useMemo<SpyEntry[]>(() => {
    if (!('f' in chosen)) return [];
    const fill = new Set(chosen.f.fill.map(({ i, j }) => i * n + j));
    return [...entries(chosen.f.L)].map(({ i, j }) => ({ i, j, kind: fill.has(i * n + j) ? 'fill' : 'original' }));
  }, [chosen, n]);

  // Hover shared as a pair of original indices across the three plots.
  const [hovered, setHovered] = useState<{ i: number; j: number } | null>(null);
  const toPermuted = hovered && { i: pinv[hovered.i]!, j: pinv[hovered.j]! };
  const fromPermuted = (c: { i: number; j: number } | null) => setHovered(c && { i: p[c.i]!, j: p[c.j]! });
  const lowerOnly = toPermuted && (toPermuted.i >= toPermuted.j ? toPermuted : { i: toPermuted.j, j: toPermuted.i });

  const describeM = (i: number, j: number) => <MatrixEntryTip matrix={matrix} M={M} i={i} j={j} />;
  const describeB = (k: number, l: number) => <MatrixEntryTip matrix={matrix} M={M} i={p[k]!} j={p[l]!} position={[k, l]} />;
  const describeL = (k: number, l: number) => {
    if (!('f' in chosen)) return null;
    const v = get(chosen.f.L, k, l);
    const isFill = chosen.f.fill.some((e) => e.i === k && e.j === l);
    return (
      <>
        <p className="spy__tip-head">
          <var>l</var>
          <sub>
            {k + 1},{l + 1}
          </sub>{' '}
          = {k < l ? '0 (upper triangle)' : v === 0 && !isFill ? '0 (structural zero)' : sig(v, 6)}
        </p>
        {isFill && <p className="spy__tip-fill">Fill-in: (PMPᵀ)<sub>{k + 1},{l + 1}</sub> = 0</p>}
        <p>
          Row: {matrix.artists[p[k]!]!.name}
          <br />
          Column: {matrix.artists[p[l]!]!.name}
        </p>
      </>
    );
  };

  const f = 'f' in chosen ? chosen.f : null;
  const fmtRes = (x: number) => (x === 0 ? '0' : x.toExponential(2));

  return (
    <section className="lab-section" aria-labelledby="lab-factorization">
      <h2 id="lab-factorization" className="visually-hidden">
        Sparse Factorization
      </h2>
      <p className="lab-section__definition">
        <var>M</var> = <var>D</var> − <var>Â</var> + α<var>I</var>, with <var>Â</var> = max(<var>A</var>, <var>A</var>
        <sup>T</sup>) and <var>D</var> = diag(<var>Â</var>𝟙): a graph Laplacian plus α<var>I</var>, so <var>M</var> = <var>M</var>
        <sup>T</sup> and λ<sub>min</sub>(<var>M</var>) ≥ α &gt; 0. For the chosen <var>P</var>, <var>PMP</var>
        <sup>T</sup> = <var>LL</var>
        <sup>T</sup> is computed by an up-looking sparse Cholesky on <var>PMP</var>
        <sup>T</sup> as given, with no reordering of its own; the structure of <var>L</var> comes from the elimination tree.
      </p>

      <div className="lab-toolbar">
        <label>
          Ordering{' '}
          <select value={ordering} onChange={(e) => onOrderingChange(e.target.value as OrderingId)}>
            {ORDERING_IDS.map((id) => (
              <option key={id} value={id}>
                {ORDERINGS[id].label}
              </option>
            ))}
          </select>
        </label>
        <label className="lab-toolbar__alpha">
          α{' '}
          <input
            type="range"
            min={Math.log10(ALPHA_MIN)}
            max={Math.log10(ALPHA_MAX)}
            step={0.01}
            value={Math.log10(alpha)}
            onChange={(e) => onAlphaChange(sig(10 ** Number(e.target.value)))}
            aria-valuetext={String(alpha)}
          />
          <output>{alpha}</output>
        </label>
        <span className="lab-toolbar__note">ordering shared with the Reordering tab; α changes the values of <var>L</var>, not its structure</span>
      </div>

      {'error' in chosen ? (
        <p className="lab-error">Factorization failed: {chosen.error}</p>
      ) : (
        <>
          <div className="lab-pair lab-pair--three">
            <figure className="lab-figure">
              <SpyPlot
                labels={labels}
                entries={spyM}
                describe={describeM}
                size={370}
                names={false}
                linked={hovered}
                onHoverCell={setHovered}
                label="Sparsity pattern of M in the original order"
              />
              <figcaption>
                <var>M</var>, original order
              </figcaption>
            </figure>
            <figure className="lab-figure">
              <SpyPlot
                labels={permutedLabels}
                entries={spyB}
                describe={describeB}
                size={370}
                names={false}
                linked={toPermuted}
                onHoverCell={fromPermuted}
                label={`Sparsity pattern of P M P transpose, ${ORDERINGS[ordering].label} ordering`}
              />
              <figcaption>
                <var>PMP</var>
                <sup>T</sup>, {ORDERINGS[ordering].label.toLowerCase()}
              </figcaption>
            </figure>
            <figure className="lab-figure">
              <SpyPlot
                labels={permutedLabels}
                entries={spyL}
                describe={describeL}
                size={370}
                names={false}
                linked={lowerOnly}
                onHoverCell={fromPermuted}
                label={`Sparsity pattern of the Cholesky factor L, with ${f!.fill.length} fill-in entries`}
              />
              <figcaption>
                <var>L</var>, with fill-in
              </figcaption>
            </figure>
          </div>
          <ul className="lab-legend" aria-label="Colours">
            <li>
              <span className="lab-legend__swatch spy__zero-swatch" /> structural zero
            </li>
            <li>
              <span className="lab-legend__swatch spy__original-swatch" />
              <span>
                nonzero of <var>M</var> / <var>PMP</var>
                <sup>T</sup>
              </span>
            </li>
            <li>
              <span className="lab-legend__swatch spy__fill-swatch" />
              <span>
                fill-in: nonzero of <var>L</var> where tril(<var>PMP</var>
                <sup>T</sup>) is zero
              </span>
            </li>
          </ul>

          <div className="lab-section__grid">
            <table className="lab-metrics">
              <tbody>
                <tr>
                  <th scope="row">nnz(tril(M))</th>
                  <td className="lab-metrics__value">{f!.nnzTril}</td>
                  <td className="lab-metrics__definition">lower triangle with diagonal; the same for M and PMPᵀ</td>
                </tr>
                <tr>
                  <th scope="row">nnz(L), symbolic</th>
                  <td className="lab-metrics__value">{f!.nnzSymbolic}</td>
                  <td className="lab-metrics__definition">|struct(L)| from the elimination tree (row subtrees), whatever the values</td>
                </tr>
                <tr>
                  <th scope="row">nnz(L), numerical</th>
                  <td className="lab-metrics__value">{f!.nnzNumerical}</td>
                  <td className="lab-metrics__definition">
                    #{'{'}l<sub>ij</sub> ≠ 0{'}'} exactly (tolerance 0); {f!.negligible} of them have |l<sub>ij</sub>| ≤ 10⁻¹⁴·max|l|
                  </td>
                </tr>
                <tr>
                  <th scope="row">Fill-in</th>
                  <td className="lab-metrics__value">{f!.fill.length}</td>
                  <td className="lab-metrics__definition">nnz(L) − nnz(tril(PMPᵀ)), counted in permuted coordinates</td>
                </tr>
                <tr>
                  <th scope="row">Fill ratio</th>
                  <td className="lab-metrics__value">{(f!.nnzSymbolic / f!.nnzTril).toFixed(3)}</td>
                  <td className="lab-metrics__definition">nnz(L) / nnz(tril(M))</td>
                </tr>
                <tr>
                  <th scope="row">Relative residual</th>
                  <td className="lab-metrics__value">{fmtRes(f!.residual)}</td>
                  <td className="lab-metrics__definition">
                    ‖PMPᵀ − LLᵀ‖<sub>F</sub> / ‖PMPᵀ‖<sub>F</sub>
                  </td>
                </tr>
              </tbody>
            </table>

            <table className="lab-compare lab-compare--sortable">
              <caption>All orderings (click a heading to sort, a row to show it)</caption>
              <thead>
                <tr>
                  <th scope="col">Ordering</th>
                  {FACTOR_COLUMNS.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      className="num"
                      aria-sort={sort.key === c.key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                    >
                      <button
                        type="button"
                        className="lab-sort"
                        onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? (-s.dir as 1 | -1) : 1 }))}
                      >
                        {c.label}
                        <span aria-hidden="true">{sort.key === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</span>
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((r) => (
                  <tr key={r.id} className={r.id === ordering ? 'is-selected' : undefined} onClick={() => onOrderingChange(r.id)}>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => onOrderingChange(r.id)} aria-pressed={r.id === ordering}>
                        {ORDERINGS[r.id].label}
                      </button>
                    </th>
                    <td className="num">{r.bandwidth}</td>
                    <td className="num">{r.nnzL}</td>
                    <td className="num">{r.fill}</td>
                    <td className="num">{r.fillRatio.toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="lab-section__note">
            Bandwidth here is that of <var>PMP</var>
            <sup>T</sup> (symmetric, so <var>b</var>
            <sub>l</sub> = <var>b</var>
            <sub>u</sub>); it can differ from the Reordering tab, where directed connections make <var>A</var> unsymmetric. Structural counts do not
            depend on α.
          </p>
        </>
      )}
    </section>
  );
}

/** Hover text for an entry of M, by original indices; `position` is its place in P M Pᵀ. */
function MatrixEntryTip({ matrix, M, i, j, position }: { matrix: ArtistMatrix; M: Csc; i: number; j: number; position?: [number, number] }) {
  const v = get(M, i, j);
  return (
    <>
      <p className="spy__tip-head">
        {position ? (
          <>
            (PMPᵀ)
            <sub>
              {position[0] + 1},{position[1] + 1}
            </sub>{' '}
            = <var>m</var>
            <sub>
              {i + 1},{j + 1}
            </sub>
          </>
        ) : (
          <>
            <var>m</var>
            <sub>
              {i + 1},{j + 1}
            </sub>
          </>
        )}{' '}
        = {v === 0 ? '0 (structural zero)' : sig(v, 6)}
      </p>
      <p>
        Row: {matrix.artists[i]!.name}
        <br />
        Column: {matrix.artists[j]!.name}
      </p>
      {i === j && <p>Diagonal: weighted degree + α</p>}
    </>
  );
}
