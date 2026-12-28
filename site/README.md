# Railyard and Roundhouse documentation

[railyard.express](https://railyard.express/) is an Astro static site. Edit the guides under `src/content/pages/`, the homepage under `src/pages/`, and shared navigation in `src/lib/nav.mjs`. Keep diagram sources, public SVGs and numbered text descriptions in sync.

## Local checks

Run these from `site/` with Node 24, matching the Pages workflow.

```sh
npm ci
npm run build
npm run check:diagrams
npm run check:assets
npm run check:links
npm run check:contrast
```

Run `npm run preview` to inspect the build. Check the homepage and guides at desktop and phone widths, with keyboard navigation and both color schemes. Leave generated `dist/` files uncommitted.

The footer reads versions from the marketplace at build time. Set `RAILYARD_MARKETPLACE_JSON_PATH` to test a local catalog. When it is unavailable, the footer links to the marketplace catalog without guessing version numbers.
