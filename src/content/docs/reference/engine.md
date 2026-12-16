---
title: How the engine loads and plays a task
description: The path a config takes through the Unity engine, from the host handing it over to the last trial, and what breaks when a field is wrong.
kind: reference
status: draft
sidebar: { order: 4 }
---

Read from Unity-Cognitive-Task-Creator main `7af4d43e` on 2026-12-16. **Nothing on this page has been run in the Unity editor yet**; every claim cites the code it was read from, and the test plan at the end is how it gets checked. The file format itself is on the [task file](../config/task-file/) page; what the player hands back is on [Player output](../player-output/).

## 1. How a config reaches the engine

| Path | Entry | What arrives |
|---|---|---|
| React Native host (Curious app) | `CommunicationBridgeFromReact.InvokePassConfigDataEvent` (message key `LoadConfigFile`) | The config text inside a `ReactMessage` (`GetInfo`) |
| React Native host, by file | `CommunicationBridgeFromReact.InvokeLoadFromPath` | A path; the bridge reads it with `File.ReadAllText` |
| Unity builder, open file | `LoadFromDevice.cs:89` (file dialog, `.txt` only) then `ImportJsonTask.cs:70` | File text |
| Web loader | `LoadCogTaskFromWeb.cs:86` | Text fetched from a URL |
| Player test harness | `ReactSimulator.cs:319` | A TextAsset from `Resources/` |

All paths end in `GameManagerPlayer` (player) or `GameManager2dEditor` (builder preview) holding the raw string.

## 2. Gate: two checks on the raw text (React Native path)

`TaskLoaderAutomation.cs:155-169` runs these before anything is parsed; a failure sets `GetConfigError` and stops the load.

1. `ConfigDataValidations.ValidationCheck`: the text must **contain** the name of every serialized `ConfigData` field
   (substring test, so whitespace and order do not matter). Failure message names the missing field and says the file
   "was probably Manually Modified".
2. `TaskDataValidations.ValidationCheck`:
   - reads the task type as the digits between the first `m_taskTypeCurrent` and the next `,`. **If `m_taskTypeCurrent`
     is the last key of its object there is no comma, `IndexOf` returns -1 and `Substring` throws.** Unity writes it
     third, so its own files are safe; a hand-rolled serializer must keep that.
   - cuts the section from the task's field name (`m_task2d`) to the next other task's field name
     (`m_nvldRotorTask`, `m_vmiTrainsTask`), or to the end of the text.
   - requires every `[SerializeField]` field name of `Task2d` plus every serialized field of the `Task` base class in
     that section; `m_listPaletteMap` is exempt. `[SerializeReference]` fields (`m_listBlocks`) are not checked.

Nothing below that level is checked. A missing nested field takes its C# default.

## 3. Parse

`GameManagerPlayer.SetJsonArr` (GameManagerPlayer.cs ~262): split on `"New Task Data\n"`, test-parse record 0 with
`JsonUtility.FromJson<ConfigData>`; on any exception split again on `"New Task Data"` (covers CRLF). Then
`LoadConfigData` parses every record. Headerless files load (the split yields one record). **Hazard:** the split and the
`Replace` in the other loaders match the phrase anywhere, so `New Task Data` inside a text field corrupts the file.

JsonUtility specifics that matter to a builder: keys are field names (`m_` prefixes, original typos such as
`m_sResponce`, `ContiniousTemplate`, `BasicCompundTemplate`); enums are integers; unknown keys are ignored; Unity asset
fields (`m_Sprite`, `m_audioClip`) are `{"instanceID": n}` and carry nothing; a null custom-class field is written as a
default-constructed object, never `null`; polymorphic objects go through `references` (version 2) and need the exact
`class`/`ns`/`asm` strings or Unity drops them silently.

## 4. Build phase (before the first trial)

- Entry: `MERIT2dTaskPlayer.cs:279` calls `MERIT2dLoadTrials.Create2dCogTask(m_task2d.GetBlockList, ...)`
  (`MERIT2dLoadTrials.cs:62`).
- Blocks are instantiated **in list order** (`m_listBlocks` index 0..n-1), not by following edges: one GameObject and
  one controller per node, picked by class name (`MERIT2dLoadTrials.cs:76-186`): `BlockControllerCore` for
  `Task2dBlockNode`, Start/End/RepeatStart/RepeatEnd/Branch controllers, `LoadCheckNode.CreateCheckNode` for checks.
  `LSLNode` gets its controller destroyed at once: LSL nodes are not part of the playable graph.
