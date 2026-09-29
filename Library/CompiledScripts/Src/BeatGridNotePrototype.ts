interface ActiveFallingNote {
  object: APJS.SceneObject;
  transform: APJS.ScreenTransform;
  spawnTime: number;
  targetTime: number;
  releaseTime: number;
  lane: number;
  judged: boolean;
}

interface LanePulse {
  elapsed: number;
  duration: number;
  peakScale: number;
}

@customNode()
export class BeatGridNotePrototype extends BasicScriptNode {
  @input()
  public beatValue: number = 0;

  @input()
  public deltaTime: number = 0;

  @input()
  public noteObject!: APJS.SceneObject;

  @input()
  public startY: number = 520;

  @input()
  public targetY: number = -400;

  @input()
  public playfieldWidth: number = 600;

  @input()
  public travelBeats: number = 4;

  // Begin the internal chart clock after this many detected beats.
  @input()
  public beatsRequiredToStart: number = 3;

  @input()
  public poolSize: number = 16;

  @input()
  public chartSeed: number = 1337;

  // True while TikTok is recording.
  @input()
  public recordingActive: boolean = false;

  // Foot-tracking inputs
  @input()
  public leftLane: number = -1;

  @input()
  public rightLane: number = -1;

  @input()
  public trackingActive: boolean = false;

  // Scoring configuration
  @input()
  public perfectWindowSeconds: number = 0.10;

  @input()
  public goodWindowSeconds: number = 0.28;

  @input()
  public greatWindowSeconds: number = 0.18;

  @input()
  public perfectPoints: number = 1000;

  @input()
  public goodPoints: number = 500;

  @input()
  public greatPoints: number = 750;

  @input()
  public endingPoseSeconds: number = 5;

  // User-selected TikTok sound length, adjusted before recording.
  @input()
  public songDurationSeconds: number = 30;

  // Stop spawning this many seconds before the entered song ending.
  @input()
  public endingReserveSeconds: number = 5;

  /*
   * Sound Library does not expose the selected song duration or an
   * end pulse. This input receives Sound Library -> Volume Detection.
   * The quiet-audio fallback is deliberately configurable because a
   * long silent passage can otherwise look like the end of a song.
   */
  @input()
  public audioVolume: number = 0;

  @input()
  public enableQuietEndFallback: boolean = false;

  @input()
  public quietVolumeThreshold: number = 0.5;

  @input()
  public quietEndSeconds: number = 2.5;

  /* Optional future input for a genuine selected-song completion pulse. */
  @input()
  public songHasEnded: boolean = false;

  // UI objects
  @input()
  public songDurationTextObject!: APJS.SceneObject;

  @input()
  public judgmentTextObject!: APJS.SceneObject;

  @input()
  public scoreTextObject!: APJS.SceneObject;

  @input()
  public lane0Object!: APJS.SceneObject;

  @input()
  public lane1Object!: APJS.SceneObject;

  @input()
  public lane2Object!: APJS.SceneObject;

  @input()
  public lane3Object!: APJS.SceneObject;

  // Diagnostic/game outputs
  @output()
  public estimatedBpm: number = 0;

  @output()
  public stable: boolean = false;

  @output()
  public activeNoteCount: number = 0;

  @output()
  public generatedNoteCount: number = 0;

  @output()
  public score: number = 0;

  @output()
  public perfectCount: number = 0;

  @output()
  public greatCount: number = 0;

  @output()
  public goodCount: number = 0;

  @output()
  public missCount: number = 0;

  @output()
  public lastJudgment: string = "";

  @output()
  public status: string = "Listening for beats...";

  private elapsedSeconds: number = 0;
  private previousBeatValue: number = -1;
  private previousBeatTime: number = -1;

  private intervals: number[] = [];
  private readonly maximumIntervals: number = 9;

  private poolInitialized: boolean = false;
  private pool: APJS.SceneObject[] = [];
  private activeNotes: ActiveFallingNote[] = [];

  private chartStarted: boolean = false;
  private detectedBeatCount: number = 0;
  private nextNoteSpawnTime: number = -1;
  private lastGeneratedLane: number = -1;

  private gameRunning: boolean = false;
  private acceptingNewNotes: boolean = false;
  private postSongElapsed: number = 0;
  private quietElapsed: number = 0;
  private previousSongHasEnded: boolean = false;
  private hasStartedGame: boolean = false;
  private previousRecordingActive: boolean = false;
  private selectedSongDuration: number = 30;
  private activeSongDuration: number = 30;
  private durationUiInitialized: boolean = false;
  private gestureListenerInitialized: boolean = false;
  private durationTextObject: APJS.SceneObject | null = null;
  private durationText: APJS.Text | null = null;

