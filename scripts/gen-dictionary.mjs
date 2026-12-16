#!/usr/bin/env node
// Generates the config data dictionary from schema/merit-config.schema.json.
//
// One page per type: the schema root plus every entry under $defs. Each page is a field table
// (field, type, required, default, allowed values, description) with a stable anchor per field,
// so a link like /reference/config/block/#m_sname survives regeneration.
//
// The output directory is owned by this script and wiped on every run. Edit the schema, never
// the generated pages.
//
// Supported schema keywords: type, $ref (local #/$defs only), items, properties, required,
// default, enum, const, oneOf/anyOf, minimum/maximum, pattern, format, description, title,
// deprecated. MERIT extensions:
//   x-enumNames: labels for an integer enum, same order as enum (Unity serializes enums as ints)
//   x-unity-type: { class, ns, asm } for polymorphic types serialized through `references`
//   x-status: "draft" | "reviewed" (defaults to the root's x-status, else "draft")

import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA = join(root, 'schema/merit-config.schema.json');
const OUT = join(root, 'src/content/docs/reference/config');
const ROUTE = 'reference/config';

const schema = JSON.parse(readFileSync(SCHEMA, 'utf8'));
const defs = schema.$defs ?? {};
const rootStatus = schema['x-status'] ?? 'draft';

const slugOf = (name) =>
	name
		.replace(/([a-z0-9])([A-Z])/g, '$1-$2')
		.replace(/[^A-Za-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.toLowerCase();
const ROOT_SLUG = 'task-file';
const defName = (ref) => {
	const m = /^#\/\$defs\/(.+)$/.exec(ref ?? '');
	if (!m) throw new Error(`Unsupported $ref "${ref}": only local #/$defs/... refs are rendered`);
	if (!defs[m[1]]) throw new Error(`$ref "${ref}" points at a missing $defs entry`);
	return m[1];
};
const link = (name, base) => `[${defs[name]?.title ?? name}](${base}${slugOf(name)}/)`;
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const code = (v) => '`' + cell(JSON.stringify(v)) + '`';

// Pages are linked relative to the site base, so the same output works under /merit-docs or /.
function typeOf(node, base) {
	if (!node || typeof node !== 'object') return 'any';
	if (node.$ref) return link(defName(node.$ref), base);
	if (node.const !== undefined) return `const ${code(node.const)}`;
	const alts = node.oneOf ?? node.anyOf;
	if (alts) return alts.map((a) => typeOf(a, base)).join(' or ');
	const t = Array.isArray(node.type) ? node.type.join(' or ') : node.type;
	if (t === 'array') return `array of ${typeOf(node.items, base)}`;
	if (t === 'object' && node.additionalProperties && typeof node.additionalProperties === 'object')
		return `map of ${typeOf(node.additionalProperties, base)}`;
	return t ?? 'any';
}

function allowed(node) {
	const parts = [];
	if (Array.isArray(node.enum)) {
		const names = node['x-enumNames'];
		parts.push(node.enum.map((v, i) => (names?.[i] ? `${code(v)} ${cell(names[i])}` : code(v))).join(', '));
	}
	if (node.minimum !== undefined) parts.push(`≥ ${node.minimum}`);
	if (node.maximum !== undefined) parts.push(`≤ ${node.maximum}`);
	if (node.pattern) parts.push(`pattern ${code(node.pattern)}`);
	if (node.format) parts.push(`format ${node.format}`);
	return parts.join('; ');
}

// One heading per field (Terraform / Kubernetes reference style): the field name is the heading,
// so it gets an anchor, a table-of-contents entry and its own search result; the facts sit on one
// line under it and the description follows. Reads well at phone width, unlike a wide table.
function fieldList(obj, base) {
	const props = obj.properties ?? {};
	const req = new Set(obj.required ?? []);
	const names = Object.keys(props);
	if (!names.length) return '_This type has no fields._\n';
	return names
		.map((name) => {
			const p = props[name];
			const facts = [
				typeOf(p, base),
				req.has(name) ? '**required**' : 'optional',
				p.default !== undefined ? `default ${code(p.default)}` : '',
				allowed(p) ? `allowed: ${allowed(p)}` : '',
				p.deprecated ? '**deprecated**' : '',
			].filter(Boolean);
			// An array's element description says what each item is, or that items are not yet typed.
			const itemsNote = p.items && !p.items.$ref && p.items.description ? `Each item: ${p.items.description}` : '';
			return [`### \`${name}\``, '', facts.join(' · '), '', p.description ?? '', '', itemsNote, ''].join('\n');
		})
		.join('\n');
}

function usedBy(target) {
	const hits = [];
	const walk = (node, owner) => {
		if (!node || typeof node !== 'object') return;
		if (node.$ref === `#/$defs/${target}` && !hits.includes(owner)) hits.push(owner);
		for (const v of Object.values(node)) walk(v, owner);
	};
	walk({ properties: schema.properties }, null);
	for (const [n, d] of Object.entries(defs)) walk(d, n);
	return hits;
}

function page({ name, node, slug, order }) {
	const status = node['x-status'] ?? rootStatus;
	const title = node.title ?? name;
	const base = '../'; // pages live side by side at ROUTE/<slug>/
	const unity = node['x-unity-type'];
	const users = name ? usedBy(name) : [];
	const lines = [
		'---',
		`title: ${JSON.stringify(title)}`,
		`description: ${JSON.stringify((node.description ?? `Fields of ${title} in a MERIT config file.`).split('\n')[0])}`,
		'kind: field',
		`status: ${status}`,
		'generated: true',
		`sidebar: { order: ${order} }`,
		'---',
		'',
		`{/* Generated by scripts/gen-dictionary.mjs from schema/merit-config.schema.json. Do not edit; edit the schema. */}`,
		'',
	];
	if (node.description) lines.push(node.description, '');
	if (unity) {
		lines.push(
			':::note[Polymorphic type]',
			`Serialized through the file's \`references\` block. Unity matches it by class \`${unity.class}\`, namespace \`${unity.ns ?? ''}\`, assembly \`${unity.asm ?? ''}\`. A wrong name here and Unity drops the object without an error.`,
			':::',
			'',
		);
	}
	lines.push('## Fields', '', fieldList(node, base));
	if (users.length || name) {
		const refs = users.map((u) => (u === null ? `[Task file](${base}${ROOT_SLUG}/)` : link(u, base)));
		if (refs.length) lines.push('## Used by', '', refs.map((r) => `- ${r}`).join('\n'), '');
	}
	return lines.join('\n');
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const pages = [{ name: null, node: { ...schema, title: schema.title ?? 'Task file' }, slug: ROOT_SLUG, order: 0 }];
Object.keys(defs)
	.sort((a, b) => (defs[a].title ?? a).localeCompare(defs[b].title ?? b))
	.forEach((name, i) => pages.push({ name, node: defs[name], slug: slugOf(name), order: i + 1 }));

for (const p of pages) {
	writeFileSync(join(OUT, `${p.slug}.mdx`), page(p));
}
const fieldCount = pages.reduce((n, p) => n + Object.keys(p.node.properties ?? {}).length, 0);
console.log(`gen-dictionary: ${pages.length} pages, ${fieldCount} fields -> ${ROUTE}/`);
