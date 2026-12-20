/**
 * The one component that owns the Cytoscape instance.
 *
 * The graph is created once with every node and edge. Props are applied
 * imperatively by small effects that only change classes and node sizes:
 * switching a link type off, focusing on a neighbourhood or highlighting a
 * path never moves a node. The layout runs once at start (deterministic, so
 * the same data gives the same picture) and again only when `rearrangeToken`
 * changes.
 */
import { useEffect, useRef } from 'react';
import cytoscape, { type Core, type ElementDefinition, type NodeSingular } from 'cytoscape';
import fcose from 'cytoscape-fcose';
import type { LinkType } from '../../data/linkTypes';
import { NODE_SIZE, UNCONNECTED_SIZE, networkStyle } from '../../graph/style';

cytoscape.use(fcose);

/** What is clicked: an artist, a connection, or (in the matrix) a pair of artists with several connections ("a|b"). */
export type Selection = { kind: 'node' | 'edge' | 'pair'; id: string };

export interface Highlight {
  nodes: ReadonlySet<string>;
  edges: ReadonlySet<string>;
}

interface NetworkCanvasProps {
  elements: ElementDefinition[];
  visibleTypes: ReadonlySet<LinkType>;
  showUnconnected: boolean;
  /** When set, only these artists are shown (a neighbourhood). */
  scope: ReadonlySet<string> | null;
  /** When set, these are emphasised and everything else is faded (a path). */
  highlight: Highlight | null;
  /** Node diameters by artist id; null for equal sizes. */
  sizes: ReadonlyMap<string, number> | null;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  /** Increment to re-run the layout on the visible graph. */
  rearrangeToken: number;
  /** Change to zoom to fit the highlighted or visible part of the graph. */
  fitKey: string;
  /** Category order, used to seed the initial layout so categories start near each other. */
  categoryOrder: string[];
  /** Kept mounted (so positions survive) but not shown, e.g. while the matrix is on screen. */
  hidden?: boolean;
}

const PARK_COLUMNS = 8;
const PARK_GAP_X = 120;
const PARK_GAP_Y = 80;
const FIT_PADDING = 40;

