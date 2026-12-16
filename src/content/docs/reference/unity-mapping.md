---
title: Designer terms and Unity names
description: Which C# class and field each designer term is written as in a config file, and every polymorphic class string the engine can load.
kind: reference
status: draft
sidebar: { order: 2 }
---

Two lookup tables for anyone writing or reading a config file by hand or in code. Both are read from the Unity codebase (ChildMindInstitute/Unity-Cognitive-Task-Creator, main `7af4d43e`) and have not yet been reviewed by the MERIT developers. Field-level detail for every class is in the generated [config reference](../config/task-file/).

## Designer terms to Unity names

The terms are the terminology diagram's eleven entities plus the terms used only on the builder screens. **Where the code disagrees** is filled in only where the code's structure differs from the diagram's relation; those rows are open questions for the design, not errors in either.

| Designer term | Written in the config as | Where the code disagrees |
|---|---|---|
| Resource Set | `ResourceSet`, one entry of `Task2d.m_listResourceSets`. `getName` is its name, `m_resourceType` its type (all resources in a set share one type). | |
| Resources | One `ResourceRoot` per resource in `ResourceSet.m_listResourceSetRoots`. Each root holds a `{rid}` pointer per resource kind (`fixationRes`, `criticalRes`, `m_maskRes`, `instructionsRes`, `compoundRes`, `m_baseImage`, `m_bBasicAudio`); the live one is a `FixationRes`, `CriticalStimRes`, `MaskRes`, `InstructionsRes`, `CompoundObjectRes`, `BasicImage` or `BasicAudio` in `references`. | A root carries a slot for every kind and uses one; the diagram's single Resource is the one non-null slot. |
| Key Properties | The fields of a resource class that the builder shows as editable, marked `[NamedOrder]` in code: for example `m_sImageURL`, `m_sResponce` (response key, spelled that way), `m_sAudioURL`, `m_iLayer`. | |
| Study Variables | The per-resource defaults bundled inside some resources: `FixationRes.m_fixationVar` (a `FixationVar`), `CriticalStimRes.m_criticalStimVar` and `CompoundObjectRes.m_criticalStimVar` (a `CriticalStimVar`). | Medium confidence. In code these are the same classes as Trial Objects (below), carried on the resource as defaults, not a separate kind of variable. The 1:1 mapping from Key Properties is not a field-to-field link in the file. |
| Trial Template | The template kind: one of eight classes (designer names in the class table below) (`BasicRtTemplate`, `MaskedRtTemplate`, `CuedRTTemplate`, `ComplexRTCueMaskTemplate`, `CuedDualMaskTemplate`, `BasicCompundTemplate`, `InstructionsTemplate`, `ContiniousTemplate`), selected by the `TrialTemplates` enum. | Templates are fixed classes in code. A designer picks one and fills it; there is no user-defined template in the file. |
| Trial Template Objects | The trial-object fields a template class declares, in order: for `BasicRtTemplate`, `m_fixationVariables` then `m_criticalStimVariables`, with `TrialNodeMoveToNext` / `TrialNodeEndTrial` steps between them. | |
| Trial Object Properties | The fields of a trial-object class (`FixationVar`, `CriticalStimVar`, `MaskTrialObjectVar`, `CompoundObjectVar`, `InstructionsVar`): onset, duration, opacity, layer, the connected resource's name, response-key override. | |
| Trial Types | One `TrialTemplateRoot` in `TrialTemplateSet.m_listRoots`. The builder labels the length of that list "N trial types". | |
| Trial Objects | The trial-object instances inside one Trial Type's template. Each names its resource by **string**, `m_sConnectedResourceName`, matched against the resource's name at play time. | Agrees (one resource per trial object), but by name, not by id: renaming a resource silently breaks every trial object that used it. |
| Trial Type Group | `TrialTemplateSet`: a named group of Trial Types that all use one template kind, one entry of `Task2d.m_listTrialLibrary`. | |
| Conditions | No code counterpart; hypothetical (see [Condition](../../concepts/condition/)). | Mike ruled 2026-12-16 to follow the code: Trial Type Group is the current term, and Conditions is hypothetical. |
| Trials | `Task2dBlockNode.m_listTrialConfigHolders`: each entry names a trial template set and how many trials to play from it; the block's `m_sequencerSource` says whether trials come from this sequencer list or an uploaded CSV. | |
| Block | `Task2dBlockNode`, one node in the Block Sequencer graph. | |
| Block Sequencer | `Task2d.m_listBlocks`, a list of `{rid}` pointers to block-graph nodes (`StartNode`, `Task2dBlockNode`, `BranchNode`, `RepeatStartNode`/`RepeatEndNode`, `CheckNodeBase`, `LSLNode`, `EndNode`). Nodes link to each other by `{rid}` pointers, not by name. | |
| Input / Input Manager | `Task2d.m_basicInputManager` (`BasicInputManager`) and its button list. | |
| Response Key | Three places: the button's `BasicButtonObject.m_sResponseKey`; a response resource's `m_sResponce`; a trial object's `m_sResponseKeyOverride`. | |
| Slot | The button's `BasicButtonObject.m_iAssignedButton` (shown as "Slot n"). | Medium confidence. |
| Trial Template Type | The `TrialTemplates` enum value: on `TrialTemplateSet.m_trialTemplateEnum`, on `Task2dBlockNode.m_trialTemplateType`, and on each template's `m_trialTemplate`. | |
| Trial Sequence Source | `Task2dBlockNode.m_sequencerSource` (`Task2dSequencerSource`: Trial Sequencer or CSV Upload); CSV data in `m_bCSVOverride` and `m_listCSVTrialTemplateInfo`. | |
| Check | `CheckNodeBase` with a `CheckNodeOptions` subclass; only an audio check (`AudioCheckNode`, `m_fAudioThreshold`) exists. | |
| Branch | `BranchNode`, with its conditions in `NodeConditionalLogic`. | |
| LSL | `LSLNode`, and `Task2dBlockNode.m_bIsConnectedToLSL` / `m_sLSLConnectionID` linking a block to it. | |

