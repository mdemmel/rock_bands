/**
 * The Network Explorer page. Loaded on demand (see NetworkPage.tsx) because
 * it pulls in Cytoscape.
 *
 * What is shown (types, neighbourhood, path, sizing) lives in the page
 * address, so any view can be bookmarked or shared; the clicked artist or
 * line is ordinary state.
 */
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { DataProvider, useData } from '../context/DataContext';
import { createIndex } from '../data/index';
import { LINK_TYPE_IDS } from '../data/linkTypes';
import { NetworkCanvas, type Highlight, type Selection } from '../components/network/NetworkCanvas';
import { NetworkControls, type PathDraft } from '../components/network/NetworkControls';
import { NetworkMatrix } from '../components/network/NetworkMatrix';
import { orderArtists } from '../graph/matrix';
import { NetworkPanel } from '../components/network/NetworkPanel';
import { ViewBanner } from '../components/network/ViewBanner';
import { buildAdjacency, connectionCounts, edgesWithin, neighbourhood, shortestPath, sizeForCount } from '../graph/explore';
import { INITIALLY_HIDDEN } from '../graph/linkStyles';
import { linkTypeCounts, toElements, withoutRareLinkTypes } from '../graph/toElements';
import { parseView, serializeView, type ViewState } from '../graph/viewState';
import './NetworkPage.css';

/** The network leaves out connection types with too few links to be worth a switch. */
export default function NetworkExplorer() {
  const all = useData();
  const data = useMemo(() => {
    const dataset = withoutRareLinkTypes(all.dataset);
    return dataset === all.dataset ? all : createIndex(dataset);
  }, [all]);
  return (
    <DataProvider index={data}>
      <NetworkView />
    </DataProvider>
  );
}

