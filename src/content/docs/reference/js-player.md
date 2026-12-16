---
title: "The JS player: limits and unmeasured behaviours"
description: Where the JavaScript player (merit-js packages/merit-player) departs from the Unity engine, the limits it sets on hostile files, and the engine behaviours nobody has measured yet.
kind: reference
status: draft
sidebar: { order: 6 }
---

The JavaScript player in [merit-js](https://github.com/ChildMindInstitute/merit-js) (`packages/merit-player`) plays a MERIT file the way [the engine does](../engine/), and writes the [same results](../player-output/). This page lists where it knowingly differs, the limits it puts on a file it cannot trust, and the engine behaviours it guesses at because nobody has measured them. Each line names its source, either a symbol in `packages/merit-player` or a test.

## Mirrors of the engine, kept on purpose

- **Header line.** A file plays with or without the `New Task Data` line, and with several records, exactly as the engine splits them (`splitRecords`). A file with no record at all is refused by name.
- **The two raw-text checks** run before parsing, as the engine runs them (`rawTextChecks`, after `TaskLoaderAutomation.cs:155-169`). The first check: every top-level field name must appear in the text. The second: the task type is read as the digits between `m_taskTypeCurrent` and the next comma. A file the engine would refuse here is refused, with the field named.
- **The last trial order is never picked.** The engine picks a block's order with `Random.Range(0, count - 1)` on integers, whose upper bound is exclusive. The player does the same, so both engines agree on one file. `MIRROR_RANDOM_RANGE_BUG` in `build.ts` turns it off once the Unity fix ships.

## Additions over Unity

- **Keyboard.** Unity takes responses from the on-screen buttons only. The player also accepts the digits 1 to 8 for slots 1 to 8, and a key equal to a button's response key (`createDomRenderer`, `onKey`).

## Behaviours nobody has measured in Unity

Both cases are on Mike's Unity run (step list on the Mac, `UNITY-STEPS.md` steps 9 and 10, each with a ready-made probe file). Until then the player's issue says the engine behaviour is unmeasured, and it claims no engine verdict.
- **A null where a number belongs** (what JSON makes of an emptied number). The player plays it as the field's default, 0, and names it as non-blocking: `toIssues`.
- **A `references` entry whose class is not in the schema.** The player names it as non-blocking and plays the entry as found. The wording lands with merit-js #4; before it, the label claimed `drops-silently`.

## Limits on a file the player cannot trust

The [/play/](../../play/) page loads any file a visitor picks or links. So load and build never throw, whatever the text: a file is either refused with named reasons or played.
- **Refusals.** A file the engine would refuse is not played. The page lists the blocking reasons, the first 20 and then a count, with no stage drawn (`demo/main.ts`, `refuse`). Issues are capped at 1000 per record; the summary entry keeps the strongest verdict among those dropped (`capIssues`).
- **Timeouts.** A URL that does not answer within 15 s is reported, and so is an HTTP error (`FETCH_TIMEOUT_MS`). An image that does not load within 10 s is given up. The task plays on, and the miss is listed under the status (`IMAGE_TIMEOUT_MS`, `onIssue`).
- **Rich-text depth.** Tags nest at most 100 deep as page elements (`RICH_TEXT_DEPTH_MAX`). Text inside deeper tags is drawn without their styles, and the renderer says so once. No real stimulus comes near this.
- **Rich-text length.** One text field is read for at most 1000 tags (`RICH_TEXT_TAGS_MAX`). From the next tag on, the rest of the field is drawn as plain text: the supported tags are dropped, any other tag stays as written, and the renderer names the character where the plain text starts, once. Parse cost grows with the tag count, and a field of a million tags took over a second before the cap. The test is `test/hostile-input.test.ts` ("a field is parsed for 1000 tags"). It landed with merit-js #5 (0268e3f).
- **Large files.** A record over 1 MB lists only its first schema error; validity is decided all the same. Long lists are listed to their first 200 items (`FULL_ERRORS_MAX`, `LIST_ERRORS_MAX`).
- **The guard.** A seeded structural mutation test (`test/structure-fuzz.test.ts`, seed 20261216) runs 300 cases in the suite, and more with `FUZZ_N`. It asserts no throw, no backstop issue, a named reason on every refusal, and under 1 s of CPU and 5 s of wall time per case. At 2000 cases its corpus is the 24 fixtures plus two 50 MB inputs. `FUZZ_N` must be a whole number from 1 to 100000 and `FUZZ_SEED` one from 0 to 2^32 - 1, or the test file stops at load naming the variable (`wholeNumberEnv`); unset, they are 300 and 20261216. Before the hardening it found 15 throws and a 20.8 s case. Now it finds none, and the worst case is under 0.5 s.