  private footInputInitialized: boolean = false;
  private previousLeftLane: number = -1;
  private previousRightLane: number = -1;

  private scoreText: APJS.Text | null = null;
  private judgmentObject: APJS.SceneObject | null = null;
  private judgmentText: APJS.Text | null = null;
  private judgmentTransform: APJS.ScreenTransform | null = null;
  private judgmentBaseScale: APJS.Vector2f =
    new APJS.Vector2f(1, 1);
  private judgmentElapsed: number = 1;
  private judgmentDuration: number = 0.42;
  private judgmentPeakScale: number = 1;
  private judgmentRotationAmplitude: number = 0;

  private laneTransforms: Array<APJS.ScreenTransform | null> = [
    null,
    null,
    null,
    null,
  ];

  private laneBaseScales: APJS.Vector2f[] = [
    new APJS.Vector2f(1, 1),
    new APJS.Vector2f(1, 1),
    new APJS.Vector2f(1, 1),
    new APJS.Vector2f(1, 1),
  ];

  private lanePulses: LanePulse[] = [
    { elapsed: 1, duration: 0, peakScale: 1 },
    { elapsed: 1, duration: 0, peakScale: 1 },
    { elapsed: 1, duration: 0, peakScale: 1 },
    { elapsed: 1, duration: 0, peakScale: 1 },
  ];

  /*
   * Each array is one four-beat measure.
   * Selection between motifs is deterministic.
   */
  private readonly motifs: number[][] = [
    [0, 1, 2, 3],
    [3, 2, 1, 0],
    [0, 2, 1, 3],
    [1, 0, 3, 2],
    [0, 1, 3, 2],
    [2, 3, 1, 0],
    [1, 2, 3, 1],
    [2, 1, 0, 2],
  ];

  public execute(): void {
    const dt = Math.max(
      0,
      Math.min(this.deltaTime, 0.1),
    );

    this.initializePool();
    this.bindFeedbackObjects();
    this.initializeDurationControls();

    this.updateRecordingState();
    this.updateSongEnding(dt);
    this.updateJudgmentFeedback(dt);

    if (!this.gameRunning) {
      this.updateLanePulses(dt);
      this.activeNoteCount = this.activeNotes.length;
      this.updateStatus(0);
      this.refreshScoreText();
      return;
    }

    this.elapsedSeconds += dt;

    const roundedBeat = Math.round(this.beatValue);
    const validBeat =
      roundedBeat >= 1 && roundedBeat <= 4;

    if (
      validBeat &&
      roundedBeat !== this.previousBeatValue
    ) {
      this.observeBeat(roundedBeat);
    }

    this.previousBeatValue = validBeat
      ? roundedBeat
      : -1;

    this.updateChartClock();

    this.processFootEntries();
    this.updateActiveNotes();
    this.updateLanePulses(dt);

    this.activeNoteCount = this.activeNotes.length;

    this.updateStatus(roundedBeat);
    this.refreshScoreText();
  }

  private updateRecordingState(): void {
    const recordingStarted =
      this.recordingActive &&
      !this.previousRecordingActive;

    const recordingStopped =
      !this.recordingActive &&
      this.previousRecordingActive;

    if (recordingStarted) {
      this.startNewGame();
    } else if (recordingStopped && this.gameRunning) {
      this.finishGame();
    }

    this.previousRecordingActive =
      this.recordingActive;
  }

  private startNewGame(): void {
    this.clearActiveNotes();

    this.gameRunning = true;
    this.acceptingNewNotes = true;
    this.postSongElapsed = 0;
    this.quietElapsed = 0;
    this.previousSongHasEnded = this.songHasEnded;
    this.hasStartedGame = true;
    this.activeSongDuration = Math.max(
      10,
      Math.min(180, this.selectedSongDuration),
    );
    this.setDurationControlsVisible(false);

    this.elapsedSeconds = 0;
    this.previousBeatValue = -1;
    this.previousBeatTime = -1;

    this.intervals = [];
    this.estimatedBpm = 0;
    this.stable = false;

    this.chartStarted = false;
    this.detectedBeatCount = 0;
    this.nextNoteSpawnTime = -1;
    this.lastGeneratedLane = -1;
    this.generatedNoteCount = 0;

    this.score = 0;
    this.perfectCount = 0;
    this.greatCount = 0;
    this.goodCount = 0;
    this.missCount = 0;
    this.lastJudgment = "";
    this.activeNoteCount = 0;

    this.footInputInitialized = false;
    this.previousLeftLane = -1;
    this.previousRightLane = -1;

    this.resetLanePulses();
    this.refreshScoreText();

    console.log("[BeatGrid] New game started");
  }

