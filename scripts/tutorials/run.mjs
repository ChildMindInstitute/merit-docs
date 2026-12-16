// Tutorial pipeline (skeleton): drives the real MERIT builder, screenshots each step, exports the task,
// checks it in the JS player, then writes public/tutorials/<id>/ and src/data/tutorials/<id>.json.
const need = (k) => { const v = process.env[k]; if (!v) { console.error(`run.mjs: ${k} is not set`); process.exit(2); } return v; };
need('MERIT_JS'); need('CHROME');
console.log('skeleton');