function NetworkView() {
  const data = useData();
  const elements = useMemo(() => toElements(data, import.meta.env.BASE_URL), [data]);
  const typeCounts = useMemo(() => {
    const counts = linkTypeCounts(data);
    return new Map(LINK_TYPE_IDS.filter((t) => counts.has(t)).map((t) => [t, counts.get(t)!]));
  }, [data]);
  const defaultTypes = useMemo(() => new Set([...typeCounts.keys()].filter((t) => !INITIALLY_HIDDEN.includes(t))), [typeCounts]);
  const unconnectedCount = useMemo(() => elements.filter((e) => e.group === 'nodes' && e.data.unconnected).length, [elements]);
  const categoryOrder = useMemo(() => data.categories.map((c) => c.category_id), [data]);
  const connectedArtists = useMemo(() => {
    const ids = new Set(data.dataset.edges.flatMap((e) => [e.source, e.target]));
    return data.artists.filter((a) => ids.has(a.artist_id));
  }, [data]);

  // ---- View state, in the address ----
  const [params, setParams] = useSearchParams();
  const view = useMemo(
    () => parseView(params, defaultTypes, (id) => data.artist(id) !== undefined),
    [params, defaultTypes, data],
  );
  const updateView = (change: Partial<ViewState>, { push = false } = {}) => {
    setParams(serializeView({ ...view, ...change }, defaultTypes), { replace: !push });
  };

  // Arriving at a focused view selects that artist, except on phones, where
  // the panel would cover the graph.
  const isWide = () => typeof window === 'undefined' || window.matchMedia?.('(min-width: 641px)').matches !== false;
  const [selection, setSelection] = useState<Selection | null>(() =>
    view.focus && isWide() ? { kind: 'node', id: view.focus } : null,
  );
  const [pathDraft, setPathDraft] = useState<PathDraft>(() => view.path ?? [null, null]);
  const [rearrangeToken, setRearrangeToken] = useState(0);
  const [fitRequests, setFitRequests] = useState(0);
  const [controlsOpen, setControlsOpen] = useState(false);

  // Following a link or going back to a different view updates what's chosen.
  useEffect(() => {
    if (view.focus && isWide()) setSelection({ kind: 'node', id: view.focus });
  }, [view.focus]);
  const pathKey = view.path?.join(',') ?? '';
  useEffect(() => {
    if (view.path) setPathDraft(view.path);
    else setPathDraft((draft) => (draft[0] && draft[1] ? [null, null] : draft));
    // Keyed on the path's value, not the array's identity.
  }, [pathKey]);

  const changePathDraft = (draft: PathDraft) => {
    setPathDraft(draft);
    const [from, to] = draft;
    if (from && to && from !== to) {
      updateView({ path: [from, to], focus: null }, { push: true });
      setSelection(null);
    } else if (view.path) {
      updateView({ path: null }, { push: true });
    }
  };

  // ---- Graph questions, over the visible types ----
  const adjacency = useMemo(() => buildAdjacency(data.dataset.edges, view.types), [data, view.types]);
  const scope = useMemo(() => (view.focus ? neighbourhood(adjacency, view.focus, view.depth) : null), [adjacency, view.focus, view.depth]);
  const path = useMemo(() => (view.path ? shortestPath(adjacency, view.path[0], view.path[1]) : null), [adjacency, view.path]);
  const highlight = useMemo<Highlight | null>(() => {
    if (!view.path || !path) return null;
    return {
      nodes: new Set([view.path[0], ...path.map((s) => s.to)]),
      edges: new Set(path.flatMap((s) => s.edges.map((e) => e.id))),
    };
  }, [view.path, path]);
  const sizes = useMemo(() => {
    if (!view.sizeByConnections) return null;
    return new Map([...connectionCounts(adjacency)].map(([id, n]) => [id, sizeForCount(n)]));
  }, [adjacency, view.sizeByConnections]);
  const scopeEdgeCount = useMemo(() => (scope ? edgesWithin(adjacency, scope).size : 0), [adjacency, scope]);

  // A selected line whose type is switched off, or anything outside the neighbourhood, is no longer on screen.
  const shownSelection = useMemo(() => {
    if (!selection) return null;
    if (selection.kind === 'edge') {
      const edge = data.dataset.edges.find((e) => e.id === selection.id);
      if (!edge || !view.types.has(edge.type)) return null;
      if (scope && !(scope.has(edge.source) && scope.has(edge.target))) return null;
    } else if (selection.kind === 'pair') {
      if (scope && !selection.id.split('|').every((id) => scope.has(id))) return null;
    } else if (scope && !scope.has(selection.id)) return null;
    return selection;
  }, [selection, view.types, scope, data]);

  // The matrix shows the same artists as the graph: the neighbourhood when
  // focused, otherwise everyone (artists without connections only when shown).
  const matrixArtists = useMemo(() => {
    if (view.mode !== 'matrix') return [];
    const connected = new Set(connectedArtists.map((a) => a.artist_id));
    const ids = scope ?? new Set(data.artists.map((a) => a.artist_id).filter((id) => connected.has(id) || view.showUnconnected));
    return orderArtists(data, adjacency, ids, view.order);
  }, [view.mode, view.order, view.showUnconnected, scope, connectedArtists, data, adjacency]);

  const fitKey = `${view.focus}|${view.depth}|${pathKey}|${fitRequests}`;
  const showPathPanel = Boolean(view.path) && !shownSelection;
  const panelOpen = Boolean(shownSelection) || showPathPanel;

  return (
    <div className="network-page">
      <header className="network-page__header">
        <p className="page-eyebrow">Network Explorer</p>
        <h1>Network</h1>
        <div className="view-switch" role="group" aria-label="View">
          {(['graph', 'matrix'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              className={`view-switch__option${view.mode === mode ? ' is-active' : ''}`}
              aria-pressed={view.mode === mode}
              onClick={() => updateView({ mode })}
            >
              {mode === 'graph' ? 'Graph' : 'Matrix'}
            </button>
          ))}
        </div>
        <p className="network-page__lede">
          {view.mode === 'graph'
            ? 'Each circle is an artist; each line is a documented connection. Click an artist for a summary, or a line for the evidence behind it. Drag to rearrange, scroll or pinch to zoom.'
            : 'Each row and column is an artist; each coloured stripe in a cell is one kind of connection between them. Click a name for a summary, or a cell for the evidence.'}
        </p>
      </header>
      <div className={`network-page__body${panelOpen ? ' has-panel' : ''}`}>
        <div className={`network-page__controls${controlsOpen ? ' is-open' : ''}`}>
          <button
            type="button"
            className="button network-page__controls-toggle"
            aria-expanded={controlsOpen}
            onClick={() => setControlsOpen((open) => !open)}
          >
            {controlsOpen ? 'Hide options' : 'Connections and options'}
          </button>
          <NetworkControls
            typeCounts={typeCounts}
            visibleTypes={view.types}
            onVisibleTypesChange={(types) => updateView({ types })}
            unconnectedCount={unconnectedCount}
            showUnconnected={view.showUnconnected}
            onShowUnconnectedChange={(showUnconnected) => updateView({ showUnconnected })}
            sizeByConnections={view.sizeByConnections}
            onSizeByConnectionsChange={(sizeByConnections) => updateView({ sizeByConnections })}
            artists={connectedArtists}
            pathDraft={pathDraft}
            onPathDraftChange={changePathDraft}
            onRearrange={() => setRearrangeToken((n) => n + 1)}
            onFit={() => setFitRequests((n) => n + 1)}
            mode={view.mode}
            order={view.order}
            onOrderChange={(order) => updateView({ order })}
          />
        </div>
        <div className="network-page__stage">
          <ViewBanner
            focus={view.focus}
            depth={view.depth}
            scopeSize={scope?.size ?? 0}
            scopeEdgeCount={scopeEdgeCount}
            path={view.path}
            steps={path}
            onDepthChange={(depth) => updateView({ depth })}
            onClearFocus={() => updateView({ focus: null, depth: 1 }, { push: true })}
            onClearPath={() => changePathDraft([null, null])}
          />
          {view.mode === 'matrix' && (
            <NetworkMatrix
              artists={matrixArtists}
              adjacency={adjacency}
              order={view.order}
              highlight={highlight}
              selection={shownSelection}
              onSelect={setSelection}
            />
          )}
          <NetworkCanvas
            hidden={view.mode !== 'graph'}
            elements={elements}
            visibleTypes={view.types}
            showUnconnected={view.showUnconnected}
            scope={scope}
            highlight={highlight}
            sizes={sizes}
            selection={shownSelection}
            onSelect={setSelection}
            rearrangeToken={rearrangeToken}
            fitKey={fitKey}
            categoryOrder={categoryOrder}
          />
        </div>
        {panelOpen && (
          <NetworkPanel
            selection={shownSelection}
            path={showPathPanel && view.path ? { ends: view.path, steps: path } : null}
            onSelect={setSelection}
            onClosePath={() => changePathDraft([null, null])}
            visibleTypes={view.types}
            focus={view.focus}
            onFocus={(id, depth) => {
              updateView({ focus: id, depth, path: null }, { push: true });
              setSelection({ kind: 'node', id });
            }}
            onPathFrom={(id) => {
              setPathDraft([id, null]);
              setControlsOpen(true);
              document.getElementById('path-to')?.focus();
            }}
          />
        )}
      </div>
    </div>
  );
}
