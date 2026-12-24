// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { DataProvider } from '../src/context/DataContext';
import { AppRoutes } from '../src/routes';
import { explorerIndex } from './helpers/explorerFixture.ts';

afterEach(cleanup);

function renderAt(path: string) {
  return render(
    <DataProvider index={explorerIndex()}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </DataProvider>,
  );
}

describe('artist profile', () => {
  it('shows a full profile: photo, facts, members, songs, connections and sources', () => {
    renderAt('/artists/byrds');
    expect(screen.getByRole('heading', { level: 1, name: 'The Byrds' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'The Byrds in 1965' })).toBeTruthy();
    expect(screen.getByText(/Photo: Someone/)).toBeTruthy();
    expect(screen.getByText('A test bio of the Byrds.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Listen on Spotify' }).getAttribute('href')).toBe('https://open.spotify.com/artist/byrds');
    expect(screen.getByText('Los Angeles, United States')).toBeTruthy();
    expect(screen.getByText('1964–1973')).toBeTruthy();

    const members = screen.getByRole('heading', { name: 'Members' }).parentElement!;
    expect(within(members).getByText('David Crosby')).toBeTruthy();
    // Crosby's other band links to its profile.
    expect(within(members).getByRole('link', { name: 'Crosby, Stills, Nash & Young' }).getAttribute('href')).toBe('/artists/crosby-stills-nash-young');

    expect(screen.getByText('Eight Miles High')).toBeTruthy();
    expect(screen.getByText('A test fact about the Byrds.')).toBeTruthy();
    expect(screen.getByText('reported')).toBeTruthy(); // the fact's certainty

    const connections = screen.getByRole('heading', { name: 'Connections' }).parentElement!;
    expect(within(connections).getByText('Shared member')).toBeTruthy();
    expect(within(connections).getByText(/David Crosby: The Byrds \(1964–1967\)/)).toBeTruthy();

    expect(screen.getByRole('link', { name: 'See its connections in the network' }).getAttribute('href')).toBe('/network?focus=byrds');

    const sources = screen.getByRole('heading', { name: 'Sources' }).parentElement!;
    expect(within(sources).getByRole('link', { name: 'Source A' })).toBeTruthy();
  });

  it('handles a stub: lettered tile, a note, and no connections', () => {
    const { container } = renderAt('/artists/blue-oyster-cult');
    expect(screen.getByRole('heading', { level: 1, name: 'Blue Öyster Cult' })).toBeTruthy();
    expect(container.querySelector('.artist-photo--monogram')!.textContent).toBe('BÖ');
    expect(screen.getByText(/hasn’t been written yet/)).toBeTruthy();
    expect(screen.getByText('No documented connections yet.')).toBeTruthy();
    expect(screen.getByText('Year not yet sourced')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Members' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Listen on Spotify' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'See its connections in the network' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Sources' })).toBeNull();
  });

  it('uses the person’s photo for a solo artist without a band photo, and lists covers', () => {
    renderAt('/artists/joni-mitchell');
    expect(screen.getByRole('img', { name: 'Joni Mitchell on stage' })).toBeTruthy();
    expect(screen.getByText(/Covered by/).textContent).toContain('Crosby, Stills, Nash & Young (1970)');
  });

  it('shows a not-found message for an unknown id', () => {
    renderAt('/artists/nobody');
    expect(screen.getByText('We don’t have that artist.')).toBeTruthy();
  });
});

describe('artists page', () => {
  it('lists all artists and filters from the URL', () => {
    renderAt('/artists');
    expect(screen.getByText('5 artists')).toBeTruthy();
    cleanup();
    renderAt('/artists?q=crosby');
    expect(screen.getByText('2 of 5 artists')).toBeTruthy();
    expect(screen.getByText('Member: David Crosby')).toBeTruthy();
  });

  it('filters when a menu changes and can clear filters', () => {
    renderAt('/artists');
    fireEvent.change(screen.getByLabelText('Origin'), { target: { value: 'United Kingdom' } });
    expect(screen.getByText('1 of 5 artists')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Cream/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('5 artists')).toBeTruthy();
  });

  it('says so when nothing matches', () => {
    renderAt('/artists?q=zzzz');
    expect(screen.getByText('No artists match.')).toBeTruthy();
  });
});

