/**
 * The Network Explorer page. Loaded on demand (see NetworkPage.tsx) because
 * it pulls in Cytoscape.
 */
import { useMemo, useState } from 'react';
import { useData } from '../context/DataContext';
import { LINK_TYPE_IDS, type LinkType } from '../data/linkTypes';
import { NetworkCanvas, type Selection } from '../components/network/NetworkCanvas';
import { NetworkControls } from '../components/network/NetworkControls';
import { NetworkPanel } from '../components/network/NetworkPanel';
import { INITIALLY_HIDDEN } from '../graph/linkStyles';
import { linkTypeCounts, toElements } from '../graph/toElements';
import './NetworkPage.css';

export default function NetworkExplorer() {
  const data = useData();
  const elements = useMemo(() => toElements(data, import.meta.env.BASE_URL), [data]);
  const typeCounts = useMemo(() => {
    const counts = linkTypeCounts(data);
    // Show types in their canonical order.
    return new Map(LINK_TYPE_IDS.filter((t) => counts.has(t)).map((t) => [t, counts.get(t)!]));
  }, [data]);
  const unconnectedCount = useMemo(() => elements.filter((e) => e.group === 'nodes' && e.data.unconnected).length, [elements]);
  const categoryOrder = useMemo(() => data.categories.map((c) => c.category_id), [data]);

  const [visibleTypes, setVisibleTypes] = useState<Set<LinkType>>(
    () => new Set([...typeCounts.keys()].filter((t) => !INITIALLY_HIDDEN.includes(t))),
  );
  const [showUnconnected, setShowUnconnected] = useState(true);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [rearrangeToken, setRearrangeToken] = useState(0);
  const [fitToken, setFitToken] = useState(0);

  // A selected connection whose type is switched off is no longer on screen.
  const shownSelection =
    selection?.kind === 'edge' && !visibleTypes.has(data.dataset.edges.find((e) => e.id === selection.id)?.type as LinkType)
      ? null
      : selection;

  return (
    <div className="network-page">
      <header className="network-page__header">
        <p className="page-eyebrow">Network Explorer</p>
        <h1>Network</h1>
        <p className="network-page__lede">
          Each circle is an artist; each line is a documented connection. Click an artist for a summary, or a line for the evidence
          behind it. Drag to rearrange, scroll to zoom.
        </p>
      </header>
      <div className={`network-page__body${shownSelection ? ' has-panel' : ''}`}>
        <NetworkControls
          typeCounts={typeCounts}
          visibleTypes={visibleTypes}
          onVisibleTypesChange={setVisibleTypes}
          unconnectedCount={unconnectedCount}
          showUnconnected={showUnconnected}
          onShowUnconnectedChange={setShowUnconnected}
          onRearrange={() => setRearrangeToken((n) => n + 1)}
          onFit={() => setFitToken((n) => n + 1)}
        />
        <NetworkCanvas
          elements={elements}
          visibleTypes={visibleTypes}
          showUnconnected={showUnconnected}
          selection={shownSelection}
          onSelect={setSelection}
          rearrangeToken={rearrangeToken}
          fitToken={fitToken}
          categoryOrder={categoryOrder}
        />
        {shownSelection && <NetworkPanel selection={shownSelection} onSelect={setSelection} visibleTypes={visibleTypes} />}
      </div>
    </div>
  );
}
