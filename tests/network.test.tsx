// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { DataProvider } from '../src/context/DataContext';
import { LINK_TYPES, LINK_TYPE_IDS } from '../src/data/linkTypes';
import { NetworkPanel, firstSentences } from '../src/components/network/NetworkPanel';
import { edgeWidth, linkTypeCounts, toElements, withoutRareLinkTypes } from '../src/graph/toElements';
import { LINK_STYLES } from '../src/graph/linkStyles';
import { explorerIndex } from './helpers/explorerFixture.ts';

afterEach(cleanup);
const index = explorerIndex();

describe('link types', () => {
  it('lists derived types first, and the derived "covered" wins over the hand-entered one', () => {
    expect(LINK_TYPE_IDS.slice(0, 4)).toEqual(['shared_member', 'recording_credit', 'songwriting', 'covered']);
    expect(LINK_TYPES.covered).toMatchObject({ label: 'Cover version', derived: true, verb: 'covered' });
    expect(new Set(LINK_TYPE_IDS).size).toBe(LINK_TYPE_IDS.length);
  });

  it('describes every type, and gives every directed type a verb', () => {
    for (const type of LINK_TYPE_IDS) {
      expect(LINK_TYPES[type].description.length).toBeGreaterThan(10);
      if (LINK_TYPES[type].directed) expect(LINK_TYPES[type].verb).toBeTruthy();
    }
  });

  it('has a drawing style for every type', () => {
    for (const type of LINK_TYPE_IDS) expect(LINK_STYLES[type]).toBeDefined();
  });
});

describe('toElements', () => {
  const elements = toElements(index, '/base/');
  const nodes = elements.filter((e) => e.group === 'nodes');
  const edges = elements.filter((e) => e.group === 'edges');

  it('makes one node per artist with category color and photo', () => {
    expect(nodes).toHaveLength(index.artists.length);
    const byrds = nodes.find((n) => n.data.id === 'byrds')!;
    expect(byrds.data).toMatchObject({ label: 'The Byrds', category: 'california-folk-rock', color: '#8C9D7C', image: '/base/images/artists/byrds.jpg', unconnected: false });
    expect(byrds.classes).toBe('has-image');
  });

  it('marks artists without connections and gives uncategorized ones a neutral color', () => {
    const stub = nodes.find((n) => n.data.id === 'blue-oyster-cult')!;
    expect(stub.data).toMatchObject({ unconnected: true, image: null });
    expect(stub.classes).toBe('unconnected');
  });

  it('makes one edge per network edge, classed by type and direction', () => {
    expect(edges).toHaveLength(index.dataset.edges.length);
    const cover = edges.find((e) => e.data.type === 'covered')!;
    expect(cover.data).toMatchObject({ source: 'crosby-stills-nash-young', target: 'joni-mitchell' });
    expect(cover.classes).toBe('type-covered directed');
    expect(edges.find((e) => e.data.type === 'shared_member')!.classes).toBe('type-shared_member');
  });

  it('counts edges per type', () => {
    expect(Object.fromEntries(linkTypeCounts(index))).toEqual({ shared_member: 1, covered: 1, songwriting: 1 });
  });

  it('leaves connection types with fewer than three links out of the network', () => {
    const [shared] = index.dataset.edges.filter((e) => e.type === 'shared_member');
    const copies = [1, 2].map((n) => ({ ...shared!, id: `${shared!.id}-${n}` }));
    const dataset = { ...index.dataset, edges: [...index.dataset.edges, ...copies] };
    expect(withoutRareLinkTypes(dataset).edges.map((e) => e.type)).toEqual(['shared_member', 'shared_member', 'shared_member']);
    const common = { ...index.dataset, edges: [...index.dataset.edges.filter((e) => e.type === 'shared_member'), ...copies] };
    expect(withoutRareLinkTypes(common)).toBe(common);
  });

  it('widens edges gently with evidence, up to a limit', () => {
    expect(edgeWidth(1)).toBeCloseTo(2.4);
    expect(edgeWidth(4)).toBeGreaterThan(edgeWidth(2));
    expect(edgeWidth(1000)).toBe(7);
  });
});