- `ContiniousTemplate` blocks are special-cased (`MERIT2dLoadTrials.cs:109-127`).
- Inside each `Task2dBlockNode`, one `TrialController` per trial is created as a child, from either the sequencer list
  (`m_listTrialConfigHolders` / `m_listTrialIndexList`) or the CSV upload (`m_listCSVTrialTemplateInfo`), chosen by
  `m_sequencerSource` (`MERIT2dLoadTrials.cs:188-366`).
- Media: `TaskLoaderPlay2dTask.cs:70-77` walks every resource and calls `Download()`. Images: `SingleResourceBase.cs:355-423`
  rewrites `github.com/.../blob/...` to `raw.githubusercontent.com/.../refs/heads/...`, strips `?raw=true`, fetches with
  `UnityWebRequest`, builds a Sprite. Audio: same rewrite, byte-sniffs WAV / MP3 / AAC, falls back to an NLayer MP3
  decoder (`CompoundObjectRes.cs:260-535`). **A JS player must do the same URL rewrite.**
- Text colour: a text resource draws its text in `m_textContent.m_fontColorHex`, parsed with
  `ColorUtility.TryParseHtmlString`; a value that does not parse, **including the empty string**, falls back to **white**
  (`RichTextContentData.cs:159-166`). Black is the default only when the file has no `m_textContent` object at all
  (`CustomTextResource.cs:83-87`). A text resource with no image draws on a 512 x 512 blank sprite that is solid white
  (`SingleResourceBase.cs:301-311`), so an empty colour gives white text on white: the file passes every check and the
  text is invisible. A builder should always write a colour.

## 5. Play phase

- Graph walk: `BlockControllerBase2d.MoveToNextBlock(index)` (`BlockControllerBase2d.cs:126-196`) follows the current
  node's own pointer (`GetConnectedBlocks[index]`) and finds the controller holding that exact node object. Edges in the
  file are `{rid}` pointers; nothing is linked by name or index.
- `BranchNode`: edge 0 if its `NodeConditionalLogic` holds against the **previous** block's accuracy or speed, edge 1
  otherwise (`BlockControllerBranch.cs:45-110`).
- `CheckNodeBase` (audio): a gate that holds the flow behind a prompt until the device audio check passes
  (`BlockControllerCheckAudio.cs:70-97`).
- Repeat: `RepeatEndNode` loops back to the `RepeatStartNode` with the **same `RepeatNodePair` letter**, found by scanning
  all controllers (`BlockControllerRepeatEnd.cs:95-109`), not by pointer. Two loops sharing a letter bind to each other.
- **A repeat end tests its count before its mode.** `MoveToNextBlock` runs `CheckBasicRepeat` first in both modes
  (`BlockControllerRepeatEnd.cs:75-117`): it adds one to the end's counter, and once the counter reaches `m_iRepeatCount`
  the flow leaves by the end's edge. Only below the count does a Basic repeat loop back, or a Complex repeat test its
  condition (pass leaves, fail loops). So for a Complex repeat the count is a **ceiling on passes**, not a target, and
  `m_iRepeatCount` defaults to 1 (`RepeatEndNode.cs:30`): a Complex repeat at the default leaves after one pass whatever
  its condition says. A builder should write the count explicitly for both modes.