  private finishGame(): void {
    this.gameRunning = false;
    this.acceptingNewNotes = false;

    this.clearActiveNotes();
    this.resetLanePulses();
    this.hideJudgmentFeedback();

    this.activeNoteCount = 0;
    this.status = "Finished | Score:" + this.score;
    this.refreshScoreText();
    this.setDurationControlsVisible(true);

    console.log(
      "[BeatGrid] Game finished. Score: " +
      this.score,
    );
  }

  private clearActiveNotes(): void {
    for (const note of this.activeNotes) {
      note.object.setEnabledInHierarchy(false);
    }

    this.activeNotes = [];
  }

  private resetLanePulses(): void {
    for (let lane = 0; lane < 4; lane++) {
      this.lanePulses[lane] = {
        elapsed: 1,
        duration: 0,
        peakScale: 1,
      };

      const transform = this.laneTransforms[lane];
      const base = this.laneBaseScales[lane];

      if (transform) {
        transform.scale =
          new APJS.Vector2f(base.x, base.y);
      }
    }
  }

  private initializePool(): void {
    if (this.poolInitialized || !this.noteObject) {
      return;
    }

    const requestedSize = Math.max(
      4,
      Math.min(32, Math.floor(this.poolSize)),
    );

    const noteImage = this.noteObject.getComponent(
      "Image",
    ) as APJS.Image;
    /*
     * NotePrototype owns the tintable star texture in the scene file.
     * Keeping the texture on the serialized Image is more reliable than
     * loading and swapping resources from a Visual Scripting custom node.
     */
    if (noteImage) {
      noteImage.color = new APJS.Color(1, 1, 1, 1);
    }

    for (let i = 0; i < requestedSize; i++) {
      const clone = this.noteObject.clone();

      if (!clone) {
        continue;
      }

      clone.setEnabledInHierarchy(false);
      this.pool.push(clone);
    }

    this.noteObject.setEnabledInHierarchy(false);
    this.poolInitialized = true;

    console.log(
      "[BeatGrid] Pool ready: " +
      this.pool.length +
      "/" +
      requestedSize,
    );
  }

  private bindFeedbackObjects(): void {
    if (!this.scoreText && this.scoreTextObject) {
      this.scoreText = this.scoreTextObject.getComponent(
        "Text",
      ) as APJS.Text;

      if (this.scoreText) {
        this.refreshScoreText();
      }
    }

    this.createJudgmentFeedback();

    const laneObjects: APJS.SceneObject[] = [
      this.lane0Object,
      this.lane1Object,
      this.lane2Object,
      this.lane3Object,
    ];

    for (let lane = 0; lane < 4; lane++) {
      if (this.laneTransforms[lane]) {
        continue;
      }

      const object = laneObjects[lane];

      if (!object) {
        continue;
      }

      const transform = object.getComponent(
        "ScreenTransform",
      ) as APJS.ScreenTransform;

      if (!transform) {
        continue;
      }

      this.laneTransforms[lane] = transform;

      const scale = transform.scale;

      this.laneBaseScales[lane] =
        new APJS.Vector2f(scale.x, scale.y);
    }
  }

  private createJudgmentFeedback(): void {
    if (this.judgmentObject) {
      return;
    }

    let object: APJS.SceneObject | null = null;
    let isDedicatedObject = false;

    if (this.judgmentTextObject) {
      object = this.judgmentTextObject;
      isDedicatedObject = true;
    } else if (this.scoreTextObject) {
      object = this.scoreTextObject.clone();
    }

    if (!object) {
      return;
    }

    const text = object.getComponent("Text") as APJS.Text;
    const transform = object.getComponent(
      "ScreenTransform",
    ) as APJS.ScreenTransform;

    if (!text || !transform) {
      object.setEnabledInHierarchy(false);
      return;
    }

    if (!isDedicatedObject) {
      object.parent = null;
      transform.anchors = new APJS.Vector4f(
        0.5,
        0.5,
        0.5,
        0.5,
      );
      transform.pivot = new APJS.Vector2f(0.5, 0.5);
      transform.anchoredPosition = new APJS.Vector2f(0, 0);
      transform.sizeDelta = new APJS.Vector2f(700, 260);
      text.fontSize = 88;
    }

    transform.rotation = 0;

    const scale = transform.scale;
    this.judgmentBaseScale =
      new APJS.Vector2f(scale.x, scale.y);

    text.text = "";
    text.opacity = 0;
    object.setEnabledInHierarchy(false);

    this.judgmentObject = object;
    this.judgmentText = text;
    this.judgmentTransform = transform;
  }