export function NetworkCanvas(props: NetworkCanvasProps) {
  const { elements, visibleTypes, showUnconnected, scope, highlight, sizes, selection, onSelect, rearrangeToken, fitKey, categoryOrder, hidden = false } = props;
  const container = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Create the graph once.
  useEffect(() => {
    const cy = cytoscape({
      container: container.current,
      elements,
      style: networkStyle(),
      layout: { name: 'preset' },
      minZoom: 0.15,
      maxZoom: 3,
      autounselectify: true, // selection is React state, shown with the .selected class
      boxSelectionEnabled: false,
    });
    cyRef.current = cy;

    cy.on('tap', 'node', (e) => onSelectRef.current({ kind: 'node', id: e.target.id() }));
    cy.on('tap', 'edge', (e) => onSelectRef.current({ kind: 'edge', id: e.target.id() }));
    cy.on('tap', (e) => {
      if (e.target === cy) onSelectRef.current(null);
    });
    cy.on('mouseover', 'node, edge', (e) => {
      e.target.addClass('hover');
      container.current?.classList.add('is-pointing');
    });
    cy.on('mouseout', 'node, edge', (e) => {
      e.target.removeClass('hover');
      container.current?.classList.remove('is-pointing');
    });

    initialLayout(cy, categoryOrder);

    // The canvas changes size when the side panel opens: keep Cytoscape's
    // idea of its size in step, and keep the same point of the graph in the middle.
    let last = { w: container.current!.clientWidth, h: container.current!.clientHeight };
    const observer = new ResizeObserver(() => {
      const el = container.current;
      if (!el) return;
      const { clientWidth: w, clientHeight: h } = el;
      if (w === last.w && h === last.h) return;
      const wasHidden = last.w === 0 || last.h === 0;
      const pan = cy.pan();
      cy.resize();
      // Coming back from hidden (the matrix view), the page asks for a fresh
      // fit; otherwise keep the same point of the graph in the middle.
      if (!wasHidden) cy.pan({ x: pan.x + (w - last.w) / 2, y: pan.y + (h - last.h) / 2 });
      last = { w, h };
    });
    observer.observe(container.current!);
    if (import.meta.env.DEV) (window as unknown as { __cy?: Core }).__cy = cy;

    return () => {
      observer.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
    // Created once: the element list is fixed for the life of the page, and
    // later prop changes are applied by the effects below.
  }, []);

  // Node sizes.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.nodes().forEach((node) => {
        const base = node.hasClass('unconnected') ? UNCONNECTED_SIZE : NODE_SIZE;
        node.data('size', sizes ? (sizes.get(node.id()) ?? base) : base);
      });
    });
  }, [sizes]);

  // Visibility and highlighting. Classes only: positions are never touched.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.edges().forEach((edge) => {
        edge.toggleClass('hidden', !visibleTypes.has(edge.data('type') as LinkType));
      });
      cy.nodes().forEach((node) => {
        const outOfScope = scope ? !scope.has(node.id()) : node.hasClass('unconnected') && !showUnconnected;
        node.toggleClass('hidden', outOfScope);
      });
      // An edge to a hidden node is hidden too.
      cy.nodes('.hidden').connectedEdges().addClass('hidden');

      cy.elements().removeClass('faded selected path');
      if (highlight) {
        cy.nodes().forEach((n) => {
          n.addClass(highlight.nodes.has(n.id()) ? 'path' : 'faded');
        });
        cy.edges().forEach((e) => {
          e.addClass(highlight.edges.has(e.id()) ? 'path' : 'faded');
        });
      }
      if (!selection) return;
      if (selection.kind === 'pair') {
        const [a, b] = selection.id.split('|') as [string, string];
        const ends = cy.getElementById(a).union(cy.getElementById(b));
        const pair = ends.union(ends.edgesWith(ends).not('.hidden'));
        pair.addClass('selected').removeClass('faded');
        if (!highlight) cy.elements().not(pair).addClass('faded');
        return;
      }
      const target = cy.getElementById(selection.id);
      if (target.empty() || target.hasClass('hidden')) return;
      target.addClass('selected').removeClass('faded');
      if (highlight) return; // keep the path in view; only mark the selection
      let keep = target.union(target.connectedNodes());
      if (selection.kind === 'node') {
        const edges = (target as NodeSingular).connectedEdges().not('.hidden');
        keep = keep.union(edges).union(edges.connectedNodes());
      }
      cy.elements().not(keep).addClass('faded');
    });
    // Wait for the panel to open and the canvas to resize before checking.
    if (!selection) return;
    const focusId = selection.kind === 'pair' ? selection.id.split('|')[0]! : selection.id;
    const timer = window.setTimeout(() => bringIntoView(cy, focusId), 80);
    return () => window.clearTimeout(timer);
  }, [visibleTypes, showUnconnected, scope, highlight, selection]);

  // Zoom to what matters when the view changes (or on request).
  const firstFit = useRef(true);
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || hidden) return;
    const target = highlight ? cy.nodes('.path') : cy.elements().not('.hidden');
    if (target.empty()) return;
    const duration = firstFit.current ? 0 : 350;
    firstFit.current = false;
    // After the panel has opened and the canvas has its final size.
    const timer = window.setTimeout(() => {
      cy.stop();
      cy.animate({ ...fitView(cy, target, highlight || scope ? 70 : FIT_PADDING), duration });
    }, 90);
    return () => window.clearTimeout(timer);
    // Runs when the fit key changes or the canvas is shown again; the other values are read as they are then.
  }, [fitKey, hidden]);

  // Rearrange on request.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || rearrangeToken === 0) return;
    runLayout(cy, { randomize: true, animate: true });
  }, [rearrangeToken]);

  return (
    <div
      ref={container}
      className="network-canvas"
      hidden={hidden}
      role="img"
      aria-label="Network of artists and their connections"
    />
  );
}

