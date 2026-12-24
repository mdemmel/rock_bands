# Who Plays This Again?

An interactive classic rock field guide: identify artists and songs, read their
history, and explore the documented connections between them.

Built with React, TypeScript and Vite. It is a fully static site with no
backend, hosted on GitHub Pages.

> **Status:** The Artist Explorer, Network Explorer, Matrix Lab, Timeline and
> Playlist pages work. The playlist's Spotify link is the `spotify_url` in
> `data/playlists.csv`.


## Sharing a network view

Everything the Network page shows is kept in its address, so a view can be
bookmarked or sent. For example:

- `#/network?focus=eagles&depth=2`: the Eagles and everyone within two steps
- `#/network?path=joni-mitchell,journey`: the shortest path between two artists
- `#/network?types=shared_member,covered&size=connections`: only shared members
  and covers, with artists sized by how many others they connect to
- `#/network?view=matrix&order=connections`: the same connections as a matrix
  (one row and column per artist, a coloured stripe per kind of connection),
  most-connected artists first

Settings left at their defaults don't appear in the address. Which connection
types start switched off is set by `INITIALLY_HIDDEN` in `src/graph/linkStyles.ts`.

## Matrix Lab

`#/lab` treats the network as a sparse matrix *A* for readers who know
numerical linear algebra. Row and column *k* is the *k*-th artist in
`artists.csv` order. *a<sub>ij</sub>* is the number of switched-on connection
types from artist *i* to artist *j* (or 1, with "pattern" entries). An
undirected type fills both (*i*, *j*) and (*j*, *i*); a directed type *i* → *j*
fills (*i*, *j*) only. The amount of evidence behind a link does not enter *A*,
and the diagonal is zero. The same rare types as on the Network page are left
out. Numerical rank counts singular values above *n*·ε·σ<sub>1</sub>.

Orderings (Reordering section) are permutations *p* with *p<sub>k</sub>* the
artist at position *k*, so (*PAP*<sup>T</sup>)<sub>*kl*</sub> = *a*<sub>*p<sub>k</sub>p<sub>l</sub>*</sub>.
The graph orderings use *Â* = max(*A*, *A*<sup>T</sup>). Two are checked
against R in `tests/orderings.test.ts`:

- **AMD** (`src/lab/amd.ts`) is a port of SuiteSparse AMD (BSD-3, notice kept
  in the file), followed by the column-count-weighted elimination-tree
  postorder CHOLMOD applies. It reproduces the permutation of R's
  `Matrix::Cholesky(perm = TRUE)` exactly.
- **RCM** follows SPARSPAK's GENRCM. With `spamCompatible` it reproduces the
  GENRCM routine in R's spam package exactly. That routine never re-sorts
  the first neighbour it adds; the lab itself sorts all of them, as SPARSPAK
  does.

The Sparse Factorization section factors *PMP*<sup>T</sup> = *LL*<sup>T</sup>
with *M* = *D* − *Â* + α*I* (`src/lab/cholesky.ts`). It is an up-looking
sparse Cholesky over the symbolic structure from the elimination tree, with
no reordering of its own. The tests check *L* entry by entry against R's
`Cholesky(PMPᵀ, perm = FALSE)`. They also confirm that R's
`Cholesky(M, perm = TRUE)` holds the factor of `M[perm, perm]`, the same
convention the lab uses. Fill-in is counted in permuted coordinates and
checked against dense elimination.