  private initializeDurationControls(): void {
    if (
      this.durationUiInitialized ||
      !this.scoreTextObject
    ) {
      return;
    }

    this.selectedSongDuration = Math.max(
      10,
      Math.min(180, Math.round(this.songDurationSeconds)),
    );

    let durationDisplay: {
      object: APJS.SceneObject;
      text: APJS.Text;
    } | null = null;

    if (this.songDurationTextObject) {
      const sceneText =
        this.songDurationTextObject.getComponent(
          "Text",
        ) as APJS.Text;

      if (sceneText) {
        durationDisplay = {
          object: this.songDurationTextObject,
          text: sceneText,
        };
      }
    }

    /* Backward-compatible fallback for projects without the new input. */
    if (!durationDisplay) {
      durationDisplay = this.createRootTextClone(
        this.getDurationLabel(),
        new APJS.Vector2f(0, 105),
        52,
      );
    }

    if (!durationDisplay) {
      return;
    }

    this.durationTextObject = durationDisplay.object;
    this.durationText = durationDisplay.text;
    durationDisplay.text.text = this.getDurationLabel();
    durationDisplay.text.color =
      new APJS.Color(0.35, 1, 0.45, 1);

    if (!this.gestureListenerInitialized) {
      APJS.EventManager.getGestureEmitter().on(
        APJS.GestureType.Tap,
        this.onDurationTap,
        this,
      );
      this.gestureListenerInitialized = true;
    }

    this.durationUiInitialized = true;
    this.setDurationControlsVisible(!this.gameRunning);
  }

  private createRootTextClone(
    label: string,
    position: APJS.Vector2f,
    fontSize: number,
  ): {
    object: APJS.SceneObject;
    text: APJS.Text;
  } | null {
    const object = this.scoreTextObject.clone();
    const text = object.getComponent("Text") as APJS.Text;
    const transform = object.getComponent(
      "ScreenTransform",
    ) as APJS.ScreenTransform;

    if (!text || !transform) {
      object.setEnabledInHierarchy(false);
      return null;
    }

    object.parent = null;
    transform.anchors = new APJS.Vector4f(
      0.5,
      0.5,
      0.5,
      0.5,
    );
    transform.pivot = new APJS.Vector2f(0.5, 0.5);
    transform.anchoredPosition = position;
    transform.sizeDelta = new APJS.Vector2f(760, 180);
    transform.scale = new APJS.Vector2f(1, 1);
    transform.rotation = 0;
    text.text = label;
    text.fontSize = fontSize;
    text.opacity = 1;
    object.setEnabledInHierarchy(true);

    return { object, text };
  }

  private onDurationTap(event: APJS.IEvent): void {
    if (this.gameRunning || this.recordingActive) {
      return;
    }

    const gesture = event.args[0] as APJS.GestureInfo;
    const point = gesture.endPoint;

    /* The minus and plus sit on the second centered text line. */
    if (point.y < 0.40 || point.y > 0.62) {
      return;
    }

    if (point.x >= 0.12 && point.x <= 0.43) {
      this.adjustSongDuration(-1);
    } else if (point.x >= 0.57 && point.x <= 0.88) {
      this.adjustSongDuration(1);
    }
  }

  private adjustSongDuration(change: number): void {
    this.selectedSongDuration = Math.max(
      10,
      Math.min(180, this.selectedSongDuration + change),
    );
    this.songDurationSeconds = this.selectedSongDuration;

    if (this.durationText) {
      this.durationText.text = this.getDurationLabel();
    }
  }

  private getDurationLabel(): string {
    return (
      "Song Length:\n- " +
      this.selectedSongDuration +
      "s +"
    );
  }

