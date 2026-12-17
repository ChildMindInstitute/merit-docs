// Simple RT, built in the MERIT builder. Each step is one object: the words the how-to page shows, the clicks and typing
// that perform them (do), and the screenshot taken after (shot). Values the words name come from the same constants the
// clicks use, so the page and the file cannot disagree. The builder verbs are the shared ones in builder.mjs.
import { BLOCK_DEFAULT, DURATION_DEFAULT, LAYOUT, SET_DEFAULT, addBlock, addTextResource, config, connect, goArea, leftAt, list, mapResources, messageBlock, newSet, node, place, setCounts, setDuration, word } from './builder.mjs';

export const id = 'simplert';
export const file = 'Simple RT.txt';

export const summary =
	'The Simple RT task measures plain speed: how fast someone responds when there is only one thing to see and one thing to ' +
	'do. A + appears, then after a short wait an O, and the participant presses as fast as they can. The wait varies, so the ' +
	'press follows the O, not a rhythm; the measure is the response time, and how often the press does not come at all.';

// ---- the design ------------------------------------------------------------------------------------------------------

const WAITS_MS = [500, 1000, 1500];
const TARGET_MS = 1500;
const PASS_PERCENT = 80;
const PRACTICE_PASSES = 3;
const PRACTICE_EACH = 2;
const PRACTICE_MAX_REPEAT = 2;
const MAIN_EACH = 10;
const MAIN_MAX_REPEAT = 2;

/** The one button. Its key is what the O expects. */
const BUTTON = { label: 'Press', key: 'go', slot: 8 };
const TARGET = { name: 'O', text: 'O', response: BUTTON.key };
/**
 * One trial template per wait: the builder sets a duration per template, not per trial type. Each wait has its own
 * fixation resource, all showing +, so its trial type has its own name and the results file names the wait on every row.
 */
const WAITS = WAITS_MS.map((ms) => ({ ms, template: `Wait ${ms}`, fixation: { name: `Wait ${ms}`, text: '+' } }));
const MESSAGES = [
	{ name: 'Welcome', text: 'Welcome. A + will appear, then an O. Tap Press as fast as you can each time the O appears. Wait for it: pressing before it shows does nothing. First, a short practice. Tap Press to start.' },
	{ name: 'Ready', text: 'Practice done. The real task works the same way: tap Press as soon as the O appears. Tap Press to begin.' },
	{ name: 'End', text: 'All done. Thank you!' },
];

const PRACTICE_TRIALS = WAITS.length * PRACTICE_EACH;
const MAIN_TRIALS = WAITS.length * MAIN_EACH;
/** The fewest right answers in one practice pass that reach the pass mark, as the engine compares it (percent, at least). */
const PASS_COUNT = Math.ceil((PASS_PERCENT / 100) * PRACTICE_TRIALS - 1e-9);