describe('NetworkPanel', () => {
  const renderPanel = (selection: { kind: 'node' | 'edge'; id: string }, visible = LINK_TYPE_IDS) => {
    const onSelect = vi.fn();
    render(
      <DataProvider index={index}>
        <MemoryRouter>
          <NetworkPanel selection={selection} onSelect={onSelect} visibleTypes={new Set(visible)} />
        </MemoryRouter>
      </DataProvider>,
    );
    return onSelect;
  };

  it('summarises an artist and lists its visible neighbours', () => {
    const onSelect = renderPanel({ kind: 'node', id: 'joni-mitchell' });
    expect(screen.getByRole('heading', { name: 'Joni Mitchell' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open full profile' }).getAttribute('href')).toBe('/artists/joni-mitchell');
    expect(screen.getByText('Connected to 1')).toBeTruthy();
    expect(screen.getByText(/cover version, songwriting/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Crosby, Stills, Nash & Young' }));
    expect(onSelect).toHaveBeenCalledWith({ kind: 'node', id: 'crosby-stills-nash-young' });
  });

  it('explains when connections are hidden, and when there are none', () => {
    renderPanel({ kind: 'node', id: 'joni-mitchell' }, ['shared_member']);
    expect(screen.getByText('Its connections are of types that are switched off.')).toBeTruthy();
    cleanup();
    renderPanel({ kind: 'node', id: 'blue-oyster-cult' });
    expect(screen.getByText('No documented connections yet.')).toBeTruthy();
  });

  it('shows the evidence and sources for a connection', () => {
    const edge = index.dataset.edges.find((e) => e.type === 'shared_member')!;
    renderPanel({ kind: 'edge', id: edge.id });
    expect(screen.getByText('Shared member')).toBeTruthy();
    expect(screen.getByText('The same musician was a member of both.')).toBeTruthy();
    expect(screen.getByText(/David Crosby: The Byrds \(1964–1967\)/)).toBeTruthy();
    expect(screen.getByText(/^1 piece of evidence · from 1964$/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Source A' }).getAttribute('href')).toBe('https://example.org/a');
  });

  it('reads a directed connection with its verb', () => {
    const edge = index.dataset.edges.find((e) => e.type === 'covered')!;
    renderPanel({ kind: 'edge', id: edge.id });
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Crosby, Stills, Nash & Young covered Joni Mitchell');
  });
});

describe('firstSentences', () => {
  it('keeps the first n sentences, including closing quotes', () => {
    expect(firstSentences('One. Two "quoted." Three!', 2)).toBe('One. Two "quoted."');
    expect(firstSentences('Only one.', 2)).toBe('Only one.');
  });
});

describe('NetworkPanel: neighbourhood and path', () => {
  const renderWith = (props: Partial<Parameters<typeof NetworkPanel>[0]>) =>
    render(
      <DataProvider index={index}>
        <MemoryRouter>
          <NetworkPanel selection={null} onSelect={vi.fn()} visibleTypes={new Set(LINK_TYPE_IDS)} {...props} />
        </MemoryRouter>
      </DataProvider>,
    );

  it('offers a neighbourhood and a path from an artist with connections', () => {
    const onFocus = vi.fn();
    const onPathFrom = vi.fn();
    renderWith({ selection: { kind: 'node', id: 'byrds' }, onFocus, onPathFrom });
    fireEvent.click(screen.getByRole('button', { name: 'Show only its neighbourhood' }));
    expect(onFocus).toHaveBeenCalledWith('byrds', 1);
    fireEvent.click(screen.getByRole('button', { name: 'Find a path from here' }));
    expect(onPathFrom).toHaveBeenCalledWith('byrds');
  });

  it('offers neither for an artist without connections', () => {
    renderWith({ selection: { kind: 'node', id: 'blue-oyster-cult' }, onFocus: vi.fn(), onPathFrom: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Show only its neighbourhood' })).toBeNull();
  });

  it('lists the steps of a path, each opening its evidence', async () => {
    const { buildAdjacency, shortestPath } = await import('../src/graph/explore');
    const steps = shortestPath(buildAdjacency(index.dataset.edges, new Set(LINK_TYPE_IDS)), 'byrds', 'joni-mitchell')!;
    const onSelect = vi.fn();
    renderWith({ path: { ends: ['byrds', 'joni-mitchell'], steps }, onSelect });
    expect(screen.getByText(/^2 steps\./)).toBeTruthy();
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items[0]).toBe('The Byrds');
    expect(items[1]).toContain('Shared member');
    expect(items[2]).toMatch(/^(Cover version|Songwriting) and 1 more/);
    fireEvent.click(screen.getByRole('button', { name: 'Shared member' }));
    expect(onSelect).toHaveBeenCalledWith({ kind: 'edge', id: steps[0]!.edge.id });
  });

  it('says so when there is no path', () => {
    renderWith({ path: { ends: ['byrds', 'cream'], steps: null } });
    expect(screen.getByText(/aren’t connected through the connection types switched on/)).toBeTruthy();
  });
});

describe('matrix', () => {
  it('orders artists by category, name or connections', async () => {
    const { buildAdjacency } = await import('../src/graph/explore');
    const { orderArtists, connectedPairs, cellEdges, pairKey } = await import('../src/graph/matrix');
    const adj = buildAdjacency(index.dataset.edges, new Set(LINK_TYPE_IDS));
    const ids = new Set(index.artists.map((a) => a.artist_id));
    const order = (o: 'category' | 'name' | 'connections') => orderArtists(index, adj, ids, o).map((a) => a.artist_id);
    expect(order('name')).toEqual(['blue-oyster-cult', 'byrds', 'cream', 'crosby-stills-nash-young', 'joni-mitchell']);
    expect(order('category')).toEqual(['byrds', 'crosby-stills-nash-young', 'joni-mitchell', 'cream', 'blue-oyster-cult']);
    expect(order('connections').slice(0, 1)).toEqual(['crosby-stills-nash-young']); // linked to both the Byrds and Joni
    expect(connectedPairs(adj, ids)).toBe(2);
    expect(cellEdges(adj, 'joni-mitchell', 'crosby-stills-nash-young').map((e) => e.type)).toEqual(['songwriting', 'covered']);
    expect(pairKey('b', 'a')).toBe(pairKey('a', 'b'));
  });

  it('draws a stripe per kind of connection; a cell with several opens the pair', async () => {
    const { buildAdjacency } = await import('../src/graph/explore');
    const { orderArtists } = await import('../src/graph/matrix');
    const { NetworkMatrix } = await import('../src/components/network/NetworkMatrix');
    const adj = buildAdjacency(index.dataset.edges, new Set(LINK_TYPE_IDS));
    const artists = orderArtists(index, adj, new Set(index.artists.map((a) => a.artist_id)), 'name');
    const onSelect = vi.fn();
    render(
      <DataProvider index={index}>
        <NetworkMatrix artists={artists} adjacency={adj} order="name" highlight={null} selection={null} onSelect={onSelect} />
      </DataProvider>,
    );
    expect(screen.getAllByRole('row')).toHaveLength(6); // header + 5 artists
    const cell = screen.getAllByRole('button', { name: 'Joni Mitchell and Crosby, Stills, Nash & Young: songwriting, cover version' })[0]!;
    expect(cell.querySelectorAll('span')).toHaveLength(2);
    fireEvent.click(cell);
    expect(onSelect).toHaveBeenCalledWith({ kind: 'pair', id: 'crosby-stills-nash-young|joni-mitchell' });
    fireEvent.click(screen.getAllByRole('button', { name: 'The Byrds and Crosby, Stills, Nash & Young: shared member' })[0]!);
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'edge', id: index.dataset.edges.find((e) => e.type === 'shared_member')!.id });
    fireEvent.click(screen.getAllByRole('button', { name: /Cream/ })[0]!);
    expect(onSelect).toHaveBeenLastCalledWith({ kind: 'node', id: 'cream' });
  });

  it('lists every kind of connection for a pair in the panel', () => {
    render(
      <DataProvider index={index}>
        <MemoryRouter>
          <NetworkPanel selection={{ kind: 'pair', id: 'crosby-stills-nash-young|joni-mitchell' }} onSelect={vi.fn()} visibleTypes={new Set(LINK_TYPE_IDS)} />
        </MemoryRouter>
      </DataProvider>,
    );
    expect(screen.getByText('2 kinds of connection')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Songwriting', 'Cover version']);
  });
});