Two more mismatches worth knowing: **Cue and Mask are the same class.** Both are `MaskTrialObjectVar`; only the field name tells them apart, and `CuedRTTemplate` names its cue `m_maskVar`. **Repeat loops pair by letter, not by pointer.** A `RepeatStartNode` and `RepeatEndNode` match by equal `RepeatNodePair` values, so two loops that share a letter bind to each other.

## Polymorphic class strings

Every object in a file's `references` block carries `{"class", "ns", "asm"}`. These are all the classes the engine can load there, found by listing every concrete subclass of each `[SerializeReference]` field's declared type on main, not only the ones the sample files use. A wrong string makes Unity drop the object without an error.

| Kind | class | ns | asm | Designer term |
|---|---|---|---|---|
| Block Sequencer layout | `GridObjectData` | `MERIT.SharedCore.BaseUtilities` | `MERIT.SharedCore.BaseUtilities` | Node position on the sequencer canvas (editor only; the player ignores it) |
| Block Sequencer node | `NodeConditionalLogic` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Branch or repeat condition |
| Trial Type | `TrialTemplateRoot` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Type |
| Behavior (continuous task) | `BehaviorAppear` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Appear |
| Behavior (continuous task) | `BehaviorCannotDraw` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Cannot Draw |
| Behavior (continuous task) | `BehaviorClick` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Click Effect |
| Behavior (continuous task) | `BehaviorColorShift` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Color Shift |
| Behavior (continuous task) | `BehaviorDisappear` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Disappear |
| Behavior (continuous task) | `BehaviorDrawPath` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Draw Path |
| Behavior (continuous task) | `BehaviorFlutter` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Flutter |
| Behavior (continuous task) | `BehaviorHealth` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Health |
| Behavior (continuous task) | `BehaviorImpactDamage` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Impact Damage |
| Behavior (continuous task) | `BehaviorMotionStan` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Motion Stan's System |
| Behavior (continuous task) | `BehaviorNPCLinearMotion` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | NPC Linear Motion |
| Behavior (continuous task) | `BehaviorPlayerClickMotion` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Click Motion |
| Behavior (continuous task) | `BehaviorPlayerMotionLinear` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` | Player Motion Linear |
| Block Sequencer node | `BranchNode` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` |  |
| Block Sequencer node | `CPCSTNode` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` |  |
| Block Sequencer node | `CheckNodeBase` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` |  |
| Block Sequencer node | `EndNode` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` |  |
| Block Sequencer node | `LSLNode` | `MERIT.SharedCore.Tasks.Task2D` | `MERIT.SharedCore.Tasks` |  |
| Block Sequencer node | `RepeatEndNode` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` |  |
| Block Sequencer node | `RepeatStartNode` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` |  |
| Block Sequencer node | `StartNode` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` |  |
| Block Sequencer node | `Task2dBlockNode` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` |  |
| Check option | `AudioCheckNode` | `MERIT.SharedCore.TaskComponents` | `MERIT.SharedCore.TaskComponents` |  |
| Resource | `BasicAudio` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Basic Audio |
| Resource | `BasicImage` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Basic Image |
| Resource | `CompoundObjectRes` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Compound Stimulus Object |
| Resource | `CriticalStimRes` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Critical Stimulus |
| Resource | `FixationRes` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Fixation |
| Resource | `InstructionsRes` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Instructions |
| Resource | `MaskRes` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Mask |
| Trial Template | `BasicCompundTemplate` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Template: Fixation + Compound Critical Stimulus |
| Trial Template | `BasicRtTemplate` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Template: Fixation + Critical Stimulus |
| Trial Template | `ComplexRTCueMaskTemplate` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Template: Fixation + Cue + Compound Critical Stim + Mask |
| Trial Template | `ContiniousTemplate` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Template: Continuous |
| Trial Template | `CuedDualMaskTemplate` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Template: Fixation + Cue + Compound Critical Stim + Mask + Mask |
| Trial Template | `CuedRTTemplate` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Template: Fixation + Cue + Compound Critical Stimulus |
| Trial Template | `InstructionsTemplate` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Template: Instructions |
| Trial Template | `MaskedRtTemplate` | `MERIT.SharedCore.TaskComponents.Task2D` | `MERIT.SharedCore.TaskComponents` | Trial Template: Fixation + Compound Critical Stimulus + Mask |
