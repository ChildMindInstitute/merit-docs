// One-off starter: writes a concept page per diagram entity from the glossary and the diagram's
// relations. Pages are hand-owned afterwards; this script refuses to overwrite an existing page.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const g = JSON.parse(readFileSync('src/data/glossary.json', 'utf8')).terms;
const by = Object.fromEntries(g.map((t) => [t.slug, t]));
const REL = [
	['resource-set', 'contains', 'resource'],
	['resource', 'contain', 'key-property'],
	['key-property', 'maps to one', 'study-variable'],
	['trial-template', 'contains', 'trial-template-object'],
	['trial-template-object', 'contain default values for', 'trial-object-property'],
	['trial-template', 'is used to generate', 'trial-type'],
	['trial-type', 'contain', 'trial-object'],
	['trial-object', 'contain', 'trial-object-property'],
	['trial-object', 'maps to one', 'resource'],
	['condition', 'contain', 'trial-type'],
	['trial-type', 'are iterated and ordered into', 'trial'],
	['block', 'iterates and orders', 'trial-type'],
	['input', 'sits in one', 'slot'],
];
const SCREEN = {
	'resource-set': 'resource-manager', resource: 'resource-manager', 'key-property': 'resource-manager',
	'study-variable': 'resource-manager', 'trial-template': 'trial-builder', 'trial-template-object': 'trial-builder',
	'trial-object-property': 'trial-builder', 'trial-type': 'trial-builder', 'trial-object': 'trial-builder',
	condition: 'trial-builder', trial: 'block-sequencer', block: 'block-sequencer', input: 'input-manager',
};
const SCREEN_TITLE = { 'resource-manager': 'Resource Manager', 'trial-builder': 'Trial Builder', 'block-sequencer': 'Block Sequencer', 'input-manager': 'Input Manager' };
const ORDER = Object.keys(SCREEN);
ORDER.forEach((slug, i) => {
	const path = `src/content/docs/concepts/${slug}.mdx`;
	if (existsSync(path)) return console.log(`skip ${path}`);
	const t = by[slug];
	const rels = REL.filter(([a, , b]) => a === slug || b === slug).map(([a, r, b]) =>
		a === slug ? `- ${t.term} **${r}** <Term slug="${b}" />` : `- <Term slug="${a}" /> **${r}** ${t.term}`);
	const screen = SCREEN[slug];
	const body = `---
title: ${JSON.stringify(t.term)}
description: ${JSON.stringify(t.definition.split('. ')[0] + '.')}
kind: concept
terms: [${[slug, ...t.related.filter((r) => by[r])].join(', ')}]
sidebar: { order: ${i + 1} }
---

import Term from '../../../components/Term.astro';

${t.definition}
${t.aliases.length ? `\nAlso called: ${t.aliases.join(', ')}.\n` : ''}
## How it relates

${rels.join('\n') || '_Not on the terminology diagram yet._'}

## In the builder

Created and edited in the [${SCREEN_TITLE[screen]}](../../builder/${screen}/).

## In the config file

_To be linked to its type in the [data dictionary](../../reference/) once the schema from the codebase lands._

## Open questions

_None recorded._
`;
	writeFileSync(path, body);
	console.log(`wrote ${path}`);
});