export const design = [
	{ what: 'Stimulus', value: `${TARGET.text}, in black text`, why: 'Simple RT times the response to one thing, so there is nothing to tell apart. A letter needs no image file, and draws the same in Unity and the browser.' },
	{ what: 'Button', value: `One, ${BUTTON.label}, in slot ${BUTTON.slot} (bottom of the right column); key ${BUTTON.key}`, why: `The ${TARGET.text} expects ${BUTTON.key}. The keyboard's ${BUTTON.slot} presses it too. The same button as in the Go/No-Go tutorial.` },
	{ what: 'Wait before the O', value: `A +, for ${list(WAITS_MS.map((ms) => `${ms}`))} ms, in random order`, why: 'With one fixed wait, people press on the rhythm instead of on the O. The builder sets a duration per trial template, so each wait is its own template (and its own + resource, so the results file names the wait on every row).' },
	{ what: 'O on screen', value: `Until a press, up to ${TARGET_MS} ms`, why: `A press ends the trial at once; there is nothing to hold back here. No press within ${TARGET_MS / 1000} s is a miss.` },
	{ what: 'Early presses', value: 'Not recorded', why: 'Only a stimulus on screen takes a press, and the + is fixed, so a press during the wait does nothing and is not in the file. When scoring, drop response times too fast to be a reaction to the O (under about 100 ms).' },
	{ what: 'Practice', value: `${PRACTICE_TRIALS} trials: each wait ${PRACTICE_EACH} times`, why: 'Every wait shows up in practice before it counts.' },
	{ what: 'Practice: max repeat in a row', value: String(PRACTICE_MAX_REPEAT), why: 'Keeps one wait from running long in so short a block.' },
	{ what: 'Practice pass mark', value: `${PASS_PERCENT}% correct: ${PASS_COUNT} of ${PRACTICE_TRIALS}`, why: `Here every trial wants a press, so a missed O is a real miss, and a percent-correct loop is sound (unlike Go/No-Go, where a correct stop scores as a miss). ${PASS_PERCENT}% of ${PRACTICE_TRIALS} means ${PASS_COUNT} presses in time out of ${PRACTICE_TRIALS}.` },
	{ what: 'Practice passes', value: `At most ${PRACTICE_PASSES}`, why: `Someone who has not passed after ${word(PRACTICE_PASSES)} tries is unlikely to on one more; the task moves on so the session still ends.` },
	{ what: 'Main block', value: `${MAIN_TRIALS} trials: each wait ${MAIN_EACH} times`, why: 'Enough response times for a steady average, short enough to keep attention.' },
	{ what: 'Main block: max repeat in a row', value: String(MAIN_MAX_REPEAT), why: 'Stops long runs of one wait, which people learn to expect, while leaving the order hard to predict.' },
	{ what: 'Messages', value: `${MESSAGES.map((m) => m.name).join(', ')}; each waits for a tap`, why: 'The first tap also lets the browser player start sound and full screen.' },
	{ what: 'Scoring', value: 'From the results file: response times, and misses as a count', why: `In the Main block's rows: the response time (ResponseTime_Crit_2) of each row scored Correct in ResponseCorrectness_Crit_2, as a mean or median; misses are the rows scored Null, out of ${MAIN_TRIALS}. ObjectName_Fix_0 names the wait, so the times can be split by wait too. The block percent is just the response rate.` },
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
 * Runs through the exported task in the JS player, each pressing in a set way (null presses nothing), the blocks each
 * must visit, and what the results file must then record. They pin the practice loop (at least 5 of 6 moves on after one
 * pass, fewer repeats it, three passes at most) and every row: the O and its key, the wait its + named and held, and how
 * the O ended (a press ends it at once and is Correct with a time; no press is Null with -1, hidden on its timer).
 */
const rows = (results, block) =>
	results
		.filter((b) => b.blockName === block)
		.flatMap((b) =>
			b.trials.map((t) => {
				const fix = t.objects.find((o) => o.kind === 'fixation');
				const o = t.objects.find((x) => x.kind === 'criticalStim');
				return { wait: fix?.objectName, waitHide: fix?.hideReason, waitSeconds: fix?.timeDuration, name: o?.objectName, key: o?.responseKey, scored: o?.responseCorrectness, rt: o?.responseTime, hide: o?.hideReason, seconds: o?.timeDuration };
			}),
		);
/** A timed hide lands on the frame after its duration, and a press ends the trial in the frame it lands in. */
const SLACK_S = 0.05;
const near = (s, want) => typeof s === 'number' && Math.abs(s - want) <= SLACK_S;
const expect = (mainCorrect, practicePasses) => (results) => {
	const problems = [];
	for (const [block, each] of [['Practice', PRACTICE_EACH * practicePasses], ['Main', MAIN_EACH]]) {
		const got = rows(results, block);
		for (const w of WAITS) {
			const n = got.filter((r) => r.wait === w.fixation.name).length;
			if (n !== each) problems.push(`${block}: ${n} rows after ${w.fixation.name}, expected ${each}`);
		}
		for (const r of got) {
			const w = WAITS.find((x) => x.fixation.name === r.wait);
			if (!w) problems.push(`${block}: a row after ${r.wait}, which is not one of ${list(WAITS.map((x) => x.fixation.name))}`);
			else if (r.waitHide !== 'timed' || !near(r.waitSeconds, w.ms / 1000)) problems.push(`${block} ${r.wait}: the + hid ${r.waitHide} after ${r.waitSeconds} s, expected timed after ${w.ms / 1000} s`);
			if (r.name !== TARGET.name || r.key !== BUTTON.key) problems.push(`${block}: a target row named ${r.name} recording key ${r.key}, expected ${TARGET.name} and ${BUTTON.key}`);
			if (r.scored === 'Correct') {
				if (!(r.rt > 0 && r.rt <= TARGET_MS / 1000)) problems.push(`${block} ${r.wait}: Correct with response time ${r.rt}`);
				if (r.hide !== 'trial-ended' || !near(r.seconds, r.rt)) problems.push(`${block} ${r.wait}: a press hid the O ${r.hide} after ${r.seconds} s, expected trial-ended at the press (${r.rt} s)`);
			} else if (r.scored === 'Null') {
				if (r.rt !== -1) problems.push(`${block} ${r.wait}: Null with response time ${r.rt}`);
				if (r.hide !== 'timed' || !near(r.seconds, TARGET_MS / 1000)) problems.push(`${block} ${r.wait}: an unpressed O hid ${r.hide} after ${r.seconds} s, expected timed after ${TARGET_MS / 1000} s`);
			} else problems.push(`${block} ${r.wait}: scored ${r.scored}`);
		}
	}
	const main = rows(results, 'Main');
	const correct = main.filter((r) => r.scored === 'Correct').length;
	if (main.length !== MAIN_TRIALS) problems.push(`Main: ${main.length} rows, expected ${MAIN_TRIALS}`);
	if (correct !== mainCorrect) problems.push(`Main: ${correct} rows scored Correct, expected ${mainCorrect}`);
	return problems;
};
/**
 * The pass mark, read off the exported file (codex srt-r2 P2): the plays pass at 5 of 6 (83.3%) and repeat at 4 of 6
 * (66.7%), so a mark anywhere from 67% to 83% passes them all. The file's one condition must be percent correct, at
 * least, PASS_PERCENT: Unity's NodeConditionalLogic writes the variable and operator as numbers, and merit-core's
 * serializer and the JS player both read percentCorrectness as 1 and gte as 1.
 */
export const checkFile = (text) => {
	const logic = [...text.matchAll(/"class": "NodeConditionalLogic"[\s\S]*?"m_nodeVariable": (-?[\d.]+),\s*"m_nodeOperator": (-?[\d.]+),\s*"m_fComparisionValue": (-?[\d.]+)/g)];
	if (logic.length !== 1) return [`${logic.length} conditions in the file, expected 1 (the practice repeat)`];
	const [, variable, operator, value] = logic[0].map(Number);
	return variable === 1 && operator === 1 && value === PASS_PERCENT
		? []
		: [`the practice repeat holds on variable ${variable}, operator ${operator}, value ${value}; expected percent correct (1), at least (1), ${PASS_PERCENT}`];
};
const press = BUTTON.key;
export const plays = [
	{ name: 'press on every O', answer: () => press, visits: { Practice: 1, Main: 1 }, check: expect(MAIN_TRIALS, 1) },
	{ name: `press on ${PASS_COUNT} of ${PRACTICE_TRIALS}`, answer: (n) => (n % PRACTICE_TRIALS === 0 ? null : press), visits: { Practice: 1, Main: 1 }, check: expect(MAIN_TRIALS - MAIN_TRIALS / PRACTICE_TRIALS, 1) },
	{ name: `press on ${PASS_COUNT - 1} of ${PRACTICE_TRIALS}`, answer: (n) => (n % PRACTICE_TRIALS < 2 ? null : press), visits: { Practice: PRACTICE_PASSES, Main: 1 }, check: expect(MAIN_TRIALS - (2 * MAIN_TRIALS) / PRACTICE_TRIALS, PRACTICE_PASSES) },
	{ name: 'press on nothing', answer: () => null, visits: { Practice: PRACTICE_PASSES, Main: 1 }, check: expect(0, PRACTICE_PASSES) },
];

// ---- the steps -------------------------------------------------------------------------------------------------------

/** Where each Block Sequencer node goes; normalise sets each node exactly here before Export. */
export const layout = LAYOUT;

const type = (w) => `${w.fixation.name} + ${TARGET.name}`;

/** One wait's trial template: a fixed + for its wait, then the O until a press. */
const waitTemplate = (w, i) => ({
	title: `Make the ${w.template} trial template`,
	text:
		(i === 0 ? 'Click Done, then Trials in the rail. ' : 'Click Back. ') +
		`Click New Trial Template. Name it ${w.template}, set Trial Template Type to Basic RT (a fixation, then a stimulus to respond to), and click Create. ` +
		`Click the Fixation card, tick ${w.fixation.name} and click Save, then set Duration Type to Fixed duration and Duration (ms) to ${w.ms}. ` +
		`Click the Critical Stimulus card, tick ${TARGET.name} and click Save, then set Duration Type to Self paced (until response) and Duration (ms) to ${TARGET_MS}. Click Generate Trial Types.` +
		(i === 0 ? ' A duration belongs to a template, not to a trial type, so each wait needs a template of its own.' : ''),
	shot: `template-${w.ms}`,
	do: async (h) => {
		if (i === 0) {
			await h.click('Done');
			await goArea(h, 'Trial Builder');
		} else await h.click('Back');
		await h.click('New Trial Template');
		const dialog = h.page.getByRole('dialog');
		await h.type('Trial Template Name', w.template, dialog);
		await h.choose('Trial Template Type', 'Basic RT', dialog);
		await dialog.getByRole('button', { name: 'Create', exact: true }).click();
		await dialog.waitFor({ state: 'detached' });
		await mapResources(h, 'Fixation', [w.fixation.name]);
		await setDuration(h, 'Fixed duration', w.ms);
		await mapResources(h, 'Critical Stimulus', [TARGET.name]);
		await setDuration(h, 'Self paced (until response)', TARGET_MS);
		await h.click('Generate Trial Types');
		await h.page.getByRole('heading', { name: 'Trial Types (1)' }).waitFor();
	},
});
const countsAll = async (h, each) => {
	for (const w of WAITS) await setCounts(h, w.template, [type(w)], each);
};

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
		text: 'At the top, click the task name (Untitled Task), type Simple RT and press Enter. The exported file takes this name.',
		shot: 'name',
		do: async (h) => {
			await h.page.getByRole('button', { name: 'Untitled Task', exact: true }).click();
			await h.type('Task Name', 'Simple RT');
			await h.page.getByLabel('Task Name', { exact: true }).press('Enter');
		},
	},
	{
		title: 'Make the target set',
		text: `In the rail on the left, click Resources, then New Resource Set. In Resource Set Name, type Target. Leave Resource Set Type at ${SET_DEFAULT}. Click Add Resource. In Resource Name, type ${TARGET.name}. Click Add Text and type ${TARGET.text}. In Correct Response, type ${TARGET.response}: the key the ${BUTTON.label} button will send.`,
		shot: 'target',
		do: async (h) => {
			await goArea(h, 'Resource Manager');
			await newSet(h, 'Target');
			await leftAt(h, 'Resource Set Type', SET_DEFAULT);
			await h.click('Add Resource');
			const props = h.page.getByRole('region', { name: 'Resource Properties' });
			await h.type('Resource Name', TARGET.name, props);
			await props.getByRole('button', { name: 'Add Text', exact: true }).click();
			await h.type('Text', TARGET.text, props);
			await h.type('Correct Response', TARGET.response, props);
		},
	},
	{
		title: 'Make the waits set',
		text: `Click Back twice, then New Resource Set. Name it Waits and set Resource Set Type to Fixation. Add ${word(WAITS.length)} resources, each with the text + and no correct response: ${list(WAITS.map((w) => w.fixation.name))}. They look the same; the names tell the waits apart, in the builder and in the results file.`,
		shot: 'waits',
		do: async (h) => {
			await h.click('Back');
			await h.click('Back');
			await newSet(h, 'Waits', 'Fixation');
			await h.click('Add Resource');
			const props = h.page.getByRole('region', { name: 'Resource Properties' });
			await h.type('Resource Name', WAITS[0].fixation.name, props);
			await props.getByRole('button', { name: 'Add Text', exact: true }).click();
			await h.type('Text', WAITS[0].fixation.text, props);
			for (const w of WAITS.slice(1)) await addTextResource(h, w.fixation);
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
		text: `Click Back twice. The Resource Manager shows Target with 1 resource, Waits with ${WAITS.length} and Messages with ${MESSAGES.length}.`,
		shot: 'resource-sets',
		do: async (h) => {
			await h.click('Back');
			await h.click('Back');
		},
	},
	{
		title: `Add the ${BUTTON.label} button`,
		text: `Click Done, then Inputs in the rail. Click Add Input. In Button Label Text, type ${BUTTON.label}. In Response Key, type ${BUTTON.key}, which matches the O's correct response. Set Active Slot to ${BUTTON.slot}, the bottom of the right column. This is the only button.`,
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
	...WAITS.map(waitTemplate),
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
		text: `Click Add Block, name it Practice and drag it to the left of the A end. Set Block Type to Basic RT. Click + Add Trial Types and tick the ${word(WAITS.length)} wait trial types (${list(WAITS.map(type))}). Click Add. Set each Count to ${PRACTICE_EACH} and Max repeat in a row to ${PRACTICE_MAX_REPEAT}. The panel reads ${trials.Practice} trials per session. Connect the A start to Practice, and Practice to the A end.`,
		shot: 'practice',
		do: async (h) => {
			await addBlock(h, 'Practice', 'Basic RT', WAITS.map(type));
			await countsAll(h, PRACTICE_EACH);
			await h.type('Max repeat in a row', PRACTICE_MAX_REPEAT, config(h));
			await config(h).getByText(`${trials.Practice} trials per session`).waitFor();
			await connect(h, 'Repeat Section Start', 'Practice');
			await connect(h, 'Practice', 'Repeat Section End');
		},
	},
	{
		title: 'Repeat the practice until it is passed',
		text: `Click the A end. Set Repeat to Until a condition holds, Measure to Percent correct and Is to at least. In Value (percent, 0 to 100), type ${PASS_PERCENT}. In At most (passes), type ${PRACTICE_PASSES}. The practice now repeats until at least ${PASS_PERCENT}% of the O's get a press in time (${PASS_COUNT} of ${PRACTICE_TRIALS}), and runs ${PRACTICE_PASSES} times at most.`,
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
		text: `Click Add Block, name it Main and drag it to the start of the third row. Set Block Type to Basic RT and add the ${word(WAITS.length)} wait trial types. Set each Count to ${MAIN_EACH} and Max repeat in a row to ${MAIN_MAX_REPEAT}. The panel reads ${trials.Main} trials per session. Connect Ready to Main.`,
		shot: 'main',
		do: async (h) => {
			await addBlock(h, 'Main', 'Basic RT', WAITS.map(type));
			await countsAll(h, MAIN_EACH);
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
