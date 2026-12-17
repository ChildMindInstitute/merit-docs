// Go/No-Go, built in the MERIT builder. Each step is one object: the words the how-to page shows, the clicks and typing
// that perform them (do), and the screenshot taken after (shot). Values the words name come from the same constants the
// clicks use, so the page and the file cannot disagree. The builder verbs are the shared ones in builder.mjs.
import { BLOCK_DEFAULT, DURATION_DEFAULT, LAYOUT, SET_DEFAULT, addBlock, addTextResource, config, connect, goArea, leftAt, list, mapResources, messageBlock, newSet, node, place, setCounts, setDuration, word } from './builder.mjs';

export const id = 'gonogo';
export const file = 'Go No-Go.txt';

export const summary =
	'The Go/No-Go task measures how well someone stops a response they have started to make a habit of. Letters appear one at a ' +
	'time, and the participant presses for every letter except one, X. Most letters are go, so pressing becomes automatic; ' +
	'the measure is how often they press on X anyway (a commission error), next to how fast and reliably they press on the rest.';

// ---- the design ------------------------------------------------------------------------------------------------------

const FIXATION_MS = 500;
const LETTER_MS = 800;
const PRACTICE_GO_EACH = 2;
const PRACTICE_NOGO = 4;
const PRACTICE_MAX_REPEAT = 2;
const MAIN_GO_EACH = 9;
const MAIN_NOGO = 12;
const MAIN_MAX_REPEAT = 2;

/** The one button. Its key is what every go letter expects. */
const BUTTON = { label: 'Press', key: 'go', slot: 8 };
/**
 * The no-go letter's response key: one no button sends. The engine compares keys only on a press, so a withheld X scores
 * Null whatever its key; a press scores Incorrect only because no button sends this key (reference/engine, "No press,
 * and no-go trials").
 */
const WITHHOLD = 'withhold';
const GO = ['M', 'P', 'R', 'W'].map((l) => ({ name: `Go ${l}`, text: l, response: BUTTON.key, go: true }));
const NOGO = { name: 'No-go X', text: 'X', response: WITHHOLD, go: false };
const LETTERS = [...GO, NOGO];
const FIXATION = { name: 'Plus', text: '+' };
const MESSAGES = [
	{ name: 'Welcome', text: 'Welcome. Letters will appear one at a time. Tap Press as fast as you can for every letter, EXCEPT X: when you see X, do nothing. First, a short practice. Tap Press to start.' },
	{ name: 'Ready', text: 'Practice done. The real task works the same way: tap Press for every letter, and do nothing for X. Tap Press to begin.' },
	{ name: 'End', text: 'All done. Thank you!' },
];

const PRACTICE_TRIALS = GO.length * PRACTICE_GO_EACH + PRACTICE_NOGO;
const MAIN_TRIALS = GO.length * MAIN_GO_EACH + MAIN_NOGO;
const pct = (n, of) => `${Math.round((n / of) * 100)}%`;