  private setDurationControlsVisible(visible: boolean): void {
    const objects: Array<APJS.SceneObject | null> = [
      this.durationTextObject,
    ];

    for (const object of objects) {
      if (object) {
        object.setEnabledInHierarchy(visible);
      }
    }
  }

  private updateSongEnding(dt: number): void {
    if (!this.gameRunning) {
      this.previousSongHasEnded = this.songHasEnded;
      return;
    }

    const explicitEnd =
      this.songHasEnded && !this.previousSongHasEnded;

    this.previousSongHasEnded = this.songHasEnded;

    if (this.acceptingNewNotes) {
      const endingLead = Math.max(
        1,
        Math.min(
          this.endingReserveSeconds,
          this.activeSongDuration - 1,
        ),
      );
      const spawnStopTime =
        this.activeSongDuration - endingLead;
      const reachedSpawnStop =
        this.elapsedSeconds >= spawnStopTime;
      const canMeasureQuiet =
        this.enableQuietEndFallback &&
        this.chartStarted &&
        this.estimatedBpm > 0;

      if (
        canMeasureQuiet &&
        this.audioVolume <= this.quietVolumeThreshold
      ) {
        this.quietElapsed += dt;
      } else {
        this.quietElapsed = 0;
      }

      if (
        reachedSpawnStop ||
        explicitEnd ||
        (canMeasureQuiet &&
          this.quietElapsed >= this.quietEndSeconds)
      ) {
        this.beginPostSongGrace();
      }
    } else {
      this.postSongElapsed += dt;

      if (
        this.elapsedSeconds >= this.activeSongDuration ||
        this.postSongElapsed >= this.endingPoseSeconds
      ) {
        this.finishGame();
      }
    }
  }

  private beginPostSongGrace(): void {
    this.acceptingNewNotes = false;
    this.postSongElapsed = 0;
    this.quietElapsed = 0;
    this.status = "Finishing notes";
    console.log("[BeatGrid] Ending reserve started");
  }

  private observeBeat(beat: number): void {
    if (!this.acceptingNewNotes) {
      return;
    }

    const now = this.elapsedSeconds;

    this.detectedBeatCount += 1;

    if (this.previousBeatTime >= 0) {
      const interval = now - this.previousBeatTime;

      if (interval >= 0.18 && interval <= 1.5) {
        this.intervals.push(interval);

        if (
          this.intervals.length >
          this.maximumIntervals
        ) {
          this.intervals.shift();
        }
      }
    }

    this.previousBeatTime = now;
    this.recalculateTempo();

    if (!this.chartStarted) {
      const requiredBeats = Math.max(
        2,
        Math.floor(this.beatsRequiredToStart),
      );

      if (
        this.detectedBeatCount >= requiredBeats &&
        this.estimatedBpm > 0
      ) {
        this.chartStarted = true;
        this.generatedNoteCount = 0;
        this.lastGeneratedLane = -1;
        this.nextNoteSpawnTime = now;
        this.stable = true;
      } else {
        return;
      }
    }
  }

  /*
   * Once the first beats establish a tempo, note generation is driven
   * by elapsed time rather than future detector pulses. Quiet passages
   * therefore do not pause or corrupt the deterministic chart.
   */
  private updateChartClock(): void {
    if (
      !this.gameRunning ||
      !this.acceptingNewNotes ||
      !this.chartStarted ||
      this.estimatedBpm <= 0 ||
      this.nextNoteSpawnTime < 0
    ) {
      return;
    }

    const beatInterval = 60 / this.estimatedBpm;
    const travelDuration =
      beatInterval * this.travelBeats;

    /* The cap prevents a frame hitch from exhausting the pool at once. */
    let spawnedThisFrame = 0;

    while (
      this.elapsedSeconds >= this.nextNoteSpawnTime &&
      spawnedThisFrame < 4
    ) {
      const lane = this.nextDeterministicLane();
      const spawnTime = this.nextNoteSpawnTime;

      this.spawnNote(
        lane,
        spawnTime,
        spawnTime + travelDuration,
      );

      this.nextNoteSpawnTime += beatInterval;
      spawnedThisFrame += 1;
    }
  }

