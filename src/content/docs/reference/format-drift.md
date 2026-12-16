---
title: Format drift
description: How real MERIT config files differ from what the engine on main writes, and what that means for a builder and a player.
kind: reference
status: draft
sidebar: { order: 3 }
---

The config file carries no version number, and its shape has changed over time. This page compares the [schema](../config/task-file/), read from the Unity code on main (`7af4d43e`), with 20 real 2D config files: 17 shipped in the Unity repo (test fixtures and preview scenes) and the 3 templates the deployed builder serves from cog-task-dev. Measured 2026-12-16.

**What it means in practice.** The engine reads files with Unity's JsonUtility, which ignores keys it does not know and uses the default for keys that are missing. Only top-level and task-level field names are checked before loading (see the task file page), and every file here passes those checks. So an older file still loads, with newer features at their defaults; a field the engine dropped is ignored. The two exceptions below are the ones that actually lose data. A new builder should write every field main has, and should write a version field once the engine reads one.

## Two eras

**7 of the 20 files have no `references` block.** They predate the move of nodes, resources and templates to Unity's `[SerializeReference]`, and write those objects inline where main expects `{"rid": n}` pointers: `CompoundTask_9_48_AM` (two copies; one is the unit tests' "good" fixture), `CompoundTask_1_40_PM`, the three `IncompleteJson` fixtures and `TrialManagerUnitTests_2_56_PM`. Main cannot map inline data onto a `[SerializeReference]` field, so in these files the polymorphic objects are expected to come back empty. That has not been tested in the editor yet. Treat these files as a different format, not as older versions of this one.

The other 13 files (including all three deployed templates) use `references` and pass every reference check: every `rid` resolves, and every pointer lands on a class of the right family.

## Field changes

**Same name, different type (loses data).** `BehaviorMotionStan.m_fLambdaSlope` is a number in `TestCPCST_Task_12_39_PM` and a `Vector2` (`{x, y}`) on main. JsonUtility cannot read one as the other, so that value falls back to its default.

**Renamed by a typo fix (loses data).** The same file writes `m_fLamdaIntercept`; main has no field by that spelling, so the value is ignored.

**Fields main has that older files lack or only sometimes carry** (the engine uses the default when one is missing):

