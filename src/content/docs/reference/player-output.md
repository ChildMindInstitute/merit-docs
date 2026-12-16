---
title: Player output
description: The host messages, the results CSV and the stimulus timing of the Unity player, which a JavaScript player must match.
kind: reference
status: draft
sidebar: { order: 5 }
---

What the Unity player sends back to its host, what results it records, and how it times stimuli: the behaviour a JavaScript player has to match. Companion to [How the engine loads and plays a task](../engine/). Read from Unity-Cognitive-Task-Creator main `7af4d43e` on 2026-12-16; every claim cites the code. Not yet checked in the editor.

## 1. Host protocol

### 1.1 Unity -> React (`CommunitcationBridgeToReact.cs`)

`ToReactKeys` enum and its string map:
`Assets/Core/MERIT/SharedCore/Scripts/BaseUtilites/ReactNativeBridge/CommunitcationBridgeToReact.cs:11-21` (enum),
`:52-62` (`GetReactKeys` dictionary: Start->"UnityStarted", Error->"Error", Info->"Info", EndUnity->"EndUnity",
DataExport->"DataExport", Logging->"Logging", SaveExit->"SaveExit", SetOrientation->"SetOrientation").

Message classes, `Assets/Core/MERIT/SharedCore/Scripts/BaseUtilites/ReactNativeBridge/ToReact/UnityMessage.cs`:
- `UnityMessage(id, key)` — base, fields `m_sId`, `m_sKey` (:7-22).
- `UnityErrorMessage(id, key, error[, additionalInfo])` — adds `m_sError`, optional `m_sAdditionalInfo` (:24-42).
- `UnityMessageDataExport(id, key, List<string> dataExportPaths)` — field `m_listDataPaths`; `null` input becomes
  `["No Data"]` (:44-57).
- `UnityMessageGeneral(id, key, additionalInfo)` — field `m_sAdditionalInfo` (:59-68).

All are serialized with `JsonUtility.ToJson(message, true)` (pretty-printed), so the JSON keys are the literal
private field names (`m_sId`, `m_sKey`, `m_sError`, `m_sAdditionalInfo`, `m_listDataPaths`) —
`CommunitcationBridgeToReact.cs:320`.

Dispatch by platform, `SendEvent` (:314-357):
- **Android**: `AndroidJavaClass("com.azesmwayreactnativeunity.ReactNativeUnityViewManager").CallStatic("sendMessageToMobileApp", inputEvent)` (:324-331).
- **iOS**: `[DllImport("__Internal")] static extern void sendMessageToMobileApp(string message)` (:73-77, called :332-339).
- **WebGL**: `SendMessageToReact(msg)` (:283-295) wraps `[DllImport("__Internal")] static extern void SendToReact(string msg)` (:79-82) in a try/catch.
- **Editor / test**: no native call; instead `ReactSimulatorEvent?.Invoke(message)` (:69, :349-355), consumed by
  `ReactSimulator.cs` in `GeneralTaskLoader/UnityTests`.

So WebGL and mobile differ only in which native entry point carries the identical JSON string
(`SendToReact` vs `sendMessageToMobileApp`); the message shapes are platform-independent.

Per-key senders and exact payloads:

