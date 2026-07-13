# Connoisseurd 🎨

An art-rating web app. "Letterboxd for paintings" meets neal.fun.

## Architecture (v0.1)

Static site. No backend, no framework, no build step.

| File | Purpose | Created |
|---|---|---|
| index.html | Page structure and entry point | 2026-07-13 |
| style.css | Dark premium design system | 2026-07-13 |
| app.js | Core logic (rating, reveal, navigation) | 2026-07-13 |
| data/paintings.json | 20 curated paintings with metadata and explanations | 2026-07-13 |

## Design Principles

- Blind-first: paintings shown without context, rated before reveal
- Painting takes 70%+ of viewport
- Dark mode default, gallery aesthetic
- Mobile-first responsive
- No em dashes anywhere
- Progressive depth for explanations (1 sentence, 2-3 more, full paragraph)

## Data Sources

- Images: Wikimedia Commons (public domain)
- Metadata: Wikidata + Wikipedia
- Explanations: AI-generated at build time, hand-reviewed

## Deployment

Static files. GitHub Pages or Netlify.
