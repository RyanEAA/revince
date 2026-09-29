# Revince polish update

## What changed

- Removed the duplicate direct `Update -> BeatGridNotePrototype.Start Execution` path.
- Preserved the ordered path `Update -> AnkleLaneFeedBack -> BeatGridNotePrototype`.
- Added configurable Perfect, Great, Good, and Miss scoring.
- Added one reusable judgment display using the dedicated `JudgmentText` scene object. No objects are created per frame.
- The judgment display uses its authored scene position plus per-grade color, pop scale, a short decaying wobble, and a quick fade. PERFECT is strongest; MISS is restrained.
- Added separate `greatCount` output without removing existing outputs.
- Set `Delay Set.Delay Duration` to 5 seconds; `Set Value` remains 0.
- Added `beatsRequiredToStart = 3`. After three beats seed the BPM, an internal elapsed-time clock generates the chart continuously, including during quiet sections.
- Kept `Volume Detection.Volume Value -> BeatGridNotePrototype.audioVolume` available, but disabled volume-based ending by default.
- Added a configurable five-second note grace period. New notes stop, active notes remain playable for up to five seconds, then remaining notes clear while the final score remains.
- Manual recording stop still finishes immediately and preserves the score.
- Added a mobile song-length selector. Before recording, tap the left `-` or right `+` on the second line of `Song Length:\n- [30]s +` to set 10–180 seconds; recording locks the selected value for that run.
- Added the `songDurationTextObject` scene-object input. A real Text object under `2D Foreground` should be connected here; this avoids cloning `PlayerScoreText`, which is parented to `Face Binding` and cannot reliably render after being detached at runtime.
- With the defaults, spawning stops five seconds before the entered ending, existing notes remain playable during that window, and gameplay finishes at the entered song length.
- The duration control displays on two lines as `Song Length:` and `- [30]s +`. It hides while gameplay is running and reappears when gameplay/recording finishes so the next duration can be changed.
- The dedicated scene object `JudgmentText` is connected through the new `judgmentTextObject` input. PERFECT, GREAT, GOOD, and MISS now use that object and preserve its authored scene placement.
- Notes now use one tintable star texture serialized directly on `NotePrototype`. Pooled stars are tinted purple, green, yellow, and red from left to right when spawned; no resource swapping, particles, or per-frame objects are required.
- The note spawn height changed from `400` to `520`, placing new stars higher on the screen while preserving their target time and lane logic.
- Fixed the score text getting stuck on `Listening...`: once the internal chart starts, `chartStarted` is authoritative and later beat-detector fluctuations cannot send the UI back to the listening state.

## Sound Library limitation

The project-bundled Sound Library node states that `Test Music` is preview-only and is disabled on mobile. The mobile-selected online Sound Library stream is produced separately, and the node exposes no duration or completion port. Therefore `Audio Resource Controller.On Finish` only proves completion of its local audio resource, not an arbitrary TikTok-selected song.

The manual-duration ending is controlled by these inputs:

- `songDurationSeconds = 30` (initial selector value)
- `endingPoseSeconds = 5` (maximum time for existing notes)
- `endingReserveSeconds = 5` (stop-spawning lead before the entered end)

The optional automatic quiet fallback remains isolated behind these inputs:

- `enableQuietEndFallback = false`
- `quietVolumeThreshold = 0.5` (Effect House Volume Detection uses 0–100)
- `quietEndSeconds = 2.5`
- `endingPoseSeconds = 5`

It is now off by default because a quiet musical passage is not reliable evidence that a song ended. The unconnected `songHasEnded` Boolean input is reserved for a genuine selected-song completion signal if Effect House adds one. Until then, `Video Record.On Stop` is the reliable mobile finish signal.

## Note art

`Assets/resources/RhythmStar.png` is now a neutral, transparent, high-contrast four-point star assigned directly to the serialized `NotePrototype` Image. This avoids relying on runtime `Resources.load()` from a Visual Scripting custom node. The script changes only the inexpensive Image color tint when a pooled note spawns.

1. Open the project and let Effect House import/compile changed assets.
2. Select `NotePrototype` in the Hierarchy.
3. Preview at full-body distance and confirm lanes show purple, green, yellow, and red stars from left to right.
4. Select `NotePrototype` and verify its Image texture is `RhythmStar`; the project scene now stores this reference directly.
5. Start near the current note size; increase it by 10–15% only if the center is hard to see.

The object pool and all note timing/lane logic are unchanged.

## Required duration Text object

1. In the Hierarchy, right-click `2D Foreground` and add a 2D Text object named `SongDurationControl`.
2. Set its text to `Song Length:` on the first line and `- [30]s +` on the second line, and use a bold, high-contrast style.
3. Set center anchors and pivot, anchored position `(0, 105)`, and size approximately `(760, 180)`.
4. In Visual Scripting, select `SongDurationControl` for `BeatGridNotePrototype.songDurationTextObject`.
5. Keep the control enabled. The script updates its text after taps, hides it while recording, and shows it again when gameplay finishes.

## Dedicated judgment Text object

- `JudgmentText` is connected to `BeatGridNotePrototype.judgmentTextObject` through its own `Get Scene Object` node.
- The script writes only the latest judgment, animates scale/rotation/opacity, and disables the object after the fade.
- Because the dedicated object is used directly, its existing parent and screen position are preserved.

## Current graph connections relevant to execution

- `Update #2.Next -> AnkleLaneFeedBack.Start Execution`
- `AnkleLaneFeedBack.Next Step -> BeatGridNotePrototype.Start Execution`
- `Update #1.Delta Time -> BeatGridNotePrototype.deltaTime`
- `Volume Detection.Volume Value -> BeatGridNotePrototype.audioVolume`
- `RecordingActive Getter #1.Value -> BeatGridNotePrototype.recordingActive`
- `Video Record.On Start -> Sequence #1.Enter`
- `Sequence #1.Procedure 1 -> RecordingActive Setter #1.Set` (`Value = true`)
- `Video Record.On Stop -> Sequence #2.Enter`
- `Sequence #2.Procedure 1 -> RecordingActive Setter #2.Set` (`Value = false`)
- `Audio Resource Controller.On Finish -> Delay Set.Start` (local test audio only)
- `Delay Set.Tick After Delay -> RecordingActive Setter #3.Set` (`Value = false`)

## Mobile test checklist

1. No song selected: verify `Select Song` and both lines of `Song Length:\n- [30]s +` are visible.
2. Tap the left and right sides of the duration control, enter the selected sound's duration, then press Record. Verify the control hides, the score resets, and `Listening...` appears.
3. Confirm each frame produces one game update; foot lane highlights should not lag.
4. Hit notes near each window and verify PERFECT/GREAT/GOOD/MISS, score changes, and only one feedback label at a time.
5. Confirm the final notes remain playable after the ending is detected.
6. Confirm spawning stops five seconds before the entered ending, remaining notes stay playable, and gameplay clears at the entered ending.
7. Stop recording early and confirm notes clear safely and the current score remains.
8. Confirm the duration selector reappears after recording ends. Change it, start a second recording, and verify score, counters, feedback, tempo history, and notes reset using the new duration.
9. Test a song with a quiet bridge and confirm chart generation continues because it now runs from the seeded internal tempo clock and the quiet-ending fallback is disabled.
10. Watch for pool-exhausted logs and dropped frames on a lower-end phone.