  private nextDeterministicLane(): number {
    const noteIndex = this.generatedNoteCount;
    const measureIndex = Math.floor(noteIndex / 4);
    const positionInMeasure = noteIndex % 4;

    const motifIndex =
      this.deterministicHash(measureIndex) %
      this.motifs.length;

    const motif = this.motifs[motifIndex];

    let lane = motif[positionInMeasure];

    /*
     * Deterministically prevent the final lane of one
     * measure from repeating as the first lane of the next.
     */
    if (lane === this.lastGeneratedLane) {
      const adjustment =
        (this.deterministicHash(noteIndex + 1000) % 3) +
        1;

      lane = (lane + adjustment) % 4;
    }

    this.lastGeneratedLane = lane;
    this.generatedNoteCount += 1;

    return lane;
  }

  private deterministicHash(index: number): number {
    let value =
      (Math.floor(this.chartSeed) ^
        Math.imul(index + 1, 374761393)) |
      0;

    value = Math.imul(
      value ^ (value >>> 13),
      1274126177,
    );

    value = value ^ (value >>> 16);

    return value >>> 0;
  }

  private spawnNote(
    lane: number,
    spawnTime: number,
    targetTime: number,
  ): void {
    const object = this.acquireNote();

    if (!object) {
      console.log("[BeatGrid] Pool exhausted");
      return;
    }

    const transform = object.getComponent(
      "ScreenTransform",
    ) as APJS.ScreenTransform;

    if (!transform) {
      object.setEnabledInHierarchy(false);
      return;
    }

    const x = this.getLaneCenter(lane);

    transform.anchoredPosition =
      new APJS.Vector2f(x, this.startY);

    const image = object.getComponent(
      "Image",
    ) as APJS.Image;
    if (image) {
      image.color = this.getLaneNoteColor(lane);
    }

    object.setEnabledInHierarchy(true);

    this.activeNotes.push({
      object,
      transform,
      spawnTime,
      targetTime,
      releaseTime:
        targetTime +
        this.goodWindowSeconds +
        0.1,
      lane,
      judged: false,
    });
  }

  private getLaneNoteColor(lane: number): APJS.Color {
    if (lane === 0) {
      return new APJS.Color(0.78, 0.34, 1, 1);
    }

    if (lane === 1) {
      return new APJS.Color(0.30, 1, 0.43, 1);
    }

    if (lane === 2) {
      return new APJS.Color(1, 0.84, 0.20, 1);
    }

    return new APJS.Color(1, 0.28, 0.36, 1);
  }

  private acquireNote(): APJS.SceneObject | null {
    for (const object of this.pool) {
      if (!object.enabled) {
        return object;
      }
    }

    return null;
  }

  private processFootEntries(): void {
    if (!this.trackingActive) {
      this.footInputInitialized = false;
      this.previousLeftLane = -1;
      this.previousRightLane = -1;
      return;
    }

    /*
     * The initial detected stance establishes a baseline
     * and does not count as a hit.
     */
    if (!this.footInputInitialized) {
      this.previousLeftLane = this.leftLane;
      this.previousRightLane = this.rightLane;
      this.footInputInitialized = true;
      return;
    }

    if (
      this.leftLane >= 0 &&
      this.leftLane !== this.previousLeftLane
    ) {
      this.attemptHit(this.leftLane);
    }

    if (
      this.rightLane >= 0 &&
      this.rightLane !== this.previousRightLane
    ) {
      this.attemptHit(this.rightLane);
    }

    this.previousLeftLane = this.leftLane;
    this.previousRightLane = this.rightLane;
  }

  private attemptHit(lane: number): void {
    let closestNote: ActiveFallingNote | null = null;
    let closestDifference = Number.MAX_VALUE;

    for (const note of this.activeNotes) {
      if (note.judged || note.lane !== lane) {
        continue;
      }

      const difference = Math.abs(
        this.elapsedSeconds - note.targetTime,
      );

      if (
        difference <= this.goodWindowSeconds &&
        difference < closestDifference
      ) {
        closestNote = note;
        closestDifference = difference;
      }
    }

    if (!closestNote) {
      return;
    }

    closestNote.judged = true;
    closestNote.releaseTime =
      this.elapsedSeconds + 0.08;

    closestNote.transform.anchoredPosition =
      new APJS.Vector2f(
        this.getLaneCenter(lane),
        this.targetY,
      );

    if (
      closestDifference <=
      this.perfectWindowSeconds
    ) {
      this.score += this.perfectPoints;
      this.perfectCount += 1;
      this.lastJudgment = "PERFECT";
      this.startLanePulse(lane, 1.3);
      this.showJudgment("PERFECT", 1.7, 0.56);
    } else if (
      closestDifference <= this.greatWindowSeconds
    ) {
      this.score += this.greatPoints;
      this.greatCount += 1;
      this.lastJudgment = "GREAT";
      this.startLanePulse(lane, 1.23);
      this.showJudgment("GREAT", 1.5, 0.48);
    } else {
      this.score += this.goodPoints;
      this.goodCount += 1;
      this.lastJudgment = "GOOD";
      this.startLanePulse(lane, 1.15);
      this.showJudgment("GOOD", 1.3, 0.40);
    }

    this.refreshScoreText();
  }