export const design = [
	{ what: 'Letters', value: `Go: ${list(GO.map((g) => g.text))}. No-go: ${NOGO.text}`, why: 'Four go letters keep "go" from being one memorised shape, so the participant has to see that a letter is not X. X is the classic no-go letter.' },
	{ what: 'Stimuli', value: 'Text, in black', why: 'The letter itself is the only cue, so stopping depends on reading it. Text also needs no image files.' },
	{ what: 'Button', value: `One, ${BUTTON.label}, in slot ${BUTTON.slot} (bottom of the right column); key ${BUTTON.key}`, why: `Every go letter expects ${BUTTON.key}. The keyboard's ${BUTTON.slot} presses it too.` },
	{ what: 'No-go response key', value: WITHHOLD, why: 'A key no button sends. MERIT checks the key only on a press, so a press on X scores Incorrect, and a withheld X scores Null. A no-go resource keyed Null next to a button with no key could score a press on X as Correct.' },
	{ what: 'Fixation', value: `+ for ${FIXATION_MS} ms`, why: 'Long enough to bring the eyes to the centre, short enough that the wait does not drag.' },
	{ what: 'Letters on screen', value: `Fixed, ${LETTER_MS} ms`, why: `In MERIT the time to answer is the letter's time on screen: the trial ends when it hides. Fixed, not self paced, so a press does not end the trial early and every trial takes the same time; the steady pace is what makes pressing a habit. ${LETTER_MS} ms is long enough to press and short enough to keep pressing quick.` },
	{ what: 'Practice', value: `${PRACTICE_TRIALS} trials: each go letter ${PRACTICE_GO_EACH} times, X ${PRACTICE_NOGO} times (${pct(PRACTICE_NOGO, PRACTICE_TRIALS)} no-go)`, why: 'More X than in the real task, so stopping is shown several times before it counts.' },
	{ what: 'Practice: max repeat in a row', value: String(PRACTICE_MAX_REPEAT), why: 'Keeps the X trials from bunching up in so short a block.' },
	{ what: 'Practice runs', value: 'Once, with no pass mark', why: 'MERIT scores a correctly withheld X as a miss (Null, accuracy 0), so a percent-correct loop would hold back exactly the participant who stopped every time. The practice plays once and moves on.' },
	{ what: 'Main block', value: `${MAIN_TRIALS} trials: each go letter ${MAIN_GO_EACH} times, X ${MAIN_NOGO} times (${pct(MAIN_NOGO, MAIN_TRIALS)} no-go)`, why: 'Rare enough that pressing becomes the habit to stop, often enough to measure.' },
	{ what: 'Main block: max repeat in a row', value: String(MAIN_MAX_REPEAT), why: 'Stops long runs of one letter, which people learn to expect, while leaving the order hard to predict.' },
	{ what: 'Messages', value: `${MESSAGES.map((m) => m.name).join(', ')}; each waits for a tap`, why: 'The first tap also lets the browser player start sound and full screen.' },
	{ what: 'Scoring', value: 'From the results file, by trial type; not from the block percent', why: `MERIT's block percent counts every correct stop as wrong, so it says nothing about Go/No-Go; do not read it, or repeat or branch on it. In the Main block's rows: hits are the go rows (${list(GO.map((g) => g.name))}) scored Correct, out of ${GO.length * MAIN_GO_EACH}; commissions are the ${NOGO.name} rows scored Incorrect, out of ${MAIN_NOGO} (the rest, Null, are correct stops). Response time is read on the go rows only: a correct stop has none.` },
];

/** Trials one session plays in each block, as the JS player builds the export. */
export const trials = {
	Welcome: 1,
	Practice: PRACTICE_TRIALS,
	Ready: 1,
	Main: MAIN_TRIALS,
	End: 1,
};

/**
 * Runs through the exported task in the JS player, each pressing in a set way (null presses nothing), and what the
 * results file must then record on the go and no-go rows. The block percent is never checked: it is the measure this
 * task does not use. Every block plays once in every run, since nothing repeats.
 */
const rows = (results) =>
	results.flatMap((b) =>
		b.trials.flatMap((t) =>
			t.objects
				.filter((o) => o.kind === 'criticalStim')
				.map((o) => ({ block: b.blockName, name: o.objectName, scored: o.responseCorrectness, rt: o.responseTime, key: o.responseKey, hide: o.hideReason, seconds: o.timeDuration })),
		),
	);
/** Each letter's resource name, the key its row must record, and how many rows each block must hold of it. */
const EXPECTED = LETTERS.map((l) => ({ name: l.name, key: l.response, Practice: l.go ? PRACTICE_GO_EACH : PRACTICE_NOGO, Main: l.go ? MAIN_GO_EACH : MAIN_NOGO }));
/** A timed hide lands on the frame after LETTER_MS; a row more than a frame or two off it did not hide on its timer. */
const HIDE_SLACK_S = 0.05;
const expect = (want) => (results) => {
	const problems = [];
	const got = rows(results);
	for (const [block, n] of [['Practice', PRACTICE_TRIALS], ['Main', MAIN_TRIALS]]) {
		const inBlock = got.filter((r) => r.block === block);
		if (inBlock.length !== n) problems.push(`${block}: ${inBlock.length} letter rows, expected ${n}`);
		for (const e of EXPECTED) {
			const count = inBlock.filter((r) => r.name === e.name).length;
			if (count !== e[block]) problems.push(`${block}: ${count} ${e.name} rows, expected ${e[block]}`);
		}
	}
	for (const r of got) {
		const e = EXPECTED.find((x) => x.name === r.name);
		if (!e) {
			problems.push(`${r.block}: a letter row named ${r.name}, which is not one of ${list(EXPECTED.map((x) => x.name))}`);
			continue;
		}
		// The engine records the expected key on every response row, pressed or not: withhold on X, the button's key on go.
		if (r.key !== e.key) problems.push(`${r.block} ${r.name}: recorded key ${r.key}, expected ${e.key}`);
		const w = r.name === NOGO.name ? want.nogo : want.go;
		if (r.scored !== w) problems.push(`${r.block} ${r.name}: scored ${r.scored}, expected ${w}`);
		if ((r.scored === 'Null') !== (r.rt === -1)) problems.push(`${r.block} ${r.name}: scored ${r.scored} with response time ${r.rt}`);
		// Fixed, not self paced: every letter hides on its own timer, pressed or not.
		if (r.hide !== 'timed' || typeof r.seconds !== 'number' || Math.abs(r.seconds - LETTER_MS / 1000) > HIDE_SLACK_S) {
			problems.push(`${r.block} ${r.name}: hid ${r.hide} after ${r.seconds} s, expected timed after ${LETTER_MS / 1000} s`);
		}
	}
	return problems;
};
const ONCE = { Welcome: 1, Practice: 1, Ready: 1, Main: 1, End: 1 };
export const plays = [
	{ name: 'press on go, stop on X', answer: (n, key) => (key === BUTTON.key ? BUTTON.key : null), visits: ONCE, check: expect({ go: 'Correct', nogo: 'Null' }) },
	{ name: 'press on every letter', answer: () => BUTTON.key, visits: ONCE, check: expect({ go: 'Correct', nogo: 'Incorrect' }) },
	{ name: 'press on nothing', answer: () => null, visits: ONCE, check: expect({ go: 'Null', nogo: 'Null' }) },
];

