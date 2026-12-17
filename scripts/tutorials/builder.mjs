// The builder verbs the tutorial steps share: each one is something a reader does with a mouse and keyboard, in the
// MERIT builder at merit-js main. Moved from flanker.mjs so Stroop and the tutorials after it drive the builder the same way.

/** The builder's defaults the steps tell the reader to leave as they are; each is checked where it is left. */
export const SET_DEFAULT = 'Critical Stimulus';
export const DURATION_DEFAULT = 'Self paced';
export const BLOCK_DEFAULT = 'Instructions';

/** A count as the prose says it. */
export const word = (n) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);
export const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
/** Opens an area from the navigation rail. Home's cards lost their Go buttons in merit-js #14; the rail names each area. */
export const RAIL = { 'Resource Manager': 'Resources', 'Input Manager': 'Inputs', 'Trial Builder': 'Trials', 'Block Sequencer': 'Blocks' };
export const goArea = async (h, area) => {
	await h.page.getByRole('navigation', { name: 'Builder areas' }).getByRole('link', { name: RAIL[area], exact: true }).click();
	// Home's Task Flow draws the same node-<name> test ids as the Block Sequencer; until it is gone, a node lookup can find
	// Home's copy and a drag lands at its place.
	await h.page.getByRole('region', { name: 'Task Flow', exact: true }).waitFor({ state: 'detached' });
};
/** In the resource editor: one new resource with a name, a text asset and, when given, a correct response. */
export const addTextResource = async (h, r) => {
	await h.page.getByRole('region', { name: 'Resources in this set' }).getByRole('button', { name: 'Add Resource', exact: true }).click();
	const props = h.page.getByRole('region', { name: 'Resource Properties' });
	await h.type('Resource Name', r.name, props);
	await props.getByRole('button', { name: 'Add Text', exact: true }).click();
	await h.type('Text', r.text, props);
	if (r.response) await h.type('Correct Response', r.response, props);
};
/**
 * Checks a labelled select already shows the value a step says to leave it at, so a changed builder default fails the
 * step instead of quietly building something else (codex tu-r2 P2). The select is found through the one label whose whole
 * text is `label`, and its value must be `value` itself or `value (…)`, as in "Self paced (until response)" (codex tu-r3s).
 */
export const leftAt = async (h, label, value, scope = h.page) => {
	const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const labels = scope.locator('label').filter({ hasText: new RegExp(`^${esc(label)}$`) });
	if ((await labels.count()) !== 1) throw new Error(`expected one "${label}" label, found ${await labels.count()}`);
	const id = await labels.getAttribute('id');
	const box = scope.locator(`[role="combobox"][aria-labelledby~="${id}"]`);
	if (!id || (await box.count()) !== 1) throw new Error(`expected one select labelled "${label}" (label id ${id}), found ${id ? await box.count() : 0}`);
	const shown = ((await box.textContent()) ?? '').trim();
	if (shown !== value && !shown.startsWith(`${value} (`)) throw new Error(`${label} shows "${shown}", the step says to leave it at ${value}`);
};
export const newSet = async (h, name, type) => {
	await h.click('New Resource Set');
	await h.type('Resource Set Name', name);
	if (type) await h.choose('Resource Set Type', type);
};
export const mapResources = async (h, object, names) => {
	await h.page.getByRole('region', { name: 'Trial Objects' }).getByRole('button', { name: object, exact: true }).click();
	const dialog = h.page.getByRole('dialog');
	for (const n of names) await h.check(n, dialog);
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await dialog.waitFor({ state: 'detached' });
};
export const setDuration = async (h, type, ms) => {
	const panel = h.page.getByRole('region', { name: 'Trial Object Default Configs' });
	await h.choose('Duration Type', type, panel);
	await h.type('Duration (ms)', ms, panel);
};


// The Block Sequencer canvas for a task with a practice loop (Flanker, Stroop). Where each node goes, in the canvas's own
// coordinates: three rows, read left to right. normalise (run.mjs) also sets each node exactly here before Export, so a
// drag that lands a pixel off does not reach the saved task or the file.
// Pills (Start, Stop, the loop ends) are 72 px tall and blocks 130, so pills sit 29 px lower to line up their dots.
export const LAYOUT = {
	Start: [0, -191], Welcome: [190, -220], 'Repeat Section Start': [490, -191],
	Practice: [0, -20], 'Repeat Section End': [300, 9], Ready: [460, -20],
	Main: [0, 180], End: [300, 180], Stop: [580, 209],
};
export const node = (h, name) => h.page.getByTestId(`node-${name}`);
/** Drags a node by its top-left corner to its place in LAYOUT, through the canvas's current pan and zoom. */
export const place = async (h, name) => {
	const [x, y] = LAYOUT[name];
	const box = await node(h, name).boundingBox();
	const { left, top, tx, ty, k } = await h.page.evaluate(() => {
		const pane = document.querySelector('.react-flow').getBoundingClientRect();
		const m = new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')).transform);
		return { left: pane.left, top: pane.top, tx: m.e, ty: m.f, k: m.a };
	});
	await h.drag({ x: box.x + 12, y: box.y + 12 }, { x: left + tx + x * k + 12, y: top + ty + y * k + 12 });
};
/** Drags from one node's output dot to the next node's input dot. */
export const connect = async (h, from, to) => {
	await h.drag(node(h, from).locator('.react-flow__handle.source').first(), node(h, to).locator('.react-flow__handle.target'));
	// The drop must have reached the saved task: from's first output now points at to.
	await h.page.waitForFunction(([a, b]) => {
		const blocks = JSON.parse(localStorage.getItem('merit-builder/task') ?? '{}').blocks ?? [];
		const id = (n) => blocks.find((x) => x.name === n)?.id;
		return blocks.find((x) => x.name === a)?.next[0] === id(b);
	}, [from, to], { timeout: 5000 });
};
export const config = (h) => h.page.getByRole('region', { name: 'Block Configuration' });
/** Add Block, name it, put it in its place, set its type and add trial types from the dialog. */
export const addBlock = async (h, name, type, trialTypes) => {
	await h.page.getByRole('button', { name: 'Add Block', exact: true }).click();
	await h.type('Block Name', name, config(h));
	await node(h, name).waitFor();
	await place(h, name);
	if (type === BLOCK_DEFAULT) await leftAt(h, 'Block Type', BLOCK_DEFAULT, config(h));
	else await h.choose('Block Type', type, config(h));
	await config(h).getByRole('button', { name: '+ Add Trial Types', exact: true }).click();
	const dialog = h.page.getByRole('dialog');
	for (const t of trialTypes) await h.check(t, dialog);
	await dialog.getByRole('button', { name: 'Add', exact: true }).click();
	await dialog.waitFor({ state: 'detached' });
};
export const setCounts = async (h, template, names, count) => {
	for (const n of names) await h.type(`Count of ${template}: ${n}`, count, config(h));
};
export const messageBlock = async (h, name) => {
	await addBlock(h, name, BLOCK_DEFAULT, [name]);
	await h.choose('Randomization', 'Fixed Order', config(h));
};