/**
 * Deterministic first layout: connected artists start on a circle ordered by
 * category, then the force layout settles them (no randomness, so the same
 * data always gives the same picture).
 */
function initialLayout(cy: Core, categoryOrder: string[]) {
  const connected = cy.nodes().not('.unconnected');
  const rank = (n: { data: (key: string) => unknown }) => {
    const i = categoryOrder.indexOf(String(n.data('category')));
    return i < 0 ? categoryOrder.length : i;
  };
  const ordered = connected.sort((a, b) => rank(a) - rank(b) || String(a.data('label')).localeCompare(String(b.data('label'))));
  const radius = Math.max(200, ordered.length * 22);
  ordered.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / ordered.length;
    node.position({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
  });
  runLayout(cy, { randomize: false, animate: false, all: true });
}

/**
 * Force layout of the connected artists. "Rearrange" lays out only what is
 * on screen (e.g. just a neighbourhood); hidden artists keep their places.
 */
function runLayout(cy: Core, { randomize, animate, all = false }: { randomize: boolean; animate: boolean; all?: boolean }) {
  let nodes = cy.nodes().not('.unconnected');
  if (!all) nodes = nodes.not('.hidden');
  if (nodes.empty()) return;
  const eles = nodes.union(nodes.edgesWith(nodes).not('.hidden'));
  const layout = eles.layout({
    name: 'fcose',
    quality: 'proof',
    randomize,
    animate,
    animationDuration: 600,
    fit: false,
    nodeRepulsion: () => 22000,
    idealEdgeLength: () => 150,
    edgeElasticity: () => 0.3,
    nodeSeparation: 90,
    packComponents: true,
    numIter: 2500,
  } as cytoscape.LayoutOptions);
  layout.one('layoutstop', () => {
    parkUnconnected(cy);
    cy.animate({ fit: { eles: cy.elements().not('.hidden'), padding: FIT_PADDING }, duration: animate ? 300 : 0 });
  });
  layout.run();
}

/** Artists without connections go in a tidy grid under the graph. */
function parkUnconnected(cy: Core) {
  const parked = cy.nodes('.unconnected').sort((a, b) => String(a.data('label')).localeCompare(String(b.data('label'))));
  if (parked.empty()) return;
  const box = cy.nodes().not('.unconnected').boundingBox();
  const left = Number.isFinite(box.x1) ? box.x1 : 0;
  const top = Number.isFinite(box.y2) ? box.y2 + 140 : 0;
  parked.forEach((node, i) => {
    node.position({ x: left + (i % PARK_COLUMNS) * PARK_GAP_X, y: top + Math.floor(i / PARK_COLUMNS) * PARK_GAP_Y });
  });
}

/**
 * Zoom and pan that fit `eles` in the canvas, but never zoom in past
 * MAX_FIT_ZOOM (a small neighbourhood shouldn't fill the screen with one photo).
 */
const MAX_FIT_ZOOM = 1.4;
function fitView(cy: Core, eles: cytoscape.NodeCollection | cytoscape.CollectionReturnValue, padding: number) {
  const box = eles.boundingBox({});
  const w = cy.width();
  const h = cy.height();
  const zoom = Math.max(
    cy.minZoom(),
    Math.min(MAX_FIT_ZOOM, (w - 2 * padding) / Math.max(box.w, 1), (h - 2 * padding) / Math.max(box.h, 1)),
  );
  return { zoom, pan: { x: w / 2 - zoom * (box.x1 + box.w / 2), y: h / 2 - zoom * (box.y1 + box.h / 2) } };
}

/** Pan (not zoom) so the element is on screen, if it isn't already. */
function bringIntoView(cy: Core, id: string) {
  const target = cy.getElementById(id);
  if (target.empty() || target.hasClass('hidden')) return;
  const box = target.renderedBoundingBox({});
  const margin = 60;
  const fits = box.x1 >= margin && box.y1 >= margin && box.x2 <= cy.width() - margin && box.y2 <= cy.height() - margin;
  if (!fits) cy.animate({ center: { eles: target }, duration: 300 });
}