describe('global search', () => {
  it('suggests results and opens the chosen artist with the keyboard', () => {
    renderAt('/');
    const box = screen.getByRole('combobox', { name: 'Search artists, musicians and songs' });
    fireEvent.change(box, { target: { value: 'crosby' } });
    const options = screen.getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual([
      'ArtistCrosby, Stills, Nash & YoungSupergroup · United States',
      'MusicianDavid CrosbyMember of The Byrds, Crosby, Stills, Nash & Young',
    ]);
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByRole('heading', { level: 1, name: 'The Byrds' })).toBeTruthy();
  });

  it('opens the full Artists search on Enter with nothing highlighted', () => {
    renderAt('/');
    const box = screen.getByRole('combobox');
    fireEvent.change(box, { target: { value: 'woodstock' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByRole('heading', { level: 1, name: 'Artists' })).toBeTruthy();
    expect(screen.getByText('2 of 5 artists')).toBeTruthy();
  });
});

describe('member notes', () => {
  it('shows a note shared by several stints only once', async () => {
    const { explorerDataset } = await import('./helpers/explorerFixture.ts');
    const { createIndex } = await import('../src/data/index.ts');
    const dataset = explorerDataset();
    for (const m of dataset.tables.memberships) if (m.person_id === 'david-crosby') m.notes = 'Shared note.';
    dataset.tables.memberships.push({ ...dataset.tables.memberships[2]!, membership_id: 'm9', start_year: 1973, end_year: 1974 });
    render(
      <DataProvider index={createIndex(dataset)}>
        <MemoryRouter initialEntries={['/artists/crosby-stills-nash-young']}>
          <AppRoutes />
        </MemoryRouter>
      </DataProvider>,
    );
    expect(screen.getAllByText('Shared note.')).toHaveLength(1);
    expect(screen.getByText(/1968–2015, 1973–1974/)).toBeTruthy();
  });
});

describe('timeline page', () => {
  it('lists derived events by decade and year', () => {
    renderAt('/timeline');
    expect(screen.getByRole('heading', { level: 1, name: 'A timeline of classic rock' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: '1960s' })).toBeTruthy();
    expect(screen.getByText('David Crosby leaves The Byrds')).toBeTruthy();
    expect(screen.getByText('12 events')).toBeTruthy();
  });

  it('filters by artist from the address, and links profiles to it', () => {
    renderAt('/timeline?artist=byrds');
    expect(screen.getByRole('heading', { level: 1, name: 'The Byrds: a timeline' })).toBeTruthy();
    expect(screen.getByText('4 events of 12')).toBeTruthy();
    cleanup();
    renderAt('/artists/byrds');
    expect(screen.getByRole('link', { name: 'See its timeline' }).getAttribute('href')).toBe('/timeline?artist=byrds');
  });

  it('switches kinds of event on and off', () => {
    renderAt('/timeline');
    fireEvent.click(screen.getByRole('button', { name: 'Song releases' }));
    expect(screen.getByRole('button', { name: 'Song releases' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText('8 events of 12')).toBeTruthy();
    for (const name of ['Beginnings', 'Lineup changes', 'Milestones', 'Endings']) fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByText('No events match.')).toBeTruthy();
  });
});

describe('home page', () => {
  it('links the three ways in and lists every category from the data', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Who Plays This Again?' })).toBeTruthy();
    const methods = screen.getByRole('region', { name: 'Choose your method of exploration' });
    const hrefs = within(methods)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/artists', '/network', '/lab']);

    const landscape = screen.getByRole('region', { name: 'The Musical Landscape' });
    const { categories } = explorerIndex().dataset.tables;
    const links = within(landscape).getAllByRole('link');
    expect(links).toHaveLength(categories.length);
    categories.forEach((c, k) => {
      expect(links[k]!.textContent).toContain(c.name);
      expect(links[k]!.textContent).toContain(c.category_id);
      expect(links[k]!.getAttribute('href')).toBe(`/artists?category=${c.category_id}`);
    });
  });
});
