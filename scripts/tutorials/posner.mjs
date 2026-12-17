// Posner cueing, built in the MERIT builder. Each step is one object: the words the how-to page shows, the clicks and
// typing that perform them (do), and the screenshot taken after (shot). Values the words name come from the same
// constants the clicks use, so the page and the file cannot disagree. The builder verbs are the shared ones in builder.mjs.
import { BLOCK_DEFAULT, DURATION_DEFAULT, LAYOUT, addBlock, addTextResource, config, connect, goArea, leftAt, list, mapResources, messageBlock, newSet, node, place, setCounts, setDuration, word } from './builder.mjs';

export const id = 'posner';
export const file = 'Posner Cueing.txt';

export const summary =
	'The Posner cueing task measures how attention follows a hint. A word in the middle of the screen, LEFT or RIGHT, says ' +
	'where an X will appear, and then the X appears on one side of the centre; the participant presses the button on the X\'s side. ' +
	'Most cues are right, so attention moves before the X appears: answers are faster when the cue was right (valid) than ' +
	'when it was wrong (invalid), and the size of that difference is the measure.';

// ---- the design ------------------------------------------------------------------------------------------------------

const FIXATION_MS = 500;
const CUE_MS = 400;
const TARGET_MS = 1500;
const PASS_PERCENT = 80;
const PRACTICE_PASSES = 3;
const PRACTICE_MAX_REPEAT = 2;
const MAIN_MAX_REPEAT = 2;
/** Trials of each trial type, by its cue's validity: every valid pair, every invalid pair and every neutral pair. */
const EACH = {
	Practice: { valid: 4, invalid: 1, neutral: 1 },
	Main: { valid: 20, invalid: 5, neutral: 5 },
};

/**
 * The target texts: an X on the target's side of the +, an O on the other, six spaces each side and none trailing. Every
 * stimulus is ASCII, since Unity may draw arrows and blocks as empty boxes; the display is symmetric so the + stays at
 * the centre in both players, and X and O are the closest-advance ASCII pair, so the + sits at the same x in both texts.
 * No < or > anywhere: both players read angle brackets as rich-text tags.
 */
const LEFT_TARGET_TEXT = 'X      +      O';
const RIGHT_TARGET_TEXT = 'O      +      X';

/** The two buttons, as in the Flanker tutorial: one under each thumb. */
const INPUTS = [
	{ label: 'Left', key: 'left', slot: 4 },
	{ label: 'Right', key: 'right', slot: 8 },
];
const [LEFT, RIGHT] = INPUTS;
/** The cues, in a Mask set: Unity has no Cue set type. side is the button the cue names; the neutral cue names neither. */
const CUES = [
	{ name: 'Cue left', text: 'LEFT', side: LEFT.key },
	{ name: 'Cue right', text: 'RIGHT', side: RIGHT.key },
	{ name: 'Cue both', text: 'BOTH', side: null },
];
const NEUTRAL = CUES[2];
/** The targets, in a Compound Stimulus set; the correct response is the target's side. */
const TARGETS = [
	{ name: 'Target left', text: LEFT_TARGET_TEXT, response: LEFT.key },
	{ name: 'Target right', text: RIGHT_TARGET_TEXT, response: RIGHT.key },
];
const FIXATION = { name: 'Plus', text: '+' };
const TEMPLATE = 'Posner';
const MESSAGES = [
	{ name: 'Welcome', text: 'Welcome. A + will appear in the middle, then a word, LEFT, RIGHT or BOTH, then an X and an O on either side of the +. Tap the button on the side the X is on, Left or Right. The word usually says where the X will be, but not always: answer for the X. Answer as fast as you can without making mistakes. First, a short practice. Tap either button to start.' },
	{ name: 'Ready', text: 'Practice done. The real task works the same way: tap the side the X is on. Tap either button to begin.' },
	{ name: 'End', text: 'All done. Thank you!' },
];

/**
 * The six trial types, in the order Generate Trial Types lists them (the cues crossed with the targets, in the order each
 * card's resources were ticked). A cue is valid when it points at the target's side, invalid when it points away, neutral
 * when it points both ways.
 */