| Key | Sent by | Payload |
|---|---|---|
| `UnityStarted` | `SendReactStartMessage` (`CommunitcationBridgeToReact.cs:263-270`), from `LateStart` (:210-235) — on mobile after a 1 s wait, on Editor/WebGL on the next frame | `UnityMessage(id, key)` — no extra data |
| `Error` | `TaskLoaderAutomation.CallReactNativeLoadingError` (`.../Loading/TaskLoaderAutomation.cs:256-261`) on any config/validation/asset-loading failure (hardcodes the key string `"Error"`, not the dictionary lookup); also `CommunicationBridgeFromReact.CreateErrorMessage` (`CommunicationBridgeFromReact.cs:222-246`) when an inbound message's key is unrecognized or a required manager is missing | `UnityErrorMessage(id, key, error[, additionalInfo])` |
| `Info` | Only one caller in the whole tree: `TestingQuitUnity.TriggerFailure` (`BaseUtilites/Testing/TestingQuitUnity.cs:16-19`), a test-harness button | `UnityMessageGeneral(id, key, "Sending this before Unloading Event")` |
| `EndUnity` | `CommunicationBridgeFromReact.ResetMERITPlayer` (`CommunicationBridgeFromReact.cs:476-512`), called after a successful save (`TaskDataProccessing.cs:148`) or after `ResetFromError` (`TaskLoaderAutomation.cs:276-280`) | `UnityMessage(id, key)` — no extra data |
| `DataExport` | `TaskDataProccessing.EndUnity` (`Tasks/2d/Task2d/DataSaving/TaskDataProccessing.cs:119-149`) — the 2D result paths; also `SaveUnityLogging.SendLogPathToReact` (`SaveUnityLogging/SaveUnityLogging.cs:314-326`, log file path) and a commented-out duplicate in `SaveTaskData` (:365-390); `ErrorHandler.cs:39,50` on a crash path; `DataSorting.cs:146-147` (3D, which `TaskLoaderAutomation.cs:232-233` says is disabled) | `UnityMessageDataExport(id, key, List<string> paths)` |
| `Logging` | `SaveUnityLogging.StoreLogging`, one message per `Debug.Log/Warning/Error/Exception` while active (`SaveUnityLogging.cs:221-277`) | `UnityMessageGeneral(id, key, csvLine)` where `csvLine = LogCsvBuffer.FormatLine(Time.frameCount, Time.realtimeSinceStartupAsDouble, logString, logType.ToString(), stackTrace)` (:223) |
| `SaveExit` | **Nowhere.** Defined in the enum/dictionary (`CommunitcationBridgeToReact.cs:19,60`) but no code anywhere constructs a message with this key — dead/reserved. |
| `SetOrientation` | `MERIT2dTaskPlayer.ChangeOrientaionFromGlobalSettings` (`Tasks/2d/Task2d/TaskLoading/MERIT2dTaskPlayer.cs:222-248`), `BlockControllerCore` landscape lock (`.../BlockCode/Core/BlockControllerCore.cs:55-76`), `BlockControllerEnd.OnEnable` (`.../BlockCode/End/BlockControllerEnd.cs:45-68`), `ContinuousTrialObjectController.cs:164`, `ForceLandscapeView.cs:42`, `ExitUnityApplication.cs:81` — each only on **non-Android** platforms; Android sets `Screen.orientation` locally instead and sends nothing | `UnityMessageGeneral(id, key, "LandscapeLeft"\|"Portrait")` |

### 1.2 React -> Unity (`CommunicationBridgeFromReact.cs`, `ReactMessage.cs`)

`FromReactKey` enum/map: `CommunicationBridgeFromReact.cs:10-20` (enum), `:58-68` (string map: Start, LoadConfigFile,
LoadFromPath, ForceUnload, Message, Echo, Reset, DataExportReceived).

Entry point `ReceiveReactMessage(inputString)` (:145-163) first deserializes `CoreReactMessage{m_sId, m_sKey}`
(`ReactMessage.cs:8-24`) just to read the key and route; an unrecognized key replies with an `Error` message
("Key Is Incorrect") via `CreateErrorMessage` (:158-161, :222-246).

`ReactMessage` (`ReactMessage.cs:26-49`) extends `CoreReactMessage` with `m_sAdditionalInfo` (property `GetInfo`).
JSON keys for inbound messages are therefore `m_sId`, `m_sKey`, `m_sAdditionalInfo`.