  private updateActiveNotes(): void {
    const remaining: ActiveFallingNote[] = [];

    for (const note of this.activeNotes) {
      if (
        !note.judged &&
        this.elapsedSeconds >
          note.targetTime + this.goodWindowSeconds
      ) {
        note.judged = true;
        note.releaseTime =
          this.elapsedSeconds + 0.1;

        this.missCount += 1;
        this.lastJudgment = "MISS";

        this.startLanePulse(note.lane, 0.85);
        this.showJudgment("MISS", 1.1, 0.32);
      }

      if (
        this.elapsedSeconds >= note.releaseTime
      ) {
        note.object.setEnabledInHierarchy(false);
        continue;
      }

      const duration =
        note.targetTime - note.spawnTime;

      if (duration <= 0) {
        note.object.setEnabledInHierarchy(false);
        continue;
      }

      const rawProgress =
        (this.elapsedSeconds - note.spawnTime) /
        duration;

      const progress = Math.max(
        0,
        Math.min(rawProgress, 1),
      );

      const x = this.getLaneCenter(note.lane);

      const y =
        this.startY +
        (this.targetY - this.startY) * progress;

      note.transform.anchoredPosition =
        new APJS.Vector2f(x, y);

      remaining.push(note);
    }

    this.activeNotes = remaining;
  }

  private showJudgment(
    label: string,
    peakScale: number,
    duration: number,
  ): void {
    if (
      !this.judgmentObject ||
      !this.judgmentText ||
      !this.judgmentTransform
    ) {
      return;
    }

    this.judgmentText.text = label;
    this.judgmentText.opacity = 1;

    if (label === "PERFECT") {
      this.judgmentText.color =
        new APJS.Color(0.65, 1, 0.25, 1);
      this.judgmentRotationAmplitude = 7;
    } else if (label === "GREAT") {
      this.judgmentText.color =
        new APJS.Color(0.2, 0.95, 1, 1);
      this.judgmentRotationAmplitude = 5;
    } else if (label === "GOOD") {
      this.judgmentText.color =
        new APJS.Color(1, 0.95, 0.35, 1);
      this.judgmentRotationAmplitude = 3;
    } else {
      this.judgmentText.color =
        new APJS.Color(1, 0.3, 0.3, 1);
      this.judgmentRotationAmplitude = 1.5;
    }

    this.judgmentPeakScale = peakScale;
    this.judgmentDuration = duration;
    this.judgmentElapsed = 0;
    this.judgmentTransform.scale =
      new APJS.Vector2f(
        this.judgmentBaseScale.x,
        this.judgmentBaseScale.y,
      );
    this.judgmentObject.setEnabledInHierarchy(true);
  }

  private updateJudgmentFeedback(dt: number): void {
    if (
      !this.judgmentObject ||
      !this.judgmentText ||
      !this.judgmentTransform ||
      this.judgmentElapsed >= this.judgmentDuration
    ) {
      return;
    }

    this.judgmentElapsed += dt;
    const progress = Math.min(
      this.judgmentElapsed / this.judgmentDuration,
      1,
    );
    const scaleWave = Math.sin(Math.PI * progress);
    const multiplier =
      1 + (this.judgmentPeakScale - 1) * scaleWave;

    this.judgmentTransform.scale = new APJS.Vector2f(
      this.judgmentBaseScale.x * multiplier,
      this.judgmentBaseScale.y * multiplier,
    );
    this.judgmentTransform.rotation =
      Math.sin(progress * Math.PI * 2) *
      this.judgmentRotationAmplitude *
      (1 - progress);
    this.judgmentText.opacity =
      progress < 0.55
        ? 1
        : Math.max(0, 1 - (progress - 0.55) / 0.45);

    if (progress >= 1) {
      this.hideJudgmentFeedback();
    }
  }

