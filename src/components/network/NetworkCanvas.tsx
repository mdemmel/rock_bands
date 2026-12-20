/**
 * The one component that owns the Cytoscape instance.
 *
 * The graph is created once with every node and edge. Props are applied
 * imperatively by small effects: switching a link type off adds a `hidden`
 * class to its edges, and nothing is laid out again, so nodes never move. The
 * layout runs once at start (deterministic, so the same data gives the same
 * picture) and again only when `rearrangeToken` changes.
 */
import { useEffect, useRef } from 'react';
import cytoscape, { type Core, type ElementDefinition, type NodeSingular } from 'cytoscape';
import fcose from 'cytoscape-fcose';
import type { LinkType } from '../../data/linkTypes';
import { networkStyle } from '../../graph/style';

cytoscape.use(fcose);

export type Selection = { kind: 'node' | 'edge'; id: string };

interface NetworkCanvasProps {
  elements: ElementDefinition[];
  visibleTypes: ReadonlySet<LinkType>;
  showUnconnected: boolean;
  selection: Selection | null;
  onSelect: (selection: Selection | null) => void;
  /** Increment to re-run the layout on the visible graph. */
  rearrangeToken: number;
  /** Increment to zoom to fit everything visible. */
  fitToken: number;
  /** Category order, used to seed the initial layout so categories start near each other. */
  categoryOrder: string[];
}

const PARK_COLUMNS = 8;
const PARK_GAP_X = 120;
const PARK_GAP_Y = 80;

export function NetworkCanvas(props: NetworkCanvasProps) {
  const { elements, visibleTypes, showUnconnected, selection, onSelect, rearrangeToken, fitToken, categoryOrder } = props;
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

    cy.nodes('.unconnected').toggleClass('hidden', !showUnconnected);
    initialLayout(cy, categoryOrder);

    // The canvas narrows when the side panel opens: keep Cytoscape's idea of
    // its size in step, and keep the same point of the graph in the middle.
    let last = { w: container.current!.clientWidth, h: container.current!.clientHeight };
    const observer = new ResizeObserver(() => {
      const el = container.current;
      if (!el) return;
      const { clientWidth: w, clientHeight: h } = el;
      if (w === last.w && h === last.h) return;
      const pan = cy.pan();
      cy.resize();
      cy.pan({ x: pan.x + (w - last.w) / 2, y: pan.y + (h - last.h) / 2 });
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

  // Visibility and highlighting. Classes only: positions are never touched.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.edges().forEach((edge) => {
        edge.toggleClass('hidden', !visibleTypes.has(edge.data('type') as LinkType));
      });
      cy.nodes('.unconnected').toggleClass('hidden', !showUnconnected);

      cy.elements().removeClass('faded selected');
      if (!selection) return;
      const target = cy.getElementById(selection.id);
      if (target.empty() || target.hasClass('hidden')) return;
      target.addClass('selected');
      let keep = target.union(target.connectedNodes());
      if (selection.kind === 'node') {
        const edges = (target as NodeSingular).connectedEdges().not('.hidden');
        keep = keep.union(edges).union(edges.connectedNodes());
      }
      cy.elements().not(keep).addClass('faded');
    });
    // Wait for the panel to open and the canvas to resize before checking.
    if (!selection) return;
    const timer = window.setTimeout(() => bringIntoView(cy, selection.id), 80);
    return () => window.clearTimeout(timer);
  }, [visibleTypes, showUnconnected, selection]);

  // Showing or hiding the parked artists changes what should be in view.
  const firstUnconnected = useRef(true);
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    if (firstUnconnected.current) {
      firstUnconnected.current = false;
      return;
    }
    cy.animate({ fit: { eles: cy.elements().not('.hidden'), padding: 40 }, duration: 300 });
  }, [showUnconnected]);

  // Rearrange on request.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || rearrangeToken === 0) return;
    runLayout(cy, { randomize: true, animate: true });
  }, [rearrangeToken]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || fitToken === 0) return;
    cy.animate({ fit: { eles: cy.elements().not('.hidden'), padding: 40 }, duration: 300 });
  }, [fitToken]);

  return <div ref={container} className="network-canvas" role="img" aria-label="Network of artists and their connections" />;
}

/**
 * Deterministic first layout: connected artists start on a circle ordered by
 * category, then the force layout settles them (no randomness, so the same
 * data always gives the same picture).
 */
function initialLayout(cy: Core, categoryOrder: string[]) {
  const connected = cy.nodes().not('.unconnected');
  const rank = (n: { data: (key: string) => unknown }) => {
    const i = categoryOrder.indexOf(String(n.data("category")));
    return i < 0 ? categoryOrder.length : i;
  };
  const ordered = connected.sort((a, b) => rank(a) - rank(b) || String(a.data('label')).localeCompare(String(b.data('label'))));
  const radius = Math.max(200, ordered.length * 22);
  ordered.forEach((node, i) => {
    const angle = (2 * Math.PI * i) / ordered.length;
    node.position({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
  });
  runLayout(cy, { randomize: false, animate: false });
}

function runLayout(cy: Core, { randomize, animate }: { randomize: boolean; animate: boolean }) {
  const nodes = cy.nodes().not('.unconnected');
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
    cy.fit(cy.elements().not('.hidden'), 40);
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

/** Pan (not zoom) so the element is on screen, if it isn't already. */
function bringIntoView(cy: Core, id: string) {
  const target = cy.getElementById(id);
  if (target.empty() || target.hasClass('hidden')) return;
  const box = target.renderedBoundingBox({});
  const margin = 60;
  const fits = box.x1 >= margin && box.y1 >= margin && box.x2 <= cy.width() - margin && box.y2 <= cy.height() - margin;
  if (!fits) cy.animate({ center: { eles: target }, duration: 300 });
}