| Key | Handler | Parses | Behavior |
|---|---|---|---|
| `Start` | `InvokeStartEvent` (:256-259) | nothing (`Debug.Log` only) | placeholder |
| `LoadConfigFile` | `InvokePassConfigDataEvent` (:295-309) | `ReactMessage` | `info` **is** the config text; forwarded as-is via `passConfigFile` event straight to the loader |
| `LoadFromPath` | `InvokeLoadFromPath` (:268-286) | `ReactMessage` | `info` is a file path; `File.ReadAllText(info)` is forwarded via `passConfigFile` |
| `ForceUnload` | `InvokeForceUnloadMessage` (:527-536) | nothing | `Application.Unload()` on device, `EditorApplication.ExitPlaymode()` in editor |
| `Message` | `InvokeMessageEvent` (:186-207) | `ReactMessage` | shows `info` via `UIManagerNotificationHandler.Notify`; sends an `Error` back if no notification manager exists |
| `Echo` | `InvokeEcho` (:318-336) | `ReactMessage` | replies with `UnityMessageGeneral(id, key, info)` — bounces the same triple back |
| `Reset` | `InvokeReset` (:349-361) | `CoreReactMessage` only (no `info` used) | full scene reload (`LoadScene`, :388-407); on success sends `UnityMessageGeneral(id, key, "Loaded Successfully")` from inside `LoadScene` (:400-406), and `ResetMERITPlayer` has a second, `#if UNITY_EDITOR \|\| DEVELOPMENT_BUILD`-only confirmation send (:497-509) |
| `DataExportReceived` | `TaskDataRecieved` (:80, :177) | nothing | sets `GetHasRecievedData = true` — meant to ack a `DataExport` message, but the retry loop that reads this flag (`TaskDataProccessing.DataSavingLoop`) returns immediately on an unconditional `yield break` at its top (`TaskDataProccessing.cs:162`), so **this ack is currently dead code** |

## 2. Results data (`Task2dDataCapture.cs`, `TaskDataProccessing.cs`, and what they call)

**File type**: plain-text CSV written with a **`.txt`** extension. Non-WebGL: `SaveDataToDevice.Save` writes via
`StreamWriter` (`BaseUtilites/SaveDataToDevice/SaveDataToDevice.cs:51-83`). WebGL: a JS extern `SaveData(fileName,
directoryName, content)` (`SaveDataToDevice.cs:28-49`), or the whole run is zipped via `ZipDataSender` instead
(`TaskDataProccessing.cs:195-238`, `ZippingMethod/ZipDataSender.cs`).

**File/folder naming**: folder `Task_2d_Data_Capture_{TaskName}_{DateTime.Now:"G"}` (`TaskDataProccessing.cs:204-213,
254-258`); per block `i`, two files: `"{blockName}Data"` (the CSV) and `"{blockName}Data_AdditionalData"` (free-text
metadata, `additionalInfo`) (:217-234, :262-283). All names have `':' '/' ',' ' '` replaced with `_` and doubled
`__` collapsed (`SaveDataToDevice.cs:54-63`). Each file's actual save name adds a second timestamp:
`"{fileName}_{DateTime.Now:G}"` (`TaskDataProccessing.cs:275-276,282-283`).

**Header row** (`Task2dDataCapture.SetUpHeaders`/`SetHeaders`/`SetNamesRe`, `DataSaving/Task2dDataCapture.cs:97-192`):
built once from the first trial's GameObjects. Column 1 is the literal `Repeat_Count,`. Then, for each trial-object
child at sibling index `i` in that trial, every `[OrderedDataAttribute]`-marked field on its
`TrialObjectDataCollection` contributes `"{DataSaveAttribute.Name}_{i},"` in `Order` order.