The reference results are in `tests/fixtures/`. To regenerate them, run
`Rscript scripts/lab-reference.R` (needs R with Matrix and jsonlite), then
`node scripts/lab-reference-rcm.mjs <genrcm>` (instructions for compiling
spam's GENRCM are at the top of that script). Neither is needed to run the
tests or build the site.

## Requirements

- Node.js **22.22 or newer** (`node -v`). With nvm: `nvm install 22 && nvm use 22`.
- npm (bundled with Node).

## Running locally

```sh
npm install        # first time only
npm run dev        # development server with hot reload → http://localhost:5173/rock_bands/
```

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Type-checks, then builds the production site into `dist/` |
| `npm run preview` | Serves the built `dist/` at http://localhost:4173/rock_bands/ |
| `npm run typecheck` | Type-checks only |
| `npm test` | Runs the unit tests |
| `npm run data` | Validates `data/*.csv` and writes `src/generated/dataset.json` (also runs before `dev` and `build`) |
| `npm run data:check` | Validates only, listing every warning |
| `npm run import:playlist` | Merges `spotify_playlist.csv` into the data (see below) |

## Project structure

```
data/                 CSV source tables: the single source of truth for content
public/images/        artist and people photos (credited in data/images.csv)
scripts/              data validation, JSON build and playlist import
src/data/schema.ts    the table definitions (columns, types, links between tables)
src/data/derive/      artist-to-artist connections, worked out from the tables
src/data/index.ts     lookups the pages use (members, songs, related artists…)
src/data/search.ts    search and filtering
src/graph/            turning the data into the network graph, and how it is drawn
                      (linkStyles.ts sets each connection type's line color)
src/lab/             Matrix Lab numerics: CSC sparse matrices, the artist
                      adjacency matrix, structural metrics, dense SVD/eigen,
                      orderings (AMD port, RCM, spectral), symbolic analysis
src/generated/        dataset.json built from data/ (not committed)
tests/                unit tests and small fixture datasets
src/
  main.tsx            entry point: fonts, global CSS, mounts <App>
  App.tsx             route table (HashRouter)
  components/         reusable UI (NavBar, Layout, …)
  pages/              one component per route
  styles/tokens.css   design tokens: colors, category colors, fonts, spacing
  styles/global.css   base typography and layout
.github/workflows/    GitHub Pages deployment
```

Routes use hash URLs (`…/rock_bands/#/artists/cream`) so that deep links work
on GitHub Pages without server configuration.

## Editing the data

All content lives in CSV files in `data/`. Open them in Excel, Numbers or
Google Sheets, edit, and save as CSV (UTF-8). Then run `npm run data`: it
checks everything and tells you the file, row and column of any problem.
Errors stop the build; warnings (such as "no photo yet") do not.

| File | One row per |
|---|---|
| `artists.csv` | band or solo act |
| `people.csv` | musician (a solo artist is both a person and an artist, linked by `solo_artist_id`) |
| `memberships.csv` | person in a band, with years and role |
| `songs.csv` | recording (`original_song_id` marks a cover) |
| `credits.csv` | person credited on a song: songwriter, performer, guest_performer, producer, engineer |
| `relationships.csv` | documented link: influence, toured_with, answer_song, family, married, collaboration… |
| `facts.csv` | interesting fact about an artist |
| `sources.csv` | book, article or web page that backs up a claim |
| `images.csv` | photo, with its creator and license |
| `categories.csv` | musical category and its color |
| `playlists.csv`, `playlist_tracks.csv` | playlists and their songs |
| `timeline_events.csv` | dated event for the timeline |

Rules the checker enforces:

- **Ids** are lowercase with hyphens (`eric-clapton`, `cream`) and must never
  change once created, because other files point to them.
- **Empty cell = unknown.** Never fill a gap with a guess.
- **Every membership, credit, relationship, fact and timeline event needs a
  source** in `source_ids` (several ids separated by `;`), unless its
  `certainty` column says `uncertain`. Certainty is `confirmed` (blank also
  means confirmed), `reported` or `uncertain`.
- Years are four digits; dates are `YYYY-MM-DD`; true/false columns accept
  `true`/`false` or `yes`/`no`. If a spreadsheet reformats dates, set those
  columns to text.
- `profile_status` is `complete`, `partial` or `stub`. Every artist except a
  stub needs a `category_id`.

### How connections between artists are worked out

You never enter artist-to-artist connections by hand, except for the
documented ones in `relationships.csv`. `npm run data` derives the rest
(code in `src/data/derive/`):

| Connection | Comes from |
|---|---|
| Shared member | a person with memberships in both artists (a solo career counts: `people.solo_artist_id`) |
| Recording credit | a performer, guest, producer or engineer credit on a song, by someone who was in another band *at the time* (by the song's `year` and the membership years) |
| Songwriting | the same, for songwriter credits |
| Cover version | a song whose `original_song_id` points to another artist's recording |
| Relationships | rows in `relationships.csv`; a row about a *person* connects the artists that person belonged to at the time (`start_year`) |
| Romantic (shared partner) | two people who each have a `romantic` or `married` row with the *same* person. Their artists are linked as romantic even if that partner was never in a band (e.g. Pattie Boyd, married to George Harrison and then Eric Clapton). Add the partner to `people.csv` with no memberships. |

So **membership years matter**: if someone left a band and came back, enter
one membership row per stint. When no band of a person matches the year,
all of their bands are used and the connection is marked as inferred
("Alan Parsons, later of The Alan Parsons Project, engineered…").

### The timeline

Most timeline events are generated from data you already edit, so nothing is
entered twice:

| Event | Comes from |
|---|---|
| A band forms, a solo career begins | `active_start` in `artists.csv` |
| A band's final year | `active_end` in `artists.csv` |
| Members join, rejoin or leave | `memberships.csv` (one row per stint); changes to one band in one year are grouped |
| Song releases | songs in `songs.csv` with a `year` |

Everything else (landmark albums, concerts, deaths, honours) goes in
`timeline_events.csv`, one row per event: `year` (required), `month` and `day`
(only when a source gives them), a short `title`, a one- or two-sentence
`description`, the `artist_ids` involved (separated by `;`), `certainty` and
`source_ids`. Don't add an event for something already generated above.
Stub artists don't appear on the timeline until their profile is filled in.

### Adding a photo

Put the file in `public/images/artists/` (or `people/`), add a row to
`images.csv`, and put its `image_id` on the artist. Only `image_id`, `file`,
`alt_text` and `creator` are required. `license` and `source_url` are
optional (you'll see a warning when they're blank); fill them in when you
know them, since photos from
[Wikimedia Commons](https://commons.wikimedia.org) list both. Artists without a photo get a lettered tile in
their category color.

### Updating from the Spotify playlist

Export the playlist to `spotify_playlist.csv` (same columns as the current
file) and run `npm run import:playlist`. It is safe to run any number of times:

- New tracks become draft rows in `songs.csv` and new artists become stub rows
  in `artists.csv`. Existing rows are never changed, so your edits are kept.
- The original release `year` and `album` are left blank: the export's dates
  often belong to a compilation or remaster, so they are stored separately
  (`album_on_playlist`, `release_date_on_playlist`) and the real ones need a source.
- Tracks taken off the playlist are marked `removed` in `playlist_tracks.csv`,
  not deleted.
- When a track lists several artists ("Santana,Rob Thomas"), the first is the
  performer and the others are listed for you to turn into credits. Band names
  that contain commas are listed in `scripts/import-config.ts`.

## Deploying

The site deploys automatically to GitHub Pages when changes are pushed to `main`.

One-time setup:

1. Create a GitHub repository named **`rock_bands`** and push this project to it.
   If you choose a different name, change `base` in `vite.config.ts` to match.
2. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`. The *Deploy to GitHub Pages* workflow builds and publishes
   the site to `https://<your-username>.github.io/rock_bands/`.

## Fonts and credits

- Headings: [Fraunces](https://github.com/undercasetype/Fraunces), SIL Open Font License.
- Body text: [Source Sans 3](https://github.com/adobe-fonts/source-sans), SIL Open Font License.

Both are self-hosted through Fontsource, so the site makes no requests to
font services.