const TYPES = CUES.flatMap((cue) =>
	TARGETS.map((target) => ({
		cue, target,
		validity: cue.side === null ? 'neutral' : cue.side === target.response ? 'valid' : 'invalid',
		name: `${FIXATION.name} + ${cue.name} + ${target.name}`,
	})),
);
const ofValidity = (v) => TYPES.filter((t) => t.validity === v);
const VALIDITIES = ['valid', 'invalid', 'neutral'];

const blockTrials = (block) => TYPES.reduce((n, t) => n + EACH[block][t.validity], 0);
const PRACTICE_TRIALS = blockTrials('Practice');
const MAIN_TRIALS = blockTrials('Main');
/** The fewest right answers in one practice pass that reach the pass mark, as the engine compares it (percent, at least). */
const PASS_COUNT = Math.ceil((PASS_PERCENT / 100) * PRACTICE_TRIALS - 1e-9);
const pct = (n, of) => `${Math.round((n / of) * 100)}%`;
const cued = (b) => 2 * (EACH[b].valid + EACH[b].invalid);
/** A target's text as the words say it, since a page collapses its runs of spaces. */
const spelled = (t) => t.text.split(/( +)/).map((x) => (x.trim() ? x : `${word(x.length)} spaces`)).join(', ');
const times = (n) => (n === 1 ? 'once' : `${n} times`);
const counts = (b) => `each valid pair ${times(EACH[b].valid)}, each invalid pair ${times(EACH[b].invalid)}, each neutral pair ${times(EACH[b].neutral)}`;