- **A file holds percent correctness on two scales.** A block's accuracy is the mean of its response reports, a fraction,
  multiplied by 100 at the end of the block (`BlockControllerCore.CalculateAccuracy`, `BlockControllerCore.cs:104-116`,
  the x100 at `:115`). A Branch or Complex repeat on PercentCorrectness compares its `m_fComparisionValue` **as stored**
  against that percent (`BlockControllerRepeatEnd.cs:171-173`, checks `:186-210`; `BlockControllerBranch.cs:98-100`,
  checks `:113-127`), so the comparison value is **0 to 100**: 75 means 75% correct, and 0.75 passes at any accuracy
  above 0.75%. Unity's editor bounds it 0 to 101 inclusive (`NodeInspectorRepeatEnd.cs:30-34`,
  `NodeInspectorBranch.cs:33-37`) and does not warn on a value of 1 or less. The core node's `m_fCorrectnessPercent` is
  stored as a **fraction, 0 to 1** (`Task2dBlockNode.cs:82`, default 0.5); Unity's inspector shows it x100 and stores
  the typed value /100 (`NodeInspectorCoreNode.cs:217-241`). It is compared with the fraction **before** the x100
  (`BlockControllerCore.cs:112`) and only sets the block's speed to -1. One check mixes the two scales: a Branch on
  AverageReactionTime first sends the flow to its bottom edge when accuracy is below `m_fCorrectnessPercent`
  (`BlockControllerBranch.cs:47-53`), which compares a percent with a fraction and so fires only at 0% correct. The
  [JS player](../js-player/) does the same (`play.ts`: `blockStats`, `conditionVars`). Read from the code, not measured
  in Unity.
- Trials in a block: the order is written into the block's `m_listTrialIndexList` (each entry a list of indexes into
  `m_listTrialConfigHolders`), and the loader plays one entry (`MERIT2dLoadTrials.LoadFromIndex`). With no index list it
  plays the block's CSV sets (`m_trialTemplateSet`), and with neither it plays **no trials** and logs "Your Task Has No
  Trials": a holder's `m_iCount` generates nothing by itself. With several lists it picks one with
  `UnityEngine.Random.Range(0, Count - 1)` on integers, whose upper bound is exclusive, so **the last list is never
  chosen** (a reported Unity bug). Trials then play in order; after the last one the block follows its edge.
- Within a trial, trial objects run on one timeline in milliseconds, and **they may overlap**: a fixation at 0 + 1000
  with the critical stimulus at 300 is a real deployed template. The builder only requires each onset to be at most the
  timeline's end so far plus `OnsetBlank` (1000 ms, `TrialObjectVariables.cs:129`), pushes the End Trial node out to the
  end, and sets onsets to running sums only as the default when a trial type is regenerated
  (`TrialObjectValidations.cs`, around lines 95 to 221). The engine plays the stored values without re-checking them.
  The first object (fixation or instructions) has onset 0.
- Onsets and durations are snapped to whole frames at 60 Hz (16.667 ms) by the **editor**, when a value is typed
  (`TrialObjectVariables.cs:205-208` onset, `:247-250` duration, rounding to the nearest frame). A file written by
  another tool carries whatever values it holds. The [Trial Builder](../../builder/trial-builder/) snaps the same way.
- **How a trial ends.** In every template except Instructions, the End Trial node is not in the frame loop
  (`TrialController.EnabledStart` registers all objects but the last), and the trial ends the moment the critical or
  compound stimulus **hides** (its end action is `MoveToNextTrial`, `TrialController.cs:127,131`). So a trial object timed
  to start after that stimulus ends never plays. In an Instructions trial the End Trial node ends the trial at its onset.
- **Responses.** A button press goes to every visible response object first, then to the skip check
  (`LoadButtonHorizontalLayout.cs:55-56`). The first press scores Correct or Incorrect against the expected key, with the
  response time measured from the show request; no press by hide time scores `Null`. The press ends the trial only if a
  visible object's `m_durationStyle` is Self-Paced (0) (`TrialObjectControllerBase.ForceMove`). The expected key is the
  resource's response key; `m_sResponseKeyOverride` replaces it for a **compound** stimulus only
  (`CompoundTrialObject.cs:158`): a plain critical stimulus ignores the override.
- **No press, and no-go trials.** A critical or compound stimulus starts each show at `Null` with accuracy 0 and response
  time -1, and only the press handler changes that (`CriticalStimTrialObject.cs:8-9,28-47`, reset at `:65-69`;
  `CompoundTrialObject.cs:22,51,175-178`). With no press by hide time the row is written as `Null` and the object reports
  accuracy 0 (`CriticalStimTrialObject.cs:76-89`, `TrialObjectControllerBase.ReportTrialAccuracy`). The block averages
  every report, pressed or not (`BlockControllerCore.cs:98-110`). So **the engine has no correct-rejection scoring**:
  a correctly withheld no-go trial lowers the block's accuracy, and any branch or repeat on accuracy reads it as a miss.
  The response key is compared only inside the press handler, so no resource key (`Null`, empty, or the compound
  default `Empty`) makes a no-press score Correct. A press on a no-go stimulus scores Incorrect unless the pressed button's
  key equals the resource's key. Unity writes a button with no key as `Null`, so a no-go resource keyed `Null` next to such
  a button would score that press Correct (read from the code, not measured). A no-go resource should carry a key no
  button sends. Correct rejections exist only in the CSV: on a no-go trial `ResponseCorrectness_*` is `Null` (withheld)
  or `Incorrect` (pressed), and the object name tells go from no-go. Score a Go/No-Go task from the CSV by trial type,
  not from the block percentage, and do not branch or repeat on accuracy in one. The [JS player](../js-player/) does the
  same (`play.ts`: `Null` at the start, Correct or Incorrect only on a press, block accuracy over every shown response
  object). A flag that makes no response the correct answer would be a Unity change, and it waits on Mike's decision.
