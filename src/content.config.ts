import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

// The page kinds. Each one gets its own header treatment (src/components/PageTitle.astro)
// and its own authoring template (templates/*.md).
export const KINDS = ['guide', 'concept', 'screen', 'field', 'reference', 'appendix'] as const;

export const collections = {
	docs: defineCollection({
		loader: docsLoader(),
		schema: docsSchema({
			extend: z.object({
				kind: z.enum(KINDS).default('guide'),
				// draft: written from designs or inference, not yet checked against the code.
				// reviewed: checked against the codebase and the designs.
				// hypothetical: designed but not in the code; the page says so in a banner.
				status: z.enum(['draft', 'reviewed', 'hypothetical']).default('draft'),
				// Figma node id (e.g. "12219:50762"); links the page to its design frame.
				figma: z.string().optional(),
				// Glossary slugs this page is about; shown under the title and used for cross-links.
				terms: z.array(z.string()).default([]),
				// Set by scripts/gen-dictionary.mjs on generated pages.
				generated: z.boolean().default(false),
			}),
		}),
	}),
};
