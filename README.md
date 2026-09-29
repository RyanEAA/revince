# Revince

Revince is a rhythm-game effect project tuned for mobile recording and gameplay flow. It includes a beat-driven note timing system, pooled note rendering, configurable scoring judgments, and a mobile-friendly song-duration selector designed to work with Effect House scene logic and video recording.

## Overview

This project has been updated to improve polish, reliability, and mobile recording behavior. Key changes include:

- A cleaner execution path using `Update -> AnkleLaneFeedBack -> BeatGridNotePrototype`
- Configurable scoring for Perfect, Great, Good, and Miss
- A reusable judgment display using a dedicated `JudgmentText` object
- Persistent note pooling with reusable star visuals and lane tinting
- Internal tempo chart generation after a short startup window
- Adjustable song-length controls for recording runs
- Grace-period handling around the ending so active notes remain playable before the run completes
- Improved reset behavior and UI state handling after recording ends

## Key Features

### Scoring and judgment

- Added configurable scoring thresholds and outputs for:
  - `Perfect`
  - `Great`
  - `Good`
  - `Miss`
- Added `greatCount` as a separate output without removing existing outputs
- Judgment feedback uses a dedicated scene object instead of creating one per frame
- The judgment object keeps its authored screen position and applies grade-based animation, scale pop, wobble, and fade-out

### Note system

- Notes reuse a single tintable star texture serialized directly on the `NotePrototype`
- Stars are tinted purple, green, yellow, and red from left to right when spawned
- This avoids runtime resource swapping and removes the need for per-frame object creation
- The note spawn height was adjusted from `400` to `520` to place notes higher on-screen while preserving timing and lane logic

### Timing and ending behavior

- `beatsRequiredToStart = 3`
- After three beats, the BPM is seeded and the internal elapsed-time clock drives chart generation continuously
- Quiet sections no longer stop chart generation because the internal clock remains active
- A configurable five-second note grace period was added:
  - new notes stop spawning before the final ending window
  - active notes remain playable for up to five seconds
  - remaining notes clear and the final score remains intact
- Manual recording stop finishes immediately while preserving the score
- Volume-based ending remains available but is disabled by default

### Mobile recording UI

- Added a mobile-friendly song-length selector with a two-line display:
  - `Song Length:`
  - `- [30]s +`
- The selector supports a range of `10–180` seconds and locks the chosen value for the current run
- The control hides while gameplay or recording is active and reappears when the run finishes
- The project uses a dedicated `songDurationTextObject` input connected to a real text object under `2D Foreground`

## Required scene setup

### Duration text object

Create a text object in the hierarchy:

1. In the Hierarchy, right-click `2D Foreground`
2. Add a 2D Text object named `SongDurationControl`
3. Set the text to:
   - first line: `Song Length:`
   - second line: `- [30]s +`
4. Use a bold, high-contrast style
5. Set center anchors and pivot
6. Set the position to approximately `(0, 105)`
7. Set size to approximately `(760, 180)`
8. Connect the object to `BeatGridNotePrototype.songDurationTextObject` in Visual Scripting

### Judgment text object

- Use the dedicated scene object `JudgmentText`
- Connect it to `BeatGridNotePrototype.judgmentTextObject`
- This object preserves its authored placement and is updated directly instead of spawning temporary text objects per judgment

### Note art

- Ensure the note texture is the neutral, transparent four-point star asset: `Assets/resources/RhythmStar.png`
- The `NotePrototype` image should use this texture directly
- Verify the note colors appear purple, green, yellow, and red from left to right across lanes

## Important configuration values

These values are part of the current behavior and are worth checking in the graph:

- `songDurationSeconds = 30`
- `endingPoseSeconds = 5`
- `endingReserveSeconds = 5`
- `beatsRequiredToStart = 3`
- `enableQuietEndFallback = false`
- `quietVolumeThreshold = 0.5`
- `quietEndSeconds = 2.5`

The quiet-end fallback is disabled by default because quiet musical passages are not a reliable indicator of a song ending.

## Sound library limitation

The bundled Sound Library node is preview-only for `Test Music` and is disabled on mobile. The mobile-selected online stream is produced separately, and the node exposes no duration or completion port. Because of this:

- `Audio Resource Controller.On Finish` only reflects completion of the local audio resource
- it does not guarantee that an arbitrary user-selected song has finished
- the reliable mobile finish signal remains `Video Record.On Stop`

## Execution flow

The relevant graph structure is:

- `Update #2.Next -> AnkleLaneFeedBack.Start Execution`
- `AnkleLaneFeedBack.Next Step -> BeatGridNotePrototype.Start Execution`
- `Update #1.Delta Time -> BeatGridNotePrototype.deltaTime`
- `Volume Detection.Volume Value -> BeatGridNotePrototype.audioVolume`
- `RecordingActive Getter #1.Value -> BeatGridNotePrototype.recordingActive`
- `Video Record.On Start -> Sequence #1.Enter`
- `Sequence #1.Procedure 1 -> RecordingActive Setter #1.Set` with `Value = true`
- `Video Record.On Stop -> Sequence #2.Enter`
- `Sequence #2.Procedure 1 -> RecordingActive Setter #2.Set` with `Value = false`
- `Audio Resource Controller.On Finish -> Delay Set.Start`
- `Delay Set.Tick After Delay -> RecordingActive Setter #3.Set` with `Value = false`

## Quick setup checklist

1. Open the project and let Effect House import and compile changed assets.
2. Select `NotePrototype` in the Hierarchy.
3. Confirm the Image texture is `RhythmStar` and the notes show purple, green, yellow, and red from left to right.
4. Create the `SongDurationControl` text object under `2D Foreground`.
5. Connect `SongDurationControl` to `BeatGridNotePrototype.songDurationTextObject`.
6. Connect `JudgmentText` to `BeatGridNotePrototype.judgmentTextObject`.
7. Start with the default timing settings and test on mobile.

## Mobile test checklist

1. No song selected: verify `Select Song` and both lines of `Song Length:\n- [30]s +` are visible.
2. Tap the left and right sides of the duration control, set the selected sound duration, then press Record.
3. Verify the control hides, the score resets, and `Listening...` appears.
4. Confirm every frame produces one game update and foot-lane highlights do not lag.
5. Hit notes near each judgment window and verify `PERFECT`, `GREAT`, `GOOD`, and `MISS` behavior.
6. Confirm final notes remain playable after the ending is detected.
7. Confirm spawning stops five seconds before the entered ending and gameplay clears at the entered ending.
8. Stop recording early and confirm notes clear safely while preserving the current score.
9. Confirm the selector reappears after recording ends and can be changed for a second run.
10. Test a quiet-bridge track and verify chart generation continues because it is driven by the seeded internal tempo clock.
11. Watch for pool-exhausted logs and dropped frames on lower-end phones.

## Notes

- The chart is now driven by a seeded internal clock after the initial three-beat startup window.
- The score text no longer gets stuck on `Listening...` once chart generation has started.
- The project avoids generating temporary per-frame judgment objects while preserving a single, animated display.
- The note object pool and core timing/lane logic remain unchanged.

## License

This project is intended for the Revince effect workspace and related local development use. Add your project-specific licensing details here if needed.
