# Who Plays This Again?

An interactive classic rock field guide: identify artists and songs, read their
history, and explore the documented connections between them.

Built with React, TypeScript and Vite. It is a fully static site with no
backend, hosted on GitHub Pages.

> **Status:** M0 (scaffold). The pages are placeholders. See the milestone
> plan for what comes next.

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

## Project structure

```
data/                 (M1) CSV source tables — the single source of truth for content
public/               static files copied as-is (favicon; artist photos from M1)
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

_Coming in M1._ Content will live in CSV files under `data/`, which can be
edited in Excel, Numbers or Google Sheets. A validation step will check them
before every build.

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
