# Who Plays This Again? — Project Specification

## Project goal

Build an interactive classic rock encyclopedia and musical network explorer as a personal gift for my father. The application should help users identify artists and songs, discover interesting musical history, and explore connections between artists.

The experience should feel like an interactive vintage music field guide, not a corporate analytics dashboard.

## Technology

- React, Vite and TypeScript
- Cytoscape.js for interactive network visualization
- CSV or JSON files as the underlying data source
- Responsive CSS
- Static website deployment
- No backend, authentication or database unless explicitly required later

## Core features

### Artist Explorer

- Search by artist, musician or song title.
- Filter by musical category, decade and origin.
- Display artist photographs, biographies, key members, essential songs and interesting facts.
- Provide clickable Spotify links.
- Display related artists and allow navigation between their profiles.

### Network Explorer

- Display artists as nodes and documented relationships as edges.
- Allow users to select multiple relationship types simultaneously.
- Derive shared membership and credit relationships from person-level data.
- Allow node coloring by musical category and node sizing by centrality.
- Support zooming, panning, dragging and node selection.
- Clicking a node opens an artist information panel.
- Clicking an edge displays the evidence and explanation for that relationship.
- Support first- and second-degree neighborhood exploration.
- Support shortest paths between two selected artists.
- Preserve node positions when toggling relationship types where practical.

### Additional features

- Interactive historical timeline.
- Searchable song index.
- Two companion Spotify playlists.
- Random artist discovery.
- Artist identification quiz.

## Visual design

Use a vintage 1970s record sleeve and natural history field guide aesthetic.

- Warm ivory background: #F8F5ED
- Dark charcoal-green navigation: #30382F
- Serif editorial headings
- Highly readable sans-serif body text
- Archival photographs
- Muted, consistent musical category colors
- Generous whitespace
- Minimal decorative UI elements

Musical categories:

- British blues rock: #B77D60
- British invasion: #C8A65D
- California and folk rock: #8C9D7C
- Psychedelia and progressive rock: #9B8DAE
- Southern rock and American roots: #BA9B78
- Hard rock and arena rock: #7797A6
- FM radio and soft rock: #B98B96

## Data requirements

Keep application logic separate from the underlying data.

Use stable unique identifiers for artists, musicians, songs and relationships.

Store musicians separately from bands so that artist-to-artist connections can be derived from membership and recording-credit data.

Include sources for historical claims and relationships. Do not fabricate facts, credits, relationships, quotations or source URLs. Mark uncertain or missing information explicitly.

Use appropriately licensed images and retain attribution information.

The application must gracefully handle missing photographs, incomplete profiles and artists without network connections.

## Development principles

- Build incrementally using a small test dataset.
- Prioritize the artist and network explorers.
- Use reusable components.
- Avoid unnecessary dependencies and overengineering.
- Maintain a README with instructions for running, editing data and deploying the app.
- Validate data integrity and test functionality before expanding the dataset.
- Do not hardcode artist-specific information into UI components.
- Do not implement unrelated features without approval.
- Explain major architectural decisions before making them.
