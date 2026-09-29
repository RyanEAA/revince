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
  public startY: number = 400;

  @input()
  public targetY: number = -400;

  @input()
  public playfieldWidth: number = 600;

  @input()
  public travelBeats: number = 4;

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
  public perfectWindowSeconds: number = 0.12;

  @input()
  public goodWindowSeconds: number = 0.25;

  @input()
  public perfectPoints: number = 1000;

  @input()
  public goodPoints: number = 500;

  @input()
  public endingPoseSeconds: number = 3;

  // UI objects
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
  private lastGeneratedLane: number = -1;

  private gameRunning: boolean = false;
  private hasStartedGame: boolean = false;
  private previousRecordingActive: boolean = false;

  private footInputInitialized: boolean = false;
  private previousLeftLane: number = -1;
  private previousRightLane: number = -1;

  private scoreText: APJS.Text | null = null;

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

    this.updateRecordingState();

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
    this.hasStartedGame = true;

    this.elapsedSeconds = 0;
    this.previousBeatValue = -1;
    this.previousBeatTime = -1;

    this.intervals = [];
    this.estimatedBpm = 0;
    this.stable = false;

    this.chartStarted = false;
    this.lastGeneratedLane = -1;
    this.generatedNoteCount = 0;

    this.score = 0;
    this.perfectCount = 0;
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

    this.clearActiveNotes();
    this.resetLanePulses();

    this.activeNoteCount = 0;
    this.status = "Finished | Score:" + this.score;
    this.refreshScoreText();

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

  private observeBeat(beat: number): void {
    const now = this.elapsedSeconds;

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

    /*
     * Anchor the deterministic chart to the first stable
     * downbeat instead of beginning at an arbitrary beat.
     */
    if (!this.chartStarted) {
      if (this.stable && beat === 1) {
        this.chartStarted = true;
        this.generatedNoteCount = 0;
        this.lastGeneratedLane = -1;
      } else {
        return;
      }
    }

    if (this.estimatedBpm <= 0) {
      return;
    }

    const beatInterval = 60 / this.estimatedBpm;
    const travelDuration =
      beatInterval * this.travelBeats;

    const lane = this.nextDeterministicLane();

    this.spawnNote(
      lane,
      now,
      now + travelDuration,
    );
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
    } else {
      this.score += this.goodPoints;
      this.goodCount += 1;
      this.lastJudgment = "GOOD";
      this.startLanePulse(lane, 1.15);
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

    if (this.intervals.length < 5) {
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

    if (this.gameRunning && !this.stable) {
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

    if (!this.stable) {
      this.status =
        "Listening " +
        this.intervals.length +
        "/5";
      return;
    }

    if (!this.chartStarted) {
      this.status =
        "BPM " +
        this.estimatedBpm.toFixed(1) +
        " | Waiting for beat 1";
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