| Type | Field | Seen in |
|---|---|---|
| `BasicImage` | `m_imageWidth` | none of the 20 files |
| `BasicImage` | `m_imageHeight` | none of the 20 files |
| `BasicImage` | `m_fHeight` | none of the 20 files |
| `BasicImage` | `m_fWidth` | none of the 20 files |
| `BasicImage` | `m_bUseModifiedSprite` | none of the 20 files |
| `BasicImage` | `m_textContent` | none of the 20 files |
| `BasicImage` | `m_spriteModified` | none of the 20 files |
| `BehaviorFlutter` | `m_fDisappearTime` | none of the 20 files |
| `BehaviorMotionStan` | `m_bCalibrationState` | 1 of the 2 files that carry BehaviorMotionStan |
| `BehaviorMotionStan` | `m_v2InitialLambda` | 1 of the 2 files that carry BehaviorMotionStan |
| `BehaviorMotionStan` | `m_playerTransitAxis` | 1 of the 2 files that carry BehaviorMotionStan |
| `BehaviorMotionStan` | `m_AverageMaxLambda` | none of the 20 files |
| `BehaviorMotionStan` | `m_bHasBeenCalibrated` | none of the 20 files |
| `CompoundObjectRes` | `m_imageWidth` | none of the 20 files |
| `CompoundObjectRes` | `m_imageHeight` | none of the 20 files |
| `CompoundObjectRes` | `m_fHeight` | none of the 20 files |
| `CompoundObjectRes` | `m_fWidth` | none of the 20 files |
| `CompoundObjectRes` | `m_bUseModifiedSprite` | none of the 20 files |
| `CompoundObjectRes` | `m_textContent` | none of the 20 files |
| `CompoundObjectRes` | `m_spriteModified` | none of the 20 files |
| `ContinousTrialObjectBase` | `m_continuousController` | none of the 20 files |
| `ContinousTrialObjectBase` | `m_bEndTaskOnFail` | none of the 20 files |
| `ContinousTrialObjectBase` | `m_fITI` | none of the 20 files |
| `CriticalStimRes` | `m_imageWidth` | none of the 20 files |
| `CriticalStimRes` | `m_imageHeight` | none of the 20 files |
| `CriticalStimRes` | `m_fHeight` | none of the 20 files |
| `CriticalStimRes` | `m_fWidth` | none of the 20 files |
| `CriticalStimRes` | `m_bUseModifiedSprite` | none of the 20 files |
| `CriticalStimRes` | `m_textContent` | none of the 20 files |
| `CriticalStimRes` | `m_spriteModified` | none of the 20 files |
| `FixationRes` | `m_imageWidth` | none of the 20 files |
| `FixationRes` | `m_imageHeight` | none of the 20 files |
| `FixationRes` | `m_fHeight` | none of the 20 files |
| `FixationRes` | `m_fWidth` | none of the 20 files |
| `FixationRes` | `m_bUseModifiedSprite` | none of the 20 files |
| `FixationRes` | `m_textContent` | none of the 20 files |
| `FixationRes` | `m_spriteModified` | none of the 20 files |
| `InstructionsRes` | `m_imageWidth` | none of the 20 files |
| `InstructionsRes` | `m_imageHeight` | none of the 20 files |
| `InstructionsRes` | `m_fHeight` | none of the 20 files |
| `InstructionsRes` | `m_fWidth` | none of the 20 files |
| `InstructionsRes` | `m_bUseModifiedSprite` | none of the 20 files |
| `InstructionsRes` | `m_textContent` | none of the 20 files |
| `InstructionsRes` | `m_spriteModified` | none of the 20 files |
| `MERITSettings` | `m_orientation` | none of the 20 files |
| `MERITSettings` | `m_iExpectedFrameBuffer` | none of the 20 files |
| `MaskRes` | `m_imageWidth` | none of the 20 files |
| `MaskRes` | `m_imageHeight` | none of the 20 files |
| `MaskRes` | `m_fHeight` | none of the 20 files |
| `MaskRes` | `m_fWidth` | none of the 20 files |
| `MaskRes` | `m_bUseModifiedSprite` | none of the 20 files |
| `MaskRes` | `m_textContent` | none of the 20 files |
| `MaskRes` | `m_spriteModified` | none of the 20 files |
| `ResourceRoot` | `m_maskRes` | 12 of the 16 files that carry ResourceRoot |
| `ResourceRoot` | `m_baseImage` | 4 of the 16 files that carry ResourceRoot |
| `ResourceRoot` | `m_bBasicAudio` | none of the 20 files |
| `Task2d` | `m_listPaletteMap` | none of the 20 files |
| `Task2dBlockNode` | `m_bIsConnectedToLSL` | 5 of the 13 files that carry Task2dBlockNode |
| `Task2dBlockNode` | `m_sLSLConnectionID` | 5 of the 13 files that carry Task2dBlockNode |
| `Task2dBlockNode` | `m_fCorrectnessPercent` | 8 of the 13 files that carry Task2dBlockNode |
| `Task2dBlockNode` | `m_listTrialIndexList` | 6 of the 13 files that carry Task2dBlockNode |
| `TrialTemplateRoot` | `m_continousTemplate` | 6 of the 13 files that carry TrialTemplateRoot |

Every resource class gained the same seven fields (`m_imageWidth`, `m_imageHeight`, `m_fWidth`, `m_fHeight`, `m_bUseModifiedSprite`, `m_spriteModified`, `m_textContent`) after the newest of these files was written; they sit on the shared base classes `SingleResourceBase` and `CustomTextResource`.

**Fields older files carry that main no longer has** (ignored on load):

| Type | Field | Files |
|---|---|---|
| `BehaviorMotionStan` | `m_fLamdaIntercept` | 1 |
| `FixationRes` | `m_fThings` | 4 |

## Not yet compared

The old React builder's export (`src/utils/taskConverter.js` in merit-builder), which writes only the Input Manager part of a file. It will be added here as a fourth sample.