- **Late frames shift later objects.** When an object shows late, every later object's onset moves by the same lateness
  (`TrialController.UpdateIndex`, `TrialObjectControllerBase.SetUpdatedIndex`), so durations are kept and gaps are not.
- A trial object finds its resource by **name and type**: the first resource whose `m_sName` equals the object's
  `m_sConnectedResourceName` and whose type is the one the object asks for (`MERIT2dLoadTrials.LoadFromIndex`).

### Resource set types

A resource set holds one type, from the `ResourceSetType` enum (`ResourceSetUtilites.cs:6-16`). The 2D editor's set-type list offers
all seven (`SetResourceDropdown.cs:34-40`). Each `ResourceRoot` entry fills the one slot whose class reports that type; the editor
finds the slot by reflection (`ResourceRoot.CreateNewSet`).

| Value | Set type | Resource class | `ResourceRoot` slot | Fields beyond the shared ones |
|---|---|---|---|---|
| 0 | Instructions | `InstructionsRes` | `instructionsRes` | `m_sImageURL` |
| 1 | Fixation | `FixationRes` | `fixationRes` | `m_sImageURL`, `m_fixationVar` |
| 2 | Critical Stimulus | `CriticalStimRes` | `criticalRes` | `m_sImageURL`, `m_sResponce` (response key), `m_criticalStimVar` |
| 3 | Compound Stimulus Object | `CompoundObjectRes` | `compoundRes` | `m_sImageURL`, `m_sResponce` (default `"Empty"`), `m_sAudioURL`, `m_criticalStimVar` |
| 4 | Mask | `MaskRes` | `m_maskRes` | `m_sImageURL`, `m_iLayer` (default 0), `m_sAudioURL` |
| 5 | Basic Image | `BasicImage` | `m_baseImage` | `m_sImageURL` |
| 6 | Basic Audio | `BasicAudio` | `m_bBasicAudio` | `m_sAudioURL`, `m_sImageURL` (no text overlay) |

Every class also carries `m_type`, its own enum value. Types 5 and 6 are used only by Continuous trial objects, not by any
reaction-time template.

- **There is no Cue set type.** A cue is a `MaskTrialObjectVar`, the same class as a mask (`MaskTrialObjectVar.cs:10,18`). Its
  resource picker takes Mask sets only (`MaskTrialObjectVar.cs:218`), and it asks for type Mask (`:232`). The loader matches name
  and type (`MERIT2dLoadTrials.cs:236-237`), so a cue whose resource sits in any other set type finds nothing. Cue and mask differ
  only by the template field that holds them.
