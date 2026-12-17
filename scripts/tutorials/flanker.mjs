// Flanker, built in the MERIT builder. Each step is one object: the words the how-to page shows, the clicks and
// typing that perform them (do), and the screenshot taken after (shot). Values the words name come from the same
// constants the clicks use, so the page and the file cannot disagree.
export const id = 'flanker';
export const file = 'Flanker.txt';

export const summary =
	'The flanker task measures how well someone attends to one thing while ignoring what is next to it. Five arrows appear in a row; ' +
	'the participant answers which way the middle one points. When the flanking arrows point the other way (incongruent), answers are ' +
	'slower and less accurate than when all five agree (congruent), and the size of that difference is the measure.';

// ---- the design ------------------------------------------------------------------------------------------------------

const FIXATION_MS = 500;
const ARROW_MS = 2000;
const PRACTICE_EACH = 2;
const PRACTICE_MAX_REPEAT = 2;
const PASS_PERCENT = 75;
const PRACTICE_PASSES = 3;
const MAIN_EACH = 12;
const MAIN_MAX_REPEAT = 3;

/** The four trial types. The correct response is the direction of the middle arrow. */
const ARROWS = [
	{ name: 'Congruent left', text: '< < < < <', response: 'left' },
	{ name: 'Congruent right', text: '> > > > >', response: 'right' },
	{ name: 'Incongruent left', text: '> > < > >', response: 'left' },
	{ name: 'Incongruent right', text: '< < > < <', response: 'right' },
];
const FIXATION = { name: 'Plus', text: '+' };
const MESSAGES = [
	{ name: 'Welcome', text: 'Welcome. You will see five arrows in a row. Tap the button on the side the MIDDLE arrow points to, and ignore the others. Answer as fast as you can without making mistakes. First, a short practice. Tap either button to start.' },
	{ name: 'Ready', text: 'Practice done. The real task works the same way: tap the side the middle arrow points to. Tap either button to begin.' },
	{ name: 'End', text: 'All done. Thank you!' },
];
/** The builder's defaults the steps tell the reader to leave as they are; each is checked where it is left. */
const SET_DEFAULT = 'Critical Stimulus';
const DURATION_DEFAULT = 'Self paced';
const BLOCK_DEFAULT = 'Instructions';
const INPUTS = [
	{ label: 'Left', key: 'left', slot: 4 },
	{ label: 'Right', key: 'right', slot: 8 },
];

/** A count as the prose says it. */
const word = (n) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n);

export const design = [
	{ what: 'Trial types', value: `${ARROWS.length}: ${ARROWS.map((a) => a.name.toLowerCase()).join(', ')}`, why: 'Crossing congruence with direction keeps left and right answers equally common, so a bias to one side cannot pass for accuracy.' },
	{ what: 'Stimuli', value: `Text arrows, e.g. ${ARROWS[3].text}`, why: 'Text needs no image files, so the task runs anywhere the file goes.' },
	{ what: 'Fixation', value: `+ for ${FIXATION_MS} ms`, why: 'Long enough to bring the eyes to the centre, short enough that the wait does not drag.' },
	{ what: 'Arrows', value: `Until a response, up to ${ARROW_MS} ms`, why: 'Most answers come well inside 1 s; 2 s leaves room for slow ones without letting a missed trial stall the task.' },
	{ what: 'Practice', value: `${ARROWS.length * PRACTICE_EACH} trials (${PRACTICE_EACH} of each type)`, why: 'Enough to show every trial type twice; short enough that people who get it are not bored before the real thing.' },
	{ what: 'Practice: max repeat in a row', value: String(PRACTICE_MAX_REPEAT), why: `In ${ARROWS.length * PRACTICE_EACH} trials, a run of ${word(PRACTICE_MAX_REPEAT + 1)} of a kind would leave too few of the others.` },
	{ what: 'Practice pass mark', value: `${PASS_PERCENT}% correct`, why: "Most people who understood the task reach it in one pass; below it, the instructions didn't land." },
	{ what: 'Practice passes', value: `At most ${PRACTICE_PASSES}`, why: `Someone who has not passed after ${word(PRACTICE_PASSES)} tries is unlikely to on one more; the task moves on so the session still ends.` },
	{ what: 'Main block', value: `${ARROWS.length * MAIN_EACH} trials (${MAIN_EACH} of each type)`, why: 'Twelve per type gives a stable average reaction time per condition in a few minutes.' },
	{ what: 'Main block: max repeat in a row', value: String(MAIN_MAX_REPEAT), why: 'Stops long runs of one type, which people learn to expect, while leaving the order hard to predict.' },
	{ what: 'Messages', value: `${MESSAGES.map((m) => m.name).join(', ')}; each waits for a tap`, why: 'The first tap also lets the browser player start sound and full screen.' },
];