**Row writing**: `Task2dDataCapture.m_listDataBlocks` is one `DataBlocks{name, additionalInfo, trialData:List<DataTrials>}`
per block controller. `DataBlocks.RowFor(trialIndex) = m_iFirstRow + trialIndex` (:438); `SetData` appends each
trial object's compiled string into that row as results arrive (:202-242, :313-325). `MoveToNextTrial` (:401-408,
called once a trial finishes) invokes `DataBlocks.FinishRow()` (:455-459), which **prepends** `"{m_iPass},"` — this
is the `Repeat_Count` value — and opens a fresh blank row. A `RepeatNode` loop calls `Task2dDataCapture.TriggerRepeat`
-> `DataBlocks.StartPass()` (:355-363, :443-450), which advances `m_iFirstRow` and increments the pass counter without
touching earlier rows. (`UnitTests_RepeatRows.cs` is pure arithmetic over synthetic `DataBlocks`, not a real
rendered row, so no literal example CSV exists in the repo — **unclear from code** beyond the field list above.)

**Per-object columns, each row's compiled string** (`TrialObjectDataCollection.TriggerDataCompilation`,
`.../DataCollectionClasses/Root/TrialObjectDataCollection.cs:260-297`): reflects every `[OrderedData]` field on the
concrete subclass plus the base class's own 12 Present/RT diagnostic columns, Order 100-111
(`TrialObjectDataCollection.cs:28-39`: `PresentSource, OffSource, K, UnityFrames, PresentFrames, DurErrMs, FramesOk,
PresentFlags, RtSource, ResponseTimeRequest, RequestTime, HideReason`), each emitted as `"{value},"`. A trailing
`"\n"` is appended only for the object flagged `GetIsEndObject` (one per trial) (:292-293). Observed concrete
columns:
- `CritDataCollection` (response stimulus): `ObjectName_Crit(0), TimeOnset_Crit(2), TimeDuration_Crit(6),
  ResponseKey_Crit(7), ResponseCorrectness_Crit(8), ResponseTime_Crit(9)` (`DataCollectionClasses/CritDataCollection.cs:15-30`).
- `FixationDataCollection`: `ObjectName_Fix(0), TimeOnset_Fix(2), TimeDuration_Fix(6)` (`FixationDataCollection.cs:12-18`).
- `InstructionsDataCollection`: `ObjectName_Instruct(0), TimeOnset_Instruct(2), TimeDuration_Instruct(6)`
  (`InstructionsDataCollection.cs:15-21`).
- (`CompoundDataCollection.cs`, `MaskDataCollection.cs` exist with the same pattern but weren't opened line-by-line;
  listed for completeness, not cited in detail.)

A never-shown object writes `CompileNotShown()` (:250-254), setting `PresentSource/OffSource = "not_shown"` only
when `PresentTiming.Native` (device); on WebGL/Editor those columns are simply left blank. A field with
`skippedTrial==true && Order==1` would emit a `-100000` sentinel (:283-284), but **no field in the repo uses
`OrderedData(1)` and `skippedTrial` is never set anywhere** (grep-confirmed) — this branch is dead code today.

**Correctness / RT / timeout — computed in `CriticalStimTrialObject`, not the data-collection class**
(`.../Load_PlayingClasses/CriticalStimTrialObject.cs`):
- Responses arrive through the static multicast `TrialObjectControllerBase.InvokeButtonPress(response, time, frame)`
  (`TrialObjectControllerBase.cs:61, 538-541`); every trial object subscribes `m_actButtonPress += SetResponse` in
  `OnEnable` and unsubscribes in `OnDisable` (:162, :193) — so only the object(s) active at the moment of the press
  receive it. This is the mechanism behind the engine page's "response window is onset..onset+duration".