- **The compound templates and their object order** (the template's field order):

| Template | Class | Objects in order |
|---|---|---|
| Basic Compound | `BasicCompundTemplate` | Fixation, Compound |
| Cued Compound RT | `CuedRTTemplate` | Fixation, Cue (held as `m_maskVar`), Compound |
| Masked Compound RT | `MaskedRtTemplate` | Fixation, Compound, Mask |
| Complex Compound RT | `ComplexRTCueMaskTemplate` | Fixation, Cue (`m_cueVar`), Compound, Mask (`m_maskVar`) |
| Cue Dual Mask RT | `CuedDualMaskTemplate` | Fixation, Cue, Compound, Mask, Mask 2 (`m_maskVar2`) |

  Because a trial ends when the compound stimulus hides (above), a mask timed to start after the compound hides never plays.
- **Complex Compound RT and Cue Dual Mask RT are playable by the code; no Unity run has played one yet.** Their `CreateTrials`
  throws `NotImplementedException` (line 16 in each), but that method only builds preview objects for the old editor preview
  (`Preview/Scripts/Old/SingleBlockPreview/LoadTaskSingleBlockPreview.cs:77`). The editor makes their trial types with
  `GetNewTrialTemplate`, implemented in both (`ComplexRTCueMaskTemplate.cs:58`, `CuedDualMaskTemplate.cs:60`), and the engine plays
  any template's trials from the file's trial objects (`MERIT2dLoadTrials.cs:219`).

Results, the host protocol and frame timing are on [Player output](../player-output/).

## 6. What breaks on a missing or wrong field

| Fault | Effect |
|---|---|
| Top-level field name absent from the text | Rejected by `ConfigDataValidations` (React Native path) |
| `Task2d` / `Task` `[SerializeField]` name absent from the `m_task2d` section | Rejected by `TaskDataValidations` (except `m_listPaletteMap`) |
| `m_taskTypeCurrent` last in its object | Exception in `TaskDataValidations` |
| Wrong `class`/`ns`/`asm` on a `references` entry | Object dropped silently; the pointer reads as null |
| `{rid}` with no `references` entry | Read as null |
| Nested field missing | C# default |
| A block with no `m_listTrialIndexList` and no CSV set | Block plays no trials |
| Unknown key | Ignored |
| Same name, different type (e.g. number where main has `Vector2`) | Value lost, default used |
| Resource renamed without updating `m_sConnectedResourceName` | Trial object has no resource at play time (behaviour not yet read) |
| `New Task Data` inside any text | File splits in the wrong place |
| A block's trial config holder points at a copy of a template, not the library's own rid | Plays, but the next template delete in the Unity editor strips the holder: `Task2dValidations.DeleteTrialTemplate` matches by object identity (`Task2dValidations.cs:373-416`) |
| `m_sSetName` on a holder is not the Trial Type Group's name | Plays (the player never reads it), but renaming the group in the Unity editor no longer updates the holder (`Task2dValidations.RenameTrialTemplateSet`, `Task2dValidations.cs:171-190`) |
| A Mask resource's `m_iLayer`, any value | No effect at play: nothing reads it (`MaskRes.GetLayer` has no caller). The draw order is the **trial object's** `m_iLayer`, used raw as the canvas `sortingOrder` with no clamp (`TrialObjectControllerBase.cs:404`) |
| A layer outside 0 to 10, on a Mask resource or a trial object | Loads and plays: the 0 to 10 bound is the editor's input check only (`MaskRes.cs:55-71`; `TrialObjectVariables.cs:131,300-317`), never applied when a file is loaded. A trial object's out-of-range layer is used as given |

## 7. Testing builder output in Unity (Mac, editor 6000.3.8f1 installed; project pins 6000.3.13f1)

Needs the repo on the Mac (it cannot clone over ssh today; copy from the VM or Mike adds the Mac key) and an editor
session Mike can see, since the editor is a GUI app.

1. **First, the untested question (UNTESTED until someone does this):** open one pre-`references` fixture (`Assets/Core/MERIT/Editors/2dEditor/UnitTests/
   Editor/Resources/Preview/GoodJson/CompoundTask_9_48_AM.txt`) in the 2D builder at main and see whether blocks,
   resources and trial types come back. Settles whether 7 of the 20 sample files are a living format.
2. Load the deployed template `MobiTesting-10mins` (the walked example) in the builder, re-save it: the output is
   main's shape and becomes the reproduced example config.
3. Load builder output the same way, then play it in the player scene; the React Native path can be simulated with
   `ReactSimulator` (GeneralTaskLoader/UnityTests).
4. Run the existing EditMode tests that consume fixtures (`Editors/2dEditor/UnitTests`, `GeneralTaskLoader/UnityTests`)
   as a regression baseline before trusting anything else.
5. A text resource written by the React builder with `m_bUseModifiedSprite: true` and a non-empty
   `m_textContent.m_richText`: play it and confirm the text renders over the image, both before and after the image download
   completes. Then the same resource with `m_bUseModifiedSprite: false`: the text should NOT show (code says plain image).
6. Before a builder file goes in, run `schema/tools/validate.py` on it; it catches what the editor would drop silently.