/** Trials one session plays in each block, as the JS player builds the export. */
export const trials = {
	Welcome: 1,
	Practice: ARROWS.length * PRACTICE_EACH,
	Ready: 1,
	Main: ARROWS.length * MAIN_EACH,
	End: 1,
};

/**
 * Runs through the exported task in the JS player, answering in a set way, and how often each block must play. They
 * pin the practice loop: 75% correct moves on after one pass, anything less repeats it, three passes at most.
 */
const other = (k) => (k === 'left' ? 'right' : 'left');
export const plays = [
	{ name: 'every answer right', answer: (n, key) => key, visits: { Practice: 1, Main: 1 } },
	{ name: '3 in 4 right (75%)', answer: (n, key) => (n % 4 === 3 ? other(key) : key), visits: { Practice: 1, Main: 1 } },
	{ name: '1 in 2 right (50%)', answer: (n, key) => (n % 2 ? other(key) : key), visits: { Practice: PRACTICE_PASSES, Main: 1 } },
	{ name: 'every answer wrong', answer: (n, key) => other(key), visits: { Practice: PRACTICE_PASSES, Main: 1 } },
];

// ---- the steps -------------------------------------------------------------------------------------------------------

const list = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
/** Opens an area from the navigation rail. Home's cards lost their Go buttons in merit-js #14; the rail names each area. */
const RAIL = { 'Resource Manager': 'Resources', 'Input Manager': 'Inputs', 'Trial Builder': 'Trials', 'Block Sequencer': 'Blocks' };
const goArea = async (h, area) => {
	await h.page.getByRole('navigation', { name: 'Builder areas' }).getByRole('link', { name: RAIL[area], exact: true }).click();
	// Home's Task Flow draws the same node-<name> test ids as the Block Sequencer; until it is gone, a node lookup can find
	// Home's copy and a drag lands at its place.
	await h.page.getByRole('region', { name: 'Task Flow', exact: true }).waitFor({ state: 'detached' });
};
/** In the resource editor: one new resource with a name, a text asset and, when given, a correct response. */
const addTextResource = async (h, r) => {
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
const leftAt = async (h, label, value, scope = h.page) => {
	const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const labels = scope.locator('label').filter({ hasText: new RegExp(`^${esc(label)}$`) });
	if ((await labels.count()) !== 1) throw new Error(`expected one "${label}" label, found ${await labels.count()}`);
	const id = await labels.getAttribute('id');
	const box = scope.locator(`[role="combobox"][aria-labelledby~="${id}"]`);
	if (!id || (await box.count()) !== 1) throw new Error(`expected one select labelled "${label}" (label id ${id}), found ${id ? await box.count() : 0}`);
	const shown = ((await box.textContent()) ?? '').trim();
	if (shown !== value && !shown.startsWith(`${value} (`)) throw new Error(`${label} shows "${shown}", the step says to leave it at ${value}`);
};
const newSet = async (h, name, type) => {
	await h.click('New Resource Set');
	await h.type('Resource Set Name', name);
	if (type) await h.choose('Resource Set Type', type);
};
const mapResources = async (h, object, names) => {
	await h.page.getByRole('region', { name: 'Trial Objects' }).getByRole('button', { name: object, exact: true }).click();
	const dialog = h.page.getByRole('dialog');
	for (const n of names) await h.check(n, dialog);
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await dialog.waitFor({ state: 'detached' });
};
const setDuration = async (h, type, ms) => {
	const panel = h.page.getByRole('region', { name: 'Trial Object Default Configs' });
	await h.choose('Duration Type', type, panel);
	await h.type('Duration (ms)', ms, panel);
};


// The Block Sequencer canvas. Where each node goes, in the canvas's own coordinates: three rows, read left to right.
// Pills (Start, Stop, the loop ends) are 72 px tall and blocks 130, so pills sit 29 px lower to line up their dots.
const AT = {
	Start: [0, -191], Welcome: [190, -220], 'Repeat Section Start': [490, -191],
	Practice: [0, -20], 'Repeat Section End': [300, 9], Ready: [460, -20],
	Main: [0, 180], End: [300, 180], Stop: [580, 209],
};
const node = (h, name) => h.page.getByTestId(`node-${name}`);
/** Drags a node by its top-left corner to its place in AT, through the canvas's current pan and zoom. */
const place = async (h, name) => {
	const [x, y] = AT[name];
	const box = await node(h, name).boundingBox();
	const { left, top, tx, ty, k } = await h.page.evaluate(() => {
		const pane = document.querySelector('.react-flow').getBoundingClientRect();
		const m = new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')).transform);
		return { left: pane.left, top: pane.top, tx: m.e, ty: m.f, k: m.a };
	});
	await h.drag({ x: box.x + 12, y: box.y + 12 }, { x: left + tx + x * k + 12, y: top + ty + y * k + 12 });
};
/** Drags from one node's output dot to the next node's input dot. */
const connect = async (h, from, to) => {
	await h.drag(node(h, from).locator('.react-flow__handle.source').first(), node(h, to).locator('.react-flow__handle.target'));
	// The drop must have reached the saved task: from's first output now points at to.
	await h.page.waitForFunction(([a, b]) => {
		const blocks = JSON.parse(localStorage.getItem('merit-builder/task') ?? '{}').blocks ?? [];
		const id = (n) => blocks.find((x) => x.name === n)?.id;
		return blocks.find((x) => x.name === a)?.next[0] === id(b);
	}, [from, to], { timeout: 5000 });
};
const config = (h) => h.page.getByRole('region', { name: 'Block Configuration' });
/** Add Block, name it, put it in its place, set its type and add trial types from the dialog. */
const addBlock = async (h, name, type, trialTypes) => {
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
const setCounts = async (h, template, names, count) => {
	for (const n of names) await h.type(`Count of ${template}: ${n}`, count, config(h));
};
const messageBlock = async (h, name) => {
	await addBlock(h, name, BLOCK_DEFAULT, [name]);
	await h.choose('Randomization', 'Fixed Order', config(h));
};
const ARROW_TYPES = ARROWS.map((a) => `${FIXATION.name} + ${a.name}`);

export const steps = [
	{
		title: 'Start a new task',
		text: 'Open the builder. The Load a New Task window opens by itself: click New Task From Scratch. (The same window holds this tutorial\'s finished task as the Basic Flanker Task template; the Curious mark at the top of the rail opens it again.)',
		shot: 'new-task',
		do: async (h) => {
			await h.page.getByRole('dialog', { name: 'Load a New Task' }).waitFor();
			await h.click('New Task From Scratch');
			await h.page.getByRole('dialog', { name: 'Load a New Task' }).waitFor({ state: 'detached' });
		},
	},
	{
		title: 'Name the task',
		text: 'At the top, click the task name (Untitled Task), type Flanker and press Enter. The exported file takes this name.',
		shot: 'name',
		do: async (h) => {
			await h.page.getByRole('button', { name: 'Untitled Task', exact: true }).click();
			await h.type('Task Name', 'Flanker');
			await h.page.getByLabel('Task Name', { exact: true }).press('Enter');
		},
	},
	{
		title: 'Make the arrows set',
		text: `In the rail on the left, click Resources, then New Resource Set. In Resource Set Name, type Arrows. Leave Resource Set Type at ${SET_DEFAULT}: these are what the participant answers.`,
		shot: 'arrows-set',
		do: async (h) => {
			await goArea(h, 'Resource Manager');
			await newSet(h, 'Arrows');
			await leftAt(h, 'Resource Set Type', SET_DEFAULT);
		},
	},
	{
		title: 'Add the first arrow',
		text: `Click Add Resource. In Resource Name, type ${ARROWS[0].name}. Click Add Text and type ${ARROWS[0].text} (arrows with spaces between). In Correct Response, type ${ARROWS[0].response}: the direction of the middle arrow.`,
		shot: 'first-arrow',
		do: async (h) => {
			await h.click('Add Resource');
			const props = h.page.getByRole('region', { name: 'Resource Properties' });
			await h.type('Resource Name', ARROWS[0].name, props);
			await props.getByRole('button', { name: 'Add Text', exact: true }).click();
			await h.type('Text', ARROWS[0].text, props);
			await h.type('Correct Response', ARROWS[0].response, props);
		},
	},
	{
		title: `Add the other ${word(ARROWS.length - 1)} arrows`,
		text: `For each of these, click Add Resource at the bottom of the list, then fill in its name, text and correct response the same way. ${ARROWS.slice(1).map((a) => `${a.name}: text ${a.text}, correct response ${a.response}.`).join(' ')}`,
		shot: 'all-arrows',
		do: async (h) => {
			for (const a of ARROWS.slice(1)) await addTextResource(h, a);
		},
	},
	{
		title: 'Make the fixation set',
		text: `Click Back twice to return to the Resource Manager, then New Resource Set. Name it Fixation and set Resource Set Type to Fixation. Click Add Resource, name it ${FIXATION.name}, click Add Text and type ${FIXATION.text}. Leave Correct Response empty: nobody answers a fixation.`,
		shot: 'fixation',
		do: async (h) => {
			await h.click('Back');
			await h.click('Back');
			await newSet(h, 'Fixation', 'Fixation');
			await h.click('Add Resource');
			const props = h.page.getByRole('region', { name: 'Resource Properties' });
			await h.type('Resource Name', FIXATION.name, props);
			await props.getByRole('button', { name: 'Add Text', exact: true }).click();
			await h.type('Text', FIXATION.text, props);
		},
	},
	{
		title: 'Make the messages set',
		text: `Click Back twice, then New Resource Set. Name it Messages and set Resource Set Type to Message. Add ${word(MESSAGES.length)} resources, each with a name and a text and no correct response: ${list(MESSAGES.map((m) => `${m.name} ("${m.text}")`))}.`,
		shot: 'messages',
		do: async (h) => {
			await h.click('Back');
			await h.click('Back');
			await newSet(h, 'Messages', 'Message');
			await h.click('Add Resource');
			const props = h.page.getByRole('region', { name: 'Resource Properties' });
			await h.type('Resource Name', MESSAGES[0].name, props);
			await props.getByRole('button', { name: 'Add Text', exact: true }).click();
			await h.type('Text', MESSAGES[0].text, props);
			for (const m of MESSAGES.slice(1)) await addTextResource(h, m);
		},
	},
	{
		title: 'Check the three sets',
		text: `Click Back twice. The Resource Manager shows Arrows with ${ARROWS.length} resources, Fixation with 1 and Messages with ${MESSAGES.length}.`,
		shot: 'resource-sets',
		do: async (h) => {
			await h.click('Back');
			await h.click('Back');
		},
	},
	...INPUTS.map((input, i) => ({
		title: `Add the ${input.label} button`,
		text:
			(i === 0 ? 'Click Done, then Inputs in the rail. ' : '') +
			`Click Add Input. In Button Label Text, type ${input.label}. In Response Key, type ${input.key}, which matches the arrows' correct responses. Set Active Slot to ${input.slot}` +
			(i === 0 ? ", the bottom of the left column, under the participant's left thumb." : ', the bottom of the right column.'),
		shot: `input-${input.key}`,
		do: async (h) => {
			if (i === 0) {
				await h.click('Done');
				await goArea(h, 'Input Manager');
			}
			await h.click('Add Input');
			const props = h.page.getByRole('region', { name: 'Input Properties' });
			await h.type('Button Label Text', input.label, props);
			await h.type('Response Key', input.key, props);
			await h.page.keyboard.press('Escape');
			await h.choose('Active Slot', String(input.slot), props);
		},
	})),
	{
		title: 'Make the flanker trial template',
		text: 'Click Done, then Trials in the rail. Click New Trial Template. Name it Flanker, set Trial Template Type to Basic RT (a fixation, then a stimulus to answer), and click Create.',
		shot: 'template',
		do: async (h) => {
			await h.click('Done');
			await goArea(h, 'Trial Builder');
			await h.click('New Trial Template');
			const dialog = h.page.getByRole('dialog');
			await h.type('Trial Template Name', 'Flanker', dialog);
			await h.choose('Trial Template Type', 'Basic RT', dialog);
			await dialog.getByRole('button', { name: 'Create', exact: true }).click();
			await dialog.waitFor({ state: 'detached' });
		},
	},
	{
		title: 'Map the fixation',
		text: `Click the Fixation card, tick ${FIXATION.name} and click Save. On the right, set Duration Type to Fixed duration and Duration (ms) to ${FIXATION_MS}.`,
		shot: 'map-fixation',
		do: async (h) => {
			await mapResources(h, 'Fixation', [FIXATION.name]);
			await setDuration(h, 'Fixed duration', FIXATION_MS);
		},
	},
	{
		title: 'Map the arrows',
		text: `Click the Critical Stimulus card, tick all ${word(ARROWS.length)} arrows and click Save. On the right, set Duration Type to Self paced (until response) and Duration (ms) to ${ARROW_MS}: the arrows stay until the participant answers, or ${ARROW_MS / 1000} s.`,
		shot: 'map-arrows',
		do: async (h) => {
			await mapResources(h, 'Critical Stimulus', ARROWS.map((a) => a.name));
			await setDuration(h, 'Self paced (until response)', ARROW_MS);
		},
	},
	{
		title: `Generate the ${word(ARROWS.length)} trial types`,
		text: `Trial Type Combinations reads ${ARROWS.length}. Click Generate Trial Types. The list below shows one trial type per arrow, each a fixation then the arrows.`,
		shot: 'trial-types',
		do: async (h) => {
			await h.click('Generate Trial Types');
			await h.page.getByRole('heading', { name: `Trial Types (${ARROWS.length})` }).waitFor();
		},
	},
	{
		title: 'Make the messages trial template',
		text: `Click Back, then New Trial Template. Name it Messages, set Trial Template Type to Instructions, and click Create. Click the Message card, tick all ${word(MESSAGES.length)} messages and click Save. Leave Duration Type at ${DURATION_DEFAULT}: each message waits for a tap. Click Generate Trial Types.`,
		shot: 'messages-template',
		do: async (h) => {
			await h.click('Back');
			await h.click('New Trial Template');
			const dialog = h.page.getByRole('dialog');
			await h.type('Trial Template Name', 'Messages', dialog);
			await h.choose('Trial Template Type', 'Instructions', dialog);
			await dialog.getByRole('button', { name: 'Create', exact: true }).click();
			await dialog.waitFor({ state: 'detached' });
			await mapResources(h, 'Message', MESSAGES.map((m) => m.name));
			await leftAt(h, 'Duration Type', DURATION_DEFAULT, h.page.getByRole('region', { name: 'Trial Object Default Configs' }));
			await h.click('Generate Trial Types');
			await h.page.getByRole('heading', { name: `Trial Types (${MESSAGES.length})` }).waitFor();
		},
	},
	{
		title: 'Open the Block Sequencer',
		text: 'Click Done, then Blocks in the rail. A new task starts with Start connected to Stop. Drag Start to the top left of the canvas and Stop to the bottom right; Stop ends the task, so everything else goes between them.',
		shot: 'sequencer',
		do: async (h) => {
			await h.click('Done');
			await goArea(h, 'Block Sequencer');
			await node(h, 'Stop').waitFor();
			await place(h, 'Start');
			await place(h, 'Stop');
		},
	},
	{
		title: 'Add the Welcome block',
		text: `Click Add Block. In Block Name, type Welcome, and drag the block to the right of Start. Leave Block Type at ${BLOCK_DEFAULT}. Click + Add Trial Types, tick Welcome and click Add. Set Randomization to Fixed Order. Then drag from the dot on the right of Start to the dot on the left of Welcome; this replaces the line to Stop.`,
		shot: 'welcome-block',
		do: async (h) => {
			await messageBlock(h, 'Welcome');
			await connect(h, 'Start', 'Welcome');
		},
	},
	{
		title: 'Add the practice loop',
		text: 'Click Add Repeat Section Start. It adds a loop: an A start and an A end. Drag the A start to the right of Welcome and the A end to the second row. Connect Welcome to the A start. The box at the bottom of the canvas lists what is not connected yet; it clears once End connects to Stop.',
		shot: 'loop',
		do: async (h) => {
			await h.page.getByRole('button', { name: 'Add Repeat Section Start', exact: true }).click();
			await place(h, 'Repeat Section Start');
			await place(h, 'Repeat Section End');
			await connect(h, 'Welcome', 'Repeat Section Start');
		},
	},
	{
		title: 'Add the Practice block',
		text: `Click Add Block, name it Practice and drag it to the left of the A end. Set Block Type to Basic RT. Click + Add Trial Types, tick the ${word(ARROWS.length)} Flanker trial types and click Add. Set each Count to ${PRACTICE_EACH} and Max repeat in a row to ${PRACTICE_MAX_REPEAT}. The panel reads ${trials.Practice} trials per session. Connect the A start to Practice, and Practice to the A end.`,
		shot: 'practice',
		do: async (h) => {
			await addBlock(h, 'Practice', 'Basic RT', ARROW_TYPES);
			await setCounts(h, 'Flanker', ARROW_TYPES, PRACTICE_EACH);
			await h.type('Max repeat in a row', PRACTICE_MAX_REPEAT, config(h));
			await config(h).getByText(`${trials.Practice} trials per session`).waitFor();
			await connect(h, 'Repeat Section Start', 'Practice');
			await connect(h, 'Practice', 'Repeat Section End');
		},
	},
	{
		title: 'Repeat the practice until it is passed',
		text: `Click the A end. Set Repeat to Until a condition holds, Measure to Percent correct and Is to at least. In Value (percent, 0 to 100), type ${PASS_PERCENT}. In At most (passes), type ${PRACTICE_PASSES}. The practice now repeats while fewer than ${PASS_PERCENT}% of answers are right, and runs ${PRACTICE_PASSES} times at most.`,
		shot: 'repeat-until',
		do: async (h) => {
			await node(h, 'Repeat Section End').click();
			await h.choose('Repeat', 'Until a condition holds', config(h));
			await h.choose('Measure', 'Percent correct', config(h));
			await h.choose('Is', 'at least', config(h));
			await h.type('Value (percent, 0 to 100)', PASS_PERCENT, config(h));
			await h.type('At most (passes)', PRACTICE_PASSES, config(h));
		},
	},
	{
		title: 'Add the Ready message',
		text: 'Click Add Block, name it Ready and drag it to the right of the A end. Click + Add Trial Types, tick Ready and click Add. Set Randomization to Fixed Order. Connect the A end to Ready.',
		shot: 'ready',
		do: async (h) => {
			await messageBlock(h, 'Ready');
			await connect(h, 'Repeat Section End', 'Ready');
		},
	},
	{
		title: 'Add the Main block',
		text: `Click Add Block, name it Main and drag it to the start of the third row. Set Block Type to Basic RT, add the ${word(ARROWS.length)} Flanker trial types, set each Count to ${MAIN_EACH} and Max repeat in a row to ${MAIN_MAX_REPEAT}. The panel reads ${trials.Main} trials per session. Connect Ready to Main.`,
		shot: 'main',
		do: async (h) => {
			await addBlock(h, 'Main', 'Basic RT', ARROW_TYPES);
			await setCounts(h, 'Flanker', ARROW_TYPES, MAIN_EACH);
			await h.type('Max repeat in a row', MAIN_MAX_REPEAT, config(h));
			await config(h).getByText(`${trials.Main} trials per session`).waitFor();
			await connect(h, 'Ready', 'Main');
		},
	},
	{
		title: 'Add the End message',
		text: 'Click Add Block, name it End and drag it between Main and Stop. Add the End trial type and set Randomization to Fixed Order. Connect Main to End, and End to Stop. Click Fit View (the last button at the bottom left of the canvas) to see the whole sequence. No problem box shows, so the sequence will play.',
		shot: 'sequence',
		do: async (h) => {
			await messageBlock(h, 'End');
			await connect(h, 'Main', 'End');
			await connect(h, 'End', 'Stop');
			await h.page.getByRole('button', { name: 'Fit View' }).click();
			await h.page.getByRole('list', { name: 'Sequence problems' }).waitFor({ state: 'detached' });
		},
	},
	{
		title: 'Export the task',
		text: `Click Done, then Export. The builder saves ${file}, the config file Unity and the JS player load.`,
		shot: 'export',
		do: async (h) => {
			await h.click('Done');
			await h.exportFile();
			await h.page.getByText('Exported.').waitFor();
		},
	},
];
