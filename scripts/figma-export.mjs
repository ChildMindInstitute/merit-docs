#!/usr/bin/env node
// Exports the frames listed in figma.config.json as PNGs into src/assets/figma/.
// Needs FIGMA_TOKEN (a Figma personal access token with file read access) in the environment.
// Run locally and commit the images; the site build never calls Figma.
//
//   FIGMA_TOKEN=... npm run figma            all frames
//   FIGMA_TOKEN=... npm run figma -- home    one frame by name

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'figma.config.json'), 'utf8'));
const token = process.env.FIGMA_TOKEN;
if (!token) {
	console.error('figma-export: FIGMA_TOKEN is not set. Create one at figma.com > Settings > Security > Personal access tokens.');
	process.exit(2);
}
const only = process.argv.slice(2);
const frames = only.length ? cfg.frames.filter((f) => only.includes(f.name)) : cfg.frames;
if (!frames.length) {
	console.error(`figma-export: no frames match ${only.join(', ')}`);
	process.exit(2);
}

const ids = frames.map((f) => f.node).join(',');
const api = `https://api.figma.com/v1/images/${cfg.file}?ids=${encodeURIComponent(ids)}&format=png&scale=${cfg.scale ?? 1}`;
const res = await fetch(api, { headers: { 'X-Figma-Token': token } });
if (!res.ok) {
	console.error(`figma-export: Figma API ${res.status} ${await res.text()}`);
	process.exit(1);
}
const { images, err } = await res.json();
if (err) {
	console.error(`figma-export: ${err}`);
	process.exit(1);
}

const out = join(root, 'src/assets/figma');
mkdirSync(out, { recursive: true });
let failed = 0;
for (const f of frames) {
	const url = images[f.node];
	if (!url) {
		console.error(`  ✗ ${f.name} (${f.node}): Figma returned no image`);
		failed++;
		continue;
	}
	const png = Buffer.from(await (await fetch(url)).arrayBuffer());
	writeFileSync(join(out, `${f.name}.png`), png);
	console.log(`  ✓ ${f.name} (${f.node}) ${(png.length / 1024).toFixed(0)} KB`);
}
process.exit(failed ? 1 : 0);
