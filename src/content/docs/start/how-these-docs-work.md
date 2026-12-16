---
title: How these docs work
description: The page kinds, the generated data dictionary, the glossary file and the Figma image export, and how to change each.
kind: guide
sidebar: { order: 2 }
---

These docs are built to stay correct with little effort: the parts that can drift are generated, and every page says how far it can be trusted.

## Page kinds

Every page declares a `kind` in its frontmatter, and the header under the title shows it. Start a new page by copying the matching file from `templates/`.

| Kind | Lives in | What it is for | Template |
|---|---|---|---|
| `guide` | `start/` | Explaining how to do something or how the system fits together | `templates/guide.md` |
| `concept` | `concepts/` | One idea from the terminology diagram: what it is, how it relates, where it shows up in the builder and the file | `templates/concept.mdx` |
| `screen` | `builder/` | One area of the builder as designed in Figma: its parts, fields and flow | `templates/screen.mdx` |
| `field` | `reference/config/` | Generated. One page per type in the config schema | none, edit the schema |
| `appendix` | `appendix/` | The glossary and other lookup material | — |

Other frontmatter every page can carry:

- `status`: `draft` (written from designs or inference), `reviewed` (checked against the codebase), or `hypothetical` (designed but not in the code; the page says so in a banner). Shown as a badge.
- `figma`: a node id such as `"12219:50762"`. Shown as a link to the frame.
- `terms`: glossary slugs the page is about. Shown under the title; hovering shows the definition.

## The data dictionary is generated

`schema/merit-config.schema.json` (JSON Schema 2020-12) is the source. `npm run dictionary`, which runs before every `dev` and `build`, writes one page per type into `src/content/docs/reference/config/`. That folder is wiped on each run, so never edit it by hand.

Beyond standard JSON Schema the generator reads three extensions: `x-enumNames` (labels for integer enums, since Unity writes enums as numbers), `x-unity-type` (`class`, `ns`, `asm` for polymorphic types stored in `references`), and `x-status`.

## The glossary is one file

`src/data/glossary.json` holds every term: `slug`, `term`, `definition`, `aliases`, `related`, `source` (`diagram`, `designs` or `code`) and `status`. The appendix renders it, `<Term slug="…" />` links to it from any page, and the builder can import the same file for in-app tooltips. A `<Term>` with an unknown slug fails the build.

## Design images come from Figma

`figma.config.json` lists the frames the docs show, by name and node id. `FIGMA_TOKEN=… npm run figma` exports them to `src/assets/figma/`; commit the PNGs. Pages show a frame with `<FigmaFrame name="…" />`. The site build never calls Figma, so no token lives in CI.

## Search

Pagefind indexes the built site, so search works on a static host with no external service. It only runs on `npm run build`; `npm run dev` has no search.

## Running it

```sh
npm ci
npm run dev        # local preview at http://localhost:4321
npm run build      # static site in dist/, with search
```
