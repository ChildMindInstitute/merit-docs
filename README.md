# MERIT Docs

Documentation for MERIT, Child Mind Institute's no-code builder for cognitive tasks: the concepts,
the builder's screens, and a data dictionary for the config file the builder exports and the engine plays.

Built with [Astro Starlight](https://starlight.astro.build). Search is [Pagefind](https://pagefind.app), fully static.

```sh
npm ci
npm run dev       # http://localhost:4321 (no search in dev)
npm run build     # dist/, with search
```

How the docs are put together (page kinds, the generated dictionary, the glossary file, Figma images)
is on the site itself: **Start here → How these docs work**, source at
`src/content/docs/start/how-these-docs-work.md`.

| What | Where | How it changes |
|---|---|---|
| Config data dictionary | `schema/merit-config.schema.json` | Edit the schema; `npm run dictionary` (runs on every dev/build) regenerates `src/content/docs/reference/config/` |
| Glossary | `src/data/glossary.json` | Edit the file; the appendix and every `<Term>` link update |
| Design images | `figma.config.json` | `FIGMA_TOKEN=… npm run figma`, commit `src/assets/figma/*.png` |
| New page | `templates/` | Copy the template for the page's kind |

Deploys to GitHub Pages from `main` via `.github/workflows/deploy.yml`. `SITE` and `BASE` set the host and path.
