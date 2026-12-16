// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';

// Hosting is not decided yet. SITE and BASE let the same build target GitHub Pages
// (SITE=https://childmindinstitute.github.io BASE=/merit-docs) or a root domain (BASE unset).
const site = process.env.SITE;
const base = process.env.BASE;

export default defineConfig({
	site,
	base,
	integrations: [
		starlight({
			title: 'MERIT Docs',
			description: 'How MERIT tasks are built, and every field in a MERIT config file.',
			lastUpdated: false,
			pagination: true,
			components: {
				// Every page renders its kind, status, Figma link and related terms under the title,
				// driven by frontmatter, so a page's template is decided by its `kind` field.
				PageTitle: './src/components/PageTitle.astro',
			},
			customCss: ['./src/styles/merit.css'],
			sidebar: [
				{ label: 'Start here', items: [{ autogenerate: { directory: 'start' } }] },
				{ label: 'Concepts', items: [{ autogenerate: { directory: 'concepts' } }] },
				{ label: 'Builder', items: [{ autogenerate: { directory: 'builder' } }] },
				{
					label: 'Config reference',
					items: [
						{ label: 'Overview', slug: 'reference' },
						{ label: 'Data dictionary', items: [{ autogenerate: { directory: 'reference/config' } }] },
					],
				},
				{ label: 'Appendix', items: [{ autogenerate: { directory: 'appendix' } }] },
			],
		}),
	],
});
