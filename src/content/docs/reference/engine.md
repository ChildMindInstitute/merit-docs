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
- Trials in a block play in order by index (`BlockControllerCore.MoveToNextTrial`, `BlockControllerCore.cs:146-162`);
  after the last one the block follows its edge.
- Within a trial, trial objects run on one timeline in milliseconds. Each object's `m_fOnset` is the running sum of the
  previous objects' onset + duration, recomputed by the builder (`TrialObjectValidations.cs:129-221`); the first object
  (fixation or instructions) has onset 0. The response window of a stimulus is its own onset..onset+duration; a
  `m_sResponseKeyOverride` replaces the resource's response key for that object.
- A trial object finds its resource by **name** (`m_sConnectedResourceName` equals `ResourceSet.getName`, e.g.
  `BasicRtTemplate.cs:160`).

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
| Unknown key | Ignored |
| Same name, different type (e.g. number where main has `Vector2`) | Value lost, default used |
| Resource renamed without updating `m_sConnectedResourceName` | Trial object has no resource at play time (behaviour not yet read) |
| `New Task Data` inside any text | File splits in the wrong place |
| A block's trial config holder points at a copy of a template, not the library's own rid | Plays, but the next template delete in the Unity editor strips the holder: `Task2dValidations.DeleteTrialTemplate` matches by object identity (`Task2dValidations.cs:373-416`) |
| `m_sSetName` on a holder is not the Trial Type Group's name | Plays (the player never reads it), but renaming the group in the Unity editor no longer updates the holder (`Task2dValidations.RenameTrialTemplateSet`, `Task2dValidations.cs:171-190`) |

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