- **The CSV never records which key was pressed.** `ResponseKey_Crit` holds the *correct* key, copied from the resource by `CritDataCollection.SetResponse`; only the correctness and the response time say what the participant did.
- `SetResponse` (`CriticalStimTrialObject.cs:28-49`), first call only (`responseSet` guard): `m_sResponse =
  "Correct"` if `response == m_sResponseKey` (the resource's configured key) else `"Incorrect"`;
  `m_iAccuracy = 1` or `0` to match; `m_dResponseTime = recordedTime - m_dRequestTime`.
- If no response ever arrives before `OnDisable`, `m_sResponse` stays `"Null"` (set in `OnEnable`, :69) and
  `m_iAccuracy` stays `0` — **a timeout is recorded as `ResponseCorrectness = "Null"`, `ResponseTime = -1`, and
  counts as incorrect/0 for accuracy.**
- `OnDisable` (:74-91) always calls `ReportTrialAccuracy(m_iAccuracy, m_dResponseTime)`
  (`TrialObjectControllerBase.cs:217-234`): on iOS/Android (`PresentTiming.Native`) this is attached to the
  in-flight `PresentReport.Show` and judged later against the measured screen-flip time; **everywhere else
  (editor, WebGL) it fires the accuracy event immediately with the request-clock values** — i.e. never corrected by
  a measured present time.
- Clock: `Time.realtimeSinceStartupAsDouble` throughout — `m_dRequestTime` is set either in `OnEnable` or handed by
  `CheckOnset` at the exact `SetActive(true)` call (`TrialObjectControllerBase.cs:173, 478-479`); the response
  timestamp passed into `InvokeButtonPress` is on the same clock. `Time.frameCount` is also recorded
  (`ShowFrame`/`HideFrame` on `PresentReport.Show`) but only feeds the iOS/Android present-timing diagnostics (part 3).

## 3. Timing

Stimulus onset/duration are **time-based** everywhere except the iOS/Android presented-frame correction layer:

- `TrialObjectControllerBase.Initialize` (`.../Load_PlayingClasses/Base/TrialObjectControllerBase.cs:390-426`)
  converts the config's millisecond onset/duration into *both* a frame count (`m_iFrameDuration`, `m_iFrameOnset`,
  using `Application.targetFrameRate`, :416,420) *and* a float-seconds value (`m_fTimeDuration = duration/1000`,
  `m_fTimeOnset = onset/1000`, :422-424) — but **only the seconds values are read** by the actual show/hide logic.
- `CheckOnset(currentFrame, time, predictedTime, ...)` (:447-494): hides when
  `time >= m_fTimeOnset + m_fTimeDuration - m_dError` (:456), shows when `time >= m_fTimeOnset - m_dError` and the
  object is inactive (:470). `time` is `TrialController.m_dTrialTimer`, elapsed seconds since the trial's first
  frame, sampled once per Unity frame in `LateUpdate` (`Tasks/2d/Task2d/TaskLoading/Trial/TrialController.cs:51-77`,
  `:58,64`) — the Unity analogue of a `requestAnimationFrame` callback, i.e. once per rendered frame, not on a fixed
  tick.
- `m_dError` = **half a display refresh period**: `1 / hz / 2` where `hz` comes from
  `Screen.currentResolution.refreshRateRatio` (`TrialObjectControllerBase.cs:165-169, 393-397`) — recomputed every
  `OnEnable`/`Initialize`, not hardcoded to 60 Hz. This is the tolerance a JS player needs when deciding "has `now`
  reached this onset/offset instant yet".