  private hideJudgmentFeedback(): void {
    this.judgmentElapsed = this.judgmentDuration;

    if (this.judgmentText) {
      this.judgmentText.opacity = 0;
      this.judgmentText.text = "";
    }

    if (this.judgmentTransform) {
      this.judgmentTransform.rotation = 0;
      this.judgmentTransform.scale = new APJS.Vector2f(
        this.judgmentBaseScale.x,
        this.judgmentBaseScale.y,
      );
    }

    if (this.judgmentObject) {
      this.judgmentObject.setEnabledInHierarchy(false);
    }
  }

  private startLanePulse(
    lane: number,
    peakScale: number,
  ): void {
    if (lane < 0 || lane > 3) {
      return;
    }

    this.lanePulses[lane] = {
      elapsed: 0,
      duration: 0.18,
      peakScale,
    };
  }

  private updateLanePulses(dt: number): void {
    for (let lane = 0; lane < 4; lane++) {
      const transform = this.laneTransforms[lane];

      if (!transform) {
        continue;
      }

      const pulse = this.lanePulses[lane];
      const base = this.laneBaseScales[lane];

      if (
        pulse.duration <= 0 ||
        pulse.elapsed >= pulse.duration
      ) {
        transform.scale =
          new APJS.Vector2f(base.x, base.y);
        continue;
      }

      pulse.elapsed += dt;

      const progress = Math.min(
        pulse.elapsed / pulse.duration,
        1,
      );

      const wave = Math.sin(Math.PI * progress);

      const multiplier =
        1 + (pulse.peakScale - 1) * wave;

      transform.scale = new APJS.Vector2f(
        base.x * multiplier,
        base.y * multiplier,
      );
    }
  }

  private getLaneCenter(lane: number): number {
    const laneWidth = this.playfieldWidth / 4;
    const leftEdge = -this.playfieldWidth / 2;

    return (
      leftEdge + laneWidth * (lane + 0.5)
    );
  }

  private recalculateTempo(): void {
    if (this.intervals.length === 0) {
      this.estimatedBpm = 0;
      this.stable = false;
      return;
    }

    const sorted = this.intervals
      .slice()
      .sort((a: number, b: number) => a - b);

    const middle = Math.floor(sorted.length / 2);

    const median =
      sorted.length % 2 === 1
        ? sorted[middle]
        : (sorted[middle - 1] +
            sorted[middle]) /
          2;

    this.estimatedBpm = 60 / median;

    /*
     * Once notes are running, the seeded internal clock is authoritative.
     * Later detector noise must not return the UI to "Listening...".
     */
    if (this.chartStarted) {
      this.stable = true;
      return;
    }

    const intervalsNeeded = Math.max(
      1,
      Math.floor(this.beatsRequiredToStart) - 1,
    );

    if (this.intervals.length < intervalsNeeded) {
      this.stable = false;
      return;
    }

    let consistentCount = 0;

    for (const interval of this.intervals) {
      const relativeError =
        Math.abs(interval - median) / median;

      if (relativeError <= 0.2) {
        consistentCount += 1;
      }
    }

    this.stable =
      this.intervals.length <= 2 ||
      consistentCount >=
        Math.ceil(this.intervals.length * 0.8);
  }

  private refreshScoreText(): void {
    if (!this.scoreText) {
      return;
    }

    if (!this.hasStartedGame) {
      this.scoreText.text = "Select Song";
      return;
    }

    if (this.gameRunning && !this.chartStarted) {
      this.scoreText.text = "Listening...";
      return;
    }

    this.scoreText.text = "Score: " + this.score;
  }

  private updateStatus(beat: number): void {
    if (!this.poolInitialized) {
      this.status = "Creating note pool...";
      return;
    }

    if (!this.hasStartedGame) {
      this.status = "Select Song";
      return;
    }

    if (!this.gameRunning) {
      this.status =
        "Finished | Score:" + this.score;
      return;
    }

    if (!this.acceptingNewNotes) {
      this.status =
        "Finishing " +
        Math.max(
          0,
          this.endingPoseSeconds - this.postSongElapsed,
        ).toFixed(1) +
        "s | Score:" +
        this.score;
      return;
    }

    if (!this.chartStarted) {
      this.status =
        "Listening " +
        this.detectedBeatCount +
        "/" +
        Math.max(2, Math.floor(this.beatsRequiredToStart));
      return;
    }

    this.status =
      "Beat:" +
      beat +
      " BPM:" +
      this.estimatedBpm.toFixed(1) +
      " Score:" +
      this.score +
      " Last:" +
      this.lastJudgment;
  }
}