// ---- the steps -------------------------------------------------------------------------------------------------------

/** Where each Block Sequencer node goes; normalise sets each node exactly here before Export. No practice loop here. */
export const layout = Object.fromEntries(Object.entries(LAYOUT).filter(([k]) => !k.startsWith('Repeat Section')));

const type = (l) => `${FIXATION.name} + ${l.name}`;
const GO_TYPES = GO.map(type);
const ALL_TYPES = LETTERS.map(type);

export const steps = [
	{
		title: 'Start a new task',
		text: 'Open the builder. The Load a New Task window opens by itself: click New Task From Scratch. (The Curious mark at the top of the rail opens the window again.)',
		shot: 'new-task',
		do: async (h) => {
			await h.page.getByRole('dialog', { name: 'Load a New Task' }).waitFor();
			await h.click('New Task From Scratch');
			await h.page.getByRole('dialog', { name: 'Load a New Task' }).waitFor({ state: 'detached' });
		},
	},
	{
		title: 'Name the task',
		text: 'At the top, click the task name (Untitled Task), type Go No-Go and press Enter. The exported file takes this name.',
		shot: 'name',
		do: async (h) => {
			await h.page.getByRole('button', { name: 'Untitled Task', exact: true }).click();
			await h.type('Task Name', 'Go No-Go');
			await h.page.getByLabel('Task Name', { exact: true }).press('Enter');
		},
	},
	{
		title: 'Make the letters set',
		text: `In the rail on the left, click Resources, then New Resource Set. In Resource Set Name, type Letters. Leave Resource Set Type at ${SET_DEFAULT}: these are what the participant responds to.`,
		shot: 'letters-set',
		do: async (h) => {
			await goArea(h, 'Resource Manager');
			await newSet(h, 'Letters');
			await leftAt(h, 'Resource Set Type', SET_DEFAULT);
		},
	},
	{
		title: 'Add the first go letter',
		text: `Click Add Resource. In Resource Name, type ${GO[0].name}. Click Add Text and type ${GO[0].text}. In Correct Response, type ${GO[0].response}: the key the ${BUTTON.label} button will send.`,
		shot: 'first-letter',
		do: async (h) => {
			await h.click('Add Resource');
			const props = h.page.getByRole('region', { name: 'Resource Properties' });
			await h.type('Resource Name', GO[0].name, props);
			await props.getByRole('button', { name: 'Add Text', exact: true }).click();
			await h.type('Text', GO[0].text, props);
			await h.type('Correct Response', GO[0].response, props);
		},
	},
	{
		title: 'Add the other go letters',
		text: `The same way, add ${list(GO.slice(1).map((g) => `${g.name} (text ${g.text})`))}, each with correct response ${BUTTON.key}.`,
		shot: 'go-letters',
		do: async (h) => {
			for (const g of GO.slice(1)) await addTextResource(h, g);
		},
	},
	{
		title: 'Add the no-go letter',
		text: `Add ${NOGO.name}: text ${NOGO.text}, and in Correct Response type ${NOGO.response}. No button sends ${NOGO.response}, so pressing on X scores Incorrect; doing nothing scores Null, which is the right answer here. Do not leave it empty: see Scoring in the design.`,
		shot: 'nogo-letter',
		do: async (h) => {
			await addTextResource(h, NOGO);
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
		text: `Click Back twice. The Resource Manager shows Letters with ${LETTERS.length} resources, Fixation with 1 and Messages with ${MESSAGES.length}.`,
		shot: 'resource-sets',
		do: async (h) => {
			await h.click('Back');
			await h.click('Back');
		},
	},
	{
		title: `Add the ${BUTTON.label} button`,
		text: `Click Done, then Inputs in the rail. Click Add Input. In Button Label Text, type ${BUTTON.label}. In Response Key, type ${BUTTON.key}, which matches the go letters' correct response. Set Active Slot to ${BUTTON.slot}, the bottom of the right column. This is the only button.`,
		shot: 'input',
		do: async (h) => {
			await h.click('Done');
			await goArea(h, 'Input Manager');
			await h.click('Add Input');
			const props = h.page.getByRole('region', { name: 'Input Properties' });
			await h.type('Button Label Text', BUTTON.label, props);
			await h.type('Response Key', BUTTON.key, props);
			await h.page.keyboard.press('Escape');
			await h.choose('Active Slot', String(BUTTON.slot), props);
		},
	},
	{
		title: 'Make the Go No-Go trial template',
		text: 'Click Done, then Trials in the rail. Click New Trial Template. Name it Go No-Go, set Trial Template Type to Basic RT (a fixation, then a stimulus to respond to), and click Create.',
		shot: 'template',
		do: async (h) => {
			await h.click('Done');
			await goArea(h, 'Trial Builder');
			await h.click('New Trial Template');
			const dialog = h.page.getByRole('dialog');
			await h.type('Trial Template Name', 'Go No-Go', dialog);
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
		title: 'Map the letters',
		text: `Click the Critical Stimulus card, tick all ${word(LETTERS.length)} letters and click Save. On the right, set Duration Type to Fixed duration and Duration (ms) to ${LETTER_MS}: each letter stays ${LETTER_MS} ms whether or not the participant presses, and that is the time they have to press.`,
		shot: 'map-letters',
		do: async (h) => {
			await mapResources(h, 'Critical Stimulus', LETTERS.map((l) => l.name));
			await setDuration(h, 'Fixed duration', LETTER_MS);
		},
	},
	{
		title: `Generate the ${word(LETTERS.length)} trial types`,
		text: `Trial Type Combinations reads ${LETTERS.length}. Click Generate Trial Types. The list below shows one trial type per letter, each a fixation then the letter.`,
		shot: 'trial-types',
		do: async (h) => {
			await h.click('Generate Trial Types');
			await h.page.getByRole('heading', { name: `Trial Types (${LETTERS.length})` }).waitFor();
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
		title: 'Add the Practice block',
		text: `Click Add Block, name it Practice and drag it to the start of the second row. Set Block Type to Basic RT. Click + Add Trial Types and tick all ${word(LETTERS.length)} Go No-Go trial types. Click Add. Set the Count of each go letter (${list(GO.map((g) => g.name))}) to ${PRACTICE_GO_EACH} and of ${NOGO.name} to ${PRACTICE_NOGO}, and Max repeat in a row to ${PRACTICE_MAX_REPEAT}. The panel reads ${trials.Practice} trials per session. Connect Welcome to Practice. There is no practice loop: see Practice runs in the design.`,
		shot: 'practice',
		do: async (h) => {
			await addBlock(h, 'Practice', 'Basic RT', ALL_TYPES);
			await setCounts(h, 'Go No-Go', GO_TYPES, PRACTICE_GO_EACH);
			await setCounts(h, 'Go No-Go', [type(NOGO)], PRACTICE_NOGO);
			await h.type('Max repeat in a row', PRACTICE_MAX_REPEAT, config(h));
			await config(h).getByText(`${trials.Practice} trials per session`).waitFor();
			await connect(h, 'Welcome', 'Practice');
		},
	},
	{
		title: 'Add the Ready message',
		text: 'Click Add Block, name it Ready and drag it to the right of Practice. Click + Add Trial Types, tick Ready and click Add. Set Randomization to Fixed Order. Connect Practice to Ready.',
		shot: 'ready',
		do: async (h) => {
			await messageBlock(h, 'Ready');
			await connect(h, 'Practice', 'Ready');
		},
	},
	{
		title: 'Add the Main block',
		text: `Click Add Block, name it Main and drag it to the start of the third row. Set Block Type to Basic RT and add all ${word(LETTERS.length)} Go No-Go trial types. Set the Count of each go letter to ${MAIN_GO_EACH} and of ${NOGO.name} to ${MAIN_NOGO}, and Max repeat in a row to ${MAIN_MAX_REPEAT}. The panel reads ${trials.Main} trials per session. Connect Ready to Main.`,
		shot: 'main',
		do: async (h) => {
			await addBlock(h, 'Main', 'Basic RT', ALL_TYPES);
			await setCounts(h, 'Go No-Go', GO_TYPES, MAIN_GO_EACH);
			await setCounts(h, 'Go No-Go', [type(NOGO)], MAIN_NOGO);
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