export const design = [
	{ what: 'Trial types', value: `${TYPES.length}: each cue (${list(CUES.map((c) => c.text))}) with each target side`, why: `Two cues that name a side and one that names neither, crossed with the two sides. ${list(ofValidity('valid').map((t) => `${t.cue.text} then the X on the ${t.target.response}`))} are valid; ${list(ofValidity('invalid').map((t) => `${t.cue.text} then the X on the ${t.target.response}`))} are invalid; ${NEUTRAL.text} with either side is neutral. Every side is the answer equally often, so a bias to one button cannot pass for speed.` },
	{ what: 'Cues', value: `${list(CUES.map((c) => c.text))}, as text, in a Mask set`, why: `MERIT has no Cue set type: a cue is a mask object, and takes resources from a Mask set. Words, not arrow characters: Unity may draw arrows as empty boxes, and < and > are read by both players as the start of a rich-text tag. ${NEUTRAL.text} names both sides, so it tells nothing about where the X will be.` },
	{ what: 'Targets', value: `${TARGETS.map((t) => `${spelled(t)} (${t.name.toLowerCase()})`).join('; ')}, as text, in a Compound Stimulus set`, why: `The X is the target and the O fills the other side, so the display is the same both ways but for which side the X is on, and the + stays at the centre where the fixation was: the eyes have no reason to move. X and O are about the same width, so the + sits at the same place in both. The Cued Compound RT template answers on a compound stimulus, so the targets go in a Compound Stimulus set; each one's correct response is the X's side.` },
	{ what: 'Buttons', value: `Two: ${LEFT.label} in slot ${LEFT.slot} (bottom of the left column), key ${LEFT.key}; ${RIGHT.label} in slot ${RIGHT.slot} (bottom of the right column), key ${RIGHT.key}`, why: `One under each thumb, on the side it answers. The same buttons as in the Flanker tutorial; the keyboard's ${LEFT.slot} and ${RIGHT.slot} press them too.` },
	{ what: 'Fixation', value: `+ for ${FIXATION_MS} ms`, why: 'Long enough to bring the eyes to the centre, short enough that the wait does not drag.' },
	{ what: 'Cue', value: `Fixed, ${CUE_MS} ms`, why: 'Long enough to read the word and move attention before the target, short enough that the eyes stay put. Fixed, so every trial gives the cue the same time.' },
	{ what: 'Target', value: `From the cue's end (${CUE_MS} ms after the cue starts), until a press, up to ${TARGET_MS} ms`, why: `The time from cue to target (${CUE_MS} ms) is what lets attention move first. A press ends the trial at once; no press within ${TARGET_MS / 1000} s is a miss.` },
	{ what: 'Early presses', value: 'Not recorded', why: 'Only a stimulus on screen takes a press, and the + and the cue are fixed, so a press before the target does nothing and is not in the file. When scoring, drop response times too fast to be a reaction to the target (under about 100 ms).' },
	{ what: 'Cue validity', value: `${pct(EACH.Main.valid, EACH.Main.valid + EACH.Main.invalid)} of ${CUES[0].text} and ${CUES[1].text} cues valid; ${pct(2 * EACH.Main.neutral, MAIN_TRIALS)} of trials neutral`, why: 'The cue has to be worth following, or people learn to ignore it and there is no effect to measure. The invalid trials are the ones that show what following it costs; rarer than valid, so the cue stays worth following.' },
	{ what: 'Practice', value: `${PRACTICE_TRIALS} trials: ${counts('Practice')}`, why: `The same split as the real task (${pct(EACH.Practice.valid, EACH.Practice.valid + EACH.Practice.invalid)} of side cues valid), so the practice shows a cue naming the wrong side before it counts.` },
	{ what: 'Practice: max repeat in a row', value: String(PRACTICE_MAX_REPEAT), why: 'Keeps one trial type from running long in so short a block.' },
	{ what: 'Practice pass mark', value: `${PASS_PERCENT}% correct: ${PASS_COUNT} of ${PRACTICE_TRIALS}`, why: `Every trial wants a press on one side, so a percent-correct loop is sound. ${PASS_PERCENT}% of ${PRACTICE_TRIALS} means ${PASS_COUNT} right presses in time out of ${PRACTICE_TRIALS}. Someone who presses the cue's side instead of the X's gets the ${word(2 * EACH.Practice.invalid)} invalid trials wrong, and only just passes.` },
	{ what: 'Practice passes', value: `At most ${PRACTICE_PASSES}`, why: `Someone who has not passed after ${word(PRACTICE_PASSES)} tries is unlikely to on one more; the task moves on so the session still ends.` },
	{ what: 'Main block', value: `${MAIN_TRIALS} trials: ${counts('Main')}`, why: `${cued('Main')} trials with a side cue, ${pct(EACH.Main.valid, EACH.Main.valid + EACH.Main.invalid)} of them valid, and ${2 * EACH.Main.neutral} neutral. ${2 * EACH.Main.invalid} invalid trials is few for an average; a study that wants a steadier one adds trials in the same split.` },
	{ what: 'Main block: max repeat in a row', value: String(MAIN_MAX_REPEAT), why: 'Stops long runs of one trial type, which people learn to expect, while leaving the order hard to predict.' },
	{ what: 'Messages', value: `${MESSAGES.map((m) => m.name).join(', ')}; each waits for a tap`, why: 'The first tap also lets the browser player start sound and full screen.' },
	{ what: 'Scoring', value: 'From the results file: mean response time by cue validity', why: 'In the Main block\'s rows, take the response times of the rows scored Correct and average them by validity, which each row\'s cue and target names give. The cueing effect is the mean on invalid rows minus the mean on valid rows. The neutral rows are the baseline: valid faster than neutral is what the cue helps, invalid slower than neutral is what it costs. Accuracy by validity is read the same way.' },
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
 * must visit, and what the results file must then record. They pin the practice loop (10 of 12 moves on after one pass,
 * 9 of 12 repeats it, three passes at most) and every row: the +, the cue and the target its trial type names, each
 * timed as the design says, and the target's key and score. A press scores by its side against the target's, and ends
 * the trial at once with a time; no press is Null with -1, the target hidden on its timer.
 */
const rows = (results, block) =>
	results
		.filter((b) => !block || b.blockName === block)
		.flatMap((b) =>
			b.trials
				.filter((t) => t.objects.some((o) => o.kind === 'compound'))
				.map((t) => {
					const fix = t.objects.find((o) => o.kind === 'fixation');
					const cue = t.objects.find((o) => o.kind === 'mask');
					const o = t.objects.find((x) => x.kind === 'compound');
					return {
						block: b.blockName,
						fix: fix?.objectName, fixHide: fix?.hideReason, fixSeconds: fix?.timeDuration,
						cue: cue?.objectName, cueHide: cue?.hideReason, cueSeconds: cue?.timeDuration, soa: o?.timeOnset - cue?.timeOnset,
						name: o?.objectName, key: o?.responseKey, scored: o?.responseCorrectness, rt: o?.responseTime, hide: o?.hideReason, seconds: o?.timeDuration,
					};
				}),
		);
/** A timed hide lands on the frame after its duration, and a press ends the trial in the frame it lands in. */
const SLACK_S = 0.05;
const near = (s, want) => typeof s === 'number' && Math.abs(s - want) <= SLACK_S;
const typeOf = (r) => TYPES.find((t) => t.cue.name === r.cue && t.target.name === r.name);
/**
 * press(n, type) is the side a play presses on its n-th target (null: no press); each row must score as that press does
 * against the target's side. tally is what the Main block must then hold, counted by hand from the design.
 */
const expect = (press, practicePasses, tally) => (results) => {
	const problems = [];
	rows(results).forEach((r, n) => {
		const t = typeOf(r);
		const at = `${r.block} row ${n + 1} (${r.cue} + ${r.name})`;
		if (r.fix !== FIXATION.name || r.fixHide !== 'timed' || !near(r.fixSeconds, FIXATION_MS / 1000)) problems.push(`${at}: the fixation ${r.fix} hid ${r.fixHide} after ${r.fixSeconds} s, expected ${FIXATION.name}, timed after ${FIXATION_MS / 1000} s`);
		if (!t) {
			problems.push(`${at}: not one of the ${TYPES.length} trial types`);
			return;
		}
		if (r.cueHide !== 'timed' || !near(r.cueSeconds, CUE_MS / 1000)) problems.push(`${at}: the cue hid ${r.cueHide} after ${r.cueSeconds} s, expected timed after ${CUE_MS / 1000} s`);
		if (!near(r.soa, CUE_MS / 1000)) problems.push(`${at}: the target showed ${r.soa} s after the cue, expected ${CUE_MS / 1000} s`);
		if (r.key !== t.target.response) problems.push(`${at}: recorded key ${r.key}, expected ${t.target.response}`);
		const side = press(n, t);
		const want = side === null ? 'Null' : side === t.target.response ? 'Correct' : 'Incorrect';
		if (r.scored !== want) problems.push(`${at}: scored ${r.scored}, expected ${want} (pressed ${side ?? 'nothing'})`);
		if (r.scored === 'Null') {
			if (r.rt !== -1) problems.push(`${at}: Null with response time ${r.rt}`);
			if (r.hide !== 'timed' || !near(r.seconds, TARGET_MS / 1000)) problems.push(`${at}: an unpressed target hid ${r.hide} after ${r.seconds} s, expected timed after ${TARGET_MS / 1000} s`);
		} else {
			if (!(r.rt > 0 && r.rt <= TARGET_MS / 1000)) problems.push(`${at}: ${r.scored} with response time ${r.rt}`);
			if (r.hide !== 'trial-ended' || !near(r.seconds, r.rt)) problems.push(`${at}: a press hid the target ${r.hide} after ${r.seconds} s, expected trial-ended at the press (${r.rt} s)`);
		}
	});
	for (const [block, passes] of [['Practice', practicePasses], ['Main', 1]]) {
		const got = rows(results, block);
		for (const t of TYPES) {
			const n = got.filter((r) => typeOf(r) === t).length;
			if (n !== EACH[block][t.validity] * passes) problems.push(`${block}: ${n} ${t.name} rows, expected ${EACH[block][t.validity] * passes}`);
		}
	}
	const main = rows(results, 'Main');
	for (const [scored, n] of Object.entries(tally)) {
		const got = main.filter((r) => r.scored === scored).length;
		if (got !== n) problems.push(`Main: ${got} rows scored ${scored}, expected ${n}`);
	}
	return problems;
};
/** The pass mark, read off the exported file: percent correct (1), at least (1), PASS_PERCENT, as in Simple RT. */
export const checkFile = (text) => {
	const logic = [...text.matchAll(/"class": "NodeConditionalLogic"[\s\S]*?"m_nodeVariable": (-?[\d.]+),\s*"m_nodeOperator": (-?[\d.]+),\s*"m_fComparisionValue": (-?[\d.]+)/g)];
	if (logic.length !== 1) return [`${logic.length} conditions in the file, expected 1 (the practice repeat)`];
	const [, variable, operator, value] = logic[0].map(Number);
	return variable === 1 && operator === 1 && value === PASS_PERCENT
		? []
		: [`the practice repeat holds on variable ${variable}, operator ${operator}, value ${value}; expected percent correct (1), at least (1), ${PASS_PERCENT}`];
};
const other = (k) => (k === LEFT.key ? RIGHT.key : LEFT.key);
/**
 * The harness answers with (n, expected key, what the trial has shown, by field); each play's press reads the cue and the
 * target from that, apart, so a cue the player never drew reaches the press as no cue at all. The results check below
 * then scores every row against the cue the file records, and a play that follows the cue goes red there.
 */
const play = (name, press, visits, tally) => ({
	name,
	answer: (n, key, shown) => press(n, { cue: CUES.find((c) => c.name === shown.m_maskVar) ?? {}, target: TARGETS.find((x) => x.name === shown.m_compoundObjectVar) }),
	visits: { Practice: visits, Main: 1 },
	check: expect(press, visits, tally),
});
const per = MAIN_TRIALS / PRACTICE_TRIALS;
const MAIN_VALID = 2 * EACH.Main.valid;
const MAIN_INVALID = 2 * EACH.Main.invalid;
export const plays = [
	play('press the target\'s side', (n, t) => t.target.response, 1, { Correct: MAIN_TRIALS }),
	// Of every 12: the first missed, the second pressed on the wrong side.
	play(`press the target's side on ${PASS_COUNT} of ${PRACTICE_TRIALS}`, (n, t) => (n % PRACTICE_TRIALS === 0 ? null : n % PRACTICE_TRIALS === 1 ? other(t.target.response) : t.target.response), 1, { Correct: MAIN_TRIALS - 2 * per, Incorrect: per, Null: per }),
	play(`press the target's side on ${PASS_COUNT - 1} of ${PRACTICE_TRIALS}`, (n, t) => (n % PRACTICE_TRIALS < 3 ? other(t.target.response) : t.target.response), PRACTICE_PASSES, { Correct: MAIN_TRIALS - 3 * per, Incorrect: 3 * per }),
	play('press nothing', () => null, PRACTICE_PASSES, { Null: MAIN_TRIALS }),
	// Follows the cue: right on valid, wrong on invalid. The neutral cue names no side, so there it presses the target's
	// side. That is 10 of 12 in practice (the two invalid trials wrong), a pass.
	play('press the cue\'s side (the target\'s on neutral)', (n, t) => t.cue.side ?? t.target.response, 1, { Correct: MAIN_TRIALS - MAIN_INVALID, Incorrect: MAIN_INVALID }),
];
if (MAIN_VALID + MAIN_INVALID + 2 * EACH.Main.neutral !== MAIN_TRIALS) throw new Error('posner: the Main counts do not add up');

// ---- the steps -------------------------------------------------------------------------------------------------------

/** Where each Block Sequencer node goes; normalise sets each node exactly here before Export. */
export const layout = LAYOUT;

const typesOf = (v) => ofValidity(v).map((t) => t.name);
const countsAll = async (h, block) => {
	for (const v of VALIDITIES) await setCounts(h, TEMPLATE, typesOf(v), EACH[block][v]);
};
const countsText = (block) => `Set the Count of each valid trial type (${list(ofValidity('valid').map((t) => `${t.cue.name} + ${t.target.name}`))}) to ${EACH[block].valid}, of each invalid one (${list(ofValidity('invalid').map((t) => `${t.cue.name} + ${t.target.name}`))}) to ${EACH[block].invalid}, and of each neutral one to ${EACH[block].neutral}`;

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
		text: 'At the top, click the task name (Untitled Task), type Posner Cueing and press Enter. The exported file takes this name.',
		shot: 'name',
		do: async (h) => {
			await h.page.getByRole('button', { name: 'Untitled Task', exact: true }).click();
			await h.type('Task Name', 'Posner Cueing');
			await h.page.getByLabel('Task Name', { exact: true }).press('Enter');
		},
	},
	{
		title: 'Make the targets set',
		text: `In the rail on the left, click Resources, then New Resource Set. In Resource Set Name, type Targets, and set Resource Set Type to Compound Stimulus Object: the Cued Compound RT template answers on a compound stimulus. Click Add Resource. In Resource Name, type ${TARGETS[0].name}. Click Add Text and type ${spelled(TARGETS[0])}, with no space at either end. In Correct Response, type ${TARGETS[0].response}: the X is on the left, and ${TARGETS[0].response} is the key the ${LEFT.label} button will send.`,
		shot: 'targets',
		do: async (h) => {
			await goArea(h, 'Resource Manager');
			await newSet(h, 'Targets', 'Compound Stimulus Object');
			await h.click('Add Resource');
			const props = h.page.getByRole('region', { name: 'Resource Properties' });
			await h.type('Resource Name', TARGETS[0].name, props);
			await props.getByRole('button', { name: 'Add Text', exact: true }).click();
			await h.type('Text', TARGETS[0].text, props);
			await h.type('Correct Response', TARGETS[0].response, props);
		},
	},
	{
		title: 'Add the right target',
		text: `Click Add Resource at the bottom of the list. Name it ${TARGETS[1].name}, add the text ${spelled(TARGETS[1])} (the same, mirrored), and in Correct Response type ${TARGETS[1].response}. In both, the + sits in the middle, where the fixation + was.`,
		shot: 'right-target',
		do: async (h) => {
			await addTextResource(h, TARGETS[1]);
		},
	},
	{
		title: 'Make the cues set',
		text: `Click Back twice, then New Resource Set. Name it Cues and set Resource Set Type to Mask: MERIT has no Cue set type, and a cue takes its resources from a Mask set. Add ${word(CUES.length)} resources, each with a name and a text and nothing else: ${list(CUES.map((c) => `${c.name} (${c.text})`))}. Leave Layer at 0.`,
		shot: 'cues',
		do: async (h) => {
			await h.click('Back');
			await h.click('Back');
			await newSet(h, 'Cues', 'Mask');
			await h.click('Add Resource');
			const props = h.page.getByRole('region', { name: 'Resource Properties' });
			await h.type('Resource Name', CUES[0].name, props);
			await props.getByRole('button', { name: 'Add Text', exact: true }).click();
			await h.type('Text', CUES[0].text, props);
			for (const c of CUES.slice(1)) await addTextResource(h, c);
		},
	},
	{
		title: 'Make the fixation set',
		text: `Click Back twice, then New Resource Set. Name it Fixation and set Resource Set Type to Fixation. Click Add Resource, name it ${FIXATION.name}, click Add Text and type ${FIXATION.text}. Leave Correct Response empty: nobody answers a fixation.`,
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
		title: 'Check the four sets',
		text: `Click Back twice. The Resource Manager shows Targets with ${TARGETS.length} resources, Cues with ${CUES.length}, Fixation with 1 and Messages with ${MESSAGES.length}.`,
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
			`Click Add Input. In Button Label Text, type ${input.label}. In Response Key, type ${input.key}, which matches the ${input.label.toLowerCase()} target's correct response. Set Active Slot to ${input.slot}` +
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
		title: 'Make the Posner trial template',
		text: `Click Done, then Trials in the rail. Click New Trial Template. Name it ${TEMPLATE}, set Trial Template Type to Cued Compound RT (a fixation, then a cue, then a compound stimulus to respond to), and click Create.`,
		shot: 'template',
		do: async (h) => {
			await h.click('Done');
			await goArea(h, 'Trial Builder');
			await h.click('New Trial Template');
			const dialog = h.page.getByRole('dialog');
			await h.type('Trial Template Name', TEMPLATE, dialog);
			await h.choose('Trial Template Type', 'Cued Compound RT', dialog);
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
		title: 'Map the cues',
		text: `Click the Cue card, tick all ${word(CUES.length)} cues (${list(CUES.map((c) => c.name))}, in that order) and click Save. On the right, set Duration Type to Fixed duration and Duration (ms) to ${CUE_MS}. Leave Object Onset empty: the cue starts when the + ends, at ${FIXATION_MS} ms.`,
		shot: 'map-cues',
		do: async (h) => {
			await mapResources(h, 'Cue', CUES.map((c) => c.name));
			await setDuration(h, 'Fixed duration', CUE_MS);
			await h.page.getByRole('region', { name: 'Trial Objects' }).getByText(`${CUE_MS / 1000}s from ${FIXATION_MS} ms`).waitFor();
		},
	},
	{
		title: 'Map the targets',
		text: `Click the Compound Stimulus card, tick both targets (${list(TARGETS.map((t) => t.name))}) and click Save. On the right, set Duration Type to Self paced (until response) and Duration (ms) to ${TARGET_MS}. Leave Object Onset empty: the target starts when the cue ends, at ${FIXATION_MS + CUE_MS} ms, ${CUE_MS} ms after the cue. The card reads Until response (up to ${TARGET_MS / 1000}s) from ${FIXATION_MS + CUE_MS} ms.`,
		shot: 'map-targets',
		do: async (h) => {
			await mapResources(h, 'Compound Stimulus', TARGETS.map((t) => t.name));
			await setDuration(h, 'Self paced (until response)', TARGET_MS);
			await h.page.getByRole('region', { name: 'Trial Objects' }).getByText(`Until response (up to ${TARGET_MS / 1000}s) from ${FIXATION_MS + CUE_MS} ms`).waitFor();
		},
	},
	{
		title: `Generate the ${word(TYPES.length)} trial types`,
		text: `Trial Type Combinations reads ${TYPES.length}: one + times ${word(CUES.length)} cues times ${word(TARGETS.length)} targets. Click Generate Trial Types. The list below shows every cue with every target, each named for its three resources, from ${TYPES[0].name} to ${TYPES.at(-1).name}. Which are valid, invalid or neutral follows from the pair: see Trial types in the design.`,
		shot: 'trial-types',
		do: async (h) => {
			await h.page.getByTestId('combinations').getByText(String(TYPES.length), { exact: true }).waitFor();
			await h.click('Generate Trial Types');
			await h.page.getByRole('heading', { name: `Trial Types (${TYPES.length})` }).waitFor();
			const listed = await h.page.getByRole('region', { name: 'Trial Types' }).getByRole('listitem').allTextContents();
			if (listed.join('|') !== TYPES.map((t) => t.name).join('|')) throw new Error(`the trial types read ${listed.join(', ')}`);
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
		text: `Click Add Block, name it Practice and drag it to the left of the A end. Set Block Type to Cued Compound RT. Click + Add Trial Types and tick all ${word(TYPES.length)} ${TEMPLATE} trial types. Click Add. ${countsText('Practice')}, and Max repeat in a row to ${PRACTICE_MAX_REPEAT}. The panel reads ${trials.Practice} trials per session. Connect the A start to Practice, and Practice to the A end.`,
		shot: 'practice',
		do: async (h) => {
			await addBlock(h, 'Practice', 'Cued Compound RT', TYPES.map((t) => t.name));
			await countsAll(h, 'Practice');
			await h.type('Max repeat in a row', PRACTICE_MAX_REPEAT, config(h));
			await config(h).getByText(`${trials.Practice} trials per session`).waitFor();
			await connect(h, 'Repeat Section Start', 'Practice');
			await connect(h, 'Practice', 'Repeat Section End');
		},
	},
	{
		title: 'Repeat the practice until it is passed',
		text: `Click the A end. Set Repeat to Until a condition holds, Measure to Percent correct and Is to at least. In Value (percent, 0 to 100), type ${PASS_PERCENT}. In At most (passes), type ${PRACTICE_PASSES}. The practice now repeats until at least ${PASS_PERCENT}% of the targets get a press on their side in time (${PASS_COUNT} of ${PRACTICE_TRIALS}), and runs ${PRACTICE_PASSES} times at most.`,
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
		text: `Click Add Block, name it Main and drag it to the start of the third row. Set Block Type to Cued Compound RT and add all ${word(TYPES.length)} ${TEMPLATE} trial types. ${countsText('Main')}, and Max repeat in a row to ${MAIN_MAX_REPEAT}. The panel reads ${trials.Main} trials per session. Connect Ready to Main.`,
		shot: 'main',
		do: async (h) => {
			await addBlock(h, 'Main', 'Cued Compound RT', TYPES.map((t) => t.name));
			await countsAll(h, 'Main');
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