- `MERITSettings.m_iFrameRate` ("Framerate (Hz)") is builder-editable but its setter explicitly logs
  `"Currently Not Implemented, FrameRate Value Stuck at 60..."` (`_Data/Settings/MERITSettings.cs:18-28`), and
  `TrialController.EnabledStart` unconditionally sets `Application.targetFrameRate = 60` at the start of every
  trial (`TrialController.cs:141`) — so **the configured frame rate has no effect on trial-object timing**; 60 fps
  is what actually runs. (`MERITSettingsManager.cs:39` does apply `GetFrameRate` to `Application.targetFrameRate`
  elsewhere in the app lifecycle, but `TrialController`'s hardcoded 60 wins for every trial.)
- `MERITSettings.m_iExpectedFrameBuffer` feeds `TrialController.m_dPredictedTimeOffset = .008 +
  expectedFrameBuffer/targetFrameRate` (`TrialController.cs:153`, mirrored in `TrialControllerContinuous.cs:256`),
  which becomes the `predictedTime` argument passed into every `CheckOnset` call (:156,74,212) — but
  `TrialObjectControllerBase.CheckOnset` (:447-494) and its override in `CriticalStimTrialObject` (:53-63) **never
  read the `predictedTime` parameter**. So as written today, `m_iExpectedFrameBuffer` is computed and threaded
  through but has **no effect** on when anything shows or hides. A JS player can ignore it.
- `TrialFrameClock` (`.../Load_PlayingClasses/Base/TrialFrameClock.cs`) — a frame-counted alternative clock — is
  compiled only for `(UNITY_ANDROID || UNITY_IOS) && !UNITY_EDITOR` (`Enabled`, :22-26) and even then only takes
  over (`Active`) once 30 consecutive frames have held within 5% of 60 fps (`CadenceOk`, :93-104); otherwise it
  falls back to the same live/real-time clock used everywhere else. `m_bFrameClock` and `m_iElapsedFrames` are set
  in `TrialController.EnabledStart`/`LateUpdate` (`TrialController.cs:33-35,61-64,151`), but **in Editor and WebGL
  `TrialFrameClock.Enabled` is `false`, so `m_dTrialTimer` is always the plain elapsed-seconds `m_dLiveTimer`**
  (`TrialController.cs:58,64`) — exactly the path CheckOnset consults above.
- The native presented-frame measurement stack (`PresentTiming.cs`, `PresentLedger.cs`, `PresentReport.cs`,
  `FrameRatePhases.cs`, the `MeritPresent`/`libmeritpresent.so` plugins) only runs on iOS/Android device builds;
  `PresentTiming.cs:23-24` states directly: *"In the editor and on WebGL, or with the MERIT_PRESENT_OFF scripting
  define, Tag() does nothing and no callback fires."* All of `TrialObjectDataCollection`'s Present* columns and
  `TrialObjectControllerBase.TagPresented`'s LSL markers are consequently inert on WebGL/editor.

**What a JS player must reproduce** (since it only has `requestAnimationFrame`): run an rAF loop; each callback
compute `elapsed = now - trialStartTime` in seconds (`performance.now()/1000` is the analogue of
`Time.realtimeSinceStartupAsDouble`); for each trial object (processed in onset order) show it once
`elapsed >= onsetS - halfRefresh` while hidden, hide it once `elapsed >= onsetS + durationS - halfRefresh`;
`halfRefresh = 1 / (2 * displayHz)` (use the browser's actual refresh rate if obtainable, else assume 60 Hz, i.e.
~0.00833 s) — the same half-refresh slack the engine itself uses, not a hardcoded different constant; always do the
duration math as if 60 fps is authoritative, since the engine never honors a different configured rate; take
response timestamps on that same clock, and only accept a response while the stimulus object is the currently
"shown" one (its onset..onset+duration window) — first accepted response per object wins, a string match against
the configured response key decides correctness, and no response by hide time is `"Null"`/timeout/not-correct. None
of the frame-counted clock, the native present-time correction, or the frame-rate tool need to be reproduced — they
never run on the platform (WebGL) the JS player is modeled after.

## 4. LSL (low priority — one paragraph)

`LSLNode` (`Tasks/2d/Task2d/TaskLoading/BlockCode/LSLNode/LSLNode.cs`) is a `BlockNode` the loader destroys at build
time (see the engine page); it has no runtime behavior itself — `GetConnectedBlocks`/`DeleteConnectedBlocks`/
`SetConnectedBlocks` all throw or log and return null (:18-37). The actual switch is
`Task2dBlockNode.m_bIsConnectedToLSL` / `GetLSLConnection` (`.../2d/Task2d/Nodes/Task2dBlockNode.cs:57-64`), a
per-block flag+ID. When set, each trial object's `LSLTrialObjectMono`
(`.../TrialObjectMono/LSL/Base/LSLTrialObjectMono.cs`) looks up that outlet via
`LSLOutletManager.FindLSLOutlet(id)` (:136-150) and streams markers: a configured "on" event at `OnEnable` and "off"
event at `OnDisable` (:50-62, :84-89, format `"{EventName},{Time.realtimeSinceStartup}"`), plus, from
`TrialObjectControllerBase.TagPresented` (`TrialObjectControllerBase.cs:274-327`), the
`Presented_On`/`Presented_Off`/`*_Dropped`/`Presented_Unavailable`/`Presented_Timing`/`Present_Session` diagnostic
markers described in part 3 (native-only present-time data). If no `LSLOutletManager` exists, the whole
`LSLTrialObjectMono` self-destroys (:139-143) and nothing is sent. None of this reaches the host-app JSON protocol
in part 1, so a JS player can ignore LSL entirely.

## 5 facts a JS player author most needs

1. **WebGL/editor timing is purely time-based, 60 fps, half-refresh tolerance.** `CheckOnset` compares real elapsed
   seconds (`Time.realtimeSinceStartupAsDouble`-equivalent) against onset/duration in seconds, with a tolerance of
   half a display refresh (`1/hz/2`). The configured `m_iFrameRate` and `m_iExpectedFrameBuffer` settings are both
   dead on this path (frame rate hardcoded to 60 at every trial start; `m_iExpectedFrameBuffer`'s `predictedTime`
   argument is never read by `CheckOnset`). Reproduce with an rAF loop, nothing else.
   (`TrialObjectControllerBase.cs:447-494,165-169`; `TrialController.cs:58,64,141,153-156`; `MERITSettings.cs:18-28`.)

2. **Correctness/RT/timeout logic lives in the stimulus controller, keyed on one request-time clock.** First
   response wins (string match vs. configured key = Correct/Incorrect; `m_sResponse` stays `"Null"` with
   accuracy 0 if nothing arrives before hide = timeout). RT = `responseTime - requestTime`, both on
   `Time.realtimeSinceStartupAsDouble`; never corrected by a measured screen-flip on WebGL/editor, so the JS player
   should just use its own high-resolution clock for both. (`CriticalStimTrialObject.cs:28-49,65-91`.)

3. **The exported file is a `.txt`-named CSV, two files per block** (`{block}Data`, `{block}Data_AdditionalData`),
   built by one header row (`Repeat_Count` + `"{ColumnName}_{objectIndex}"` per `[OrderedData]` field in each
   object's data-collection class) followed by one row per trial per repeat pass, with `Repeat_Count` prepended at
   `FinishRow`. No literal example row exists in the repo — the field list is the only ground truth.
   (`Task2dDataCapture.cs:97-192,401-459`; `CritDataCollection.cs:15-30` etc.)

4. **Host protocol is a flat JSON envelope either way** (`{m_sId, m_sKey, ...}`), always
   `JsonUtility.ToJson(..., true)`; WebGL and mobile differ only in the native call name
   (`SendToReact` vs `sendMessageToMobileApp`), not in message shape. Inbound `LoadConfigFile`/`LoadFromPath` carry
   the config text/path in `m_sAdditionalInfo`; `DataExport` out carries file paths in `m_listDataPaths`; `Reset`
   and `DataExportReceived` round-trips exist but the latter's retry-ack path is dead code today.
   (`CommunitcationBridgeToReact.cs:52-62,314-357`; `ToReact/UnityMessage.cs`; `CommunicationBridgeFromReact.cs:58-68,145-163`.)

5. **Nothing about present-time correction or LSL matters for a web player.** `PresentTiming.Tag()` — the whole
   native plugin, `PresentReport`/`FrameRatePhases` judging, and the `TrialFrameClock` frame-counted clock — is a
   documented no-op outside iOS/Android device builds (`PresentTiming.cs:23-24`), and LSL markers never reach the
   host JSON protocol at all. Build the player against the plain request-time path described in facts 1-2 and skip
   the rest.
