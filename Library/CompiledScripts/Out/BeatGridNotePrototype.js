const {BasicScriptNode} = require('./BasicScriptNode');
const {
  customNode,
  component,
  input,
  output,
  serializeSceneObjectFlag,
  serializeProperty,
  label, readOnly, slider, spinBox, dropDown,
  textArea, header, showIf, tooltip, separator,
  space, groupBegin, groupEnd, disablePin,
} = require('./OrionDecorators');

"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BeatGridNotePrototype = void 0;
let BeatGridNotePrototype = class BeatGridNotePrototype extends BasicScriptNode {
    constructor() {
        super(...arguments);
        this.beatValue = 0;
        this.deltaTime = 0;
        this.startY = 520;
        this.targetY = -400;
        this.playfieldWidth = 600;
        this.travelBeats = 4;
        // Begin the internal chart clock after this many detected beats.
        this.beatsRequiredToStart = 3;
        this.poolSize = 16;
        this.chartSeed = 1337;
        // True while TikTok is recording.
        this.recordingActive = false;
        // Foot-tracking inputs
        this.leftLane = -1;
        this.rightLane = -1;
        this.trackingActive = false;
        // Scoring configuration
        this.perfectWindowSeconds = 0.10;
        this.goodWindowSeconds = 0.28;
        this.greatWindowSeconds = 0.18;
        this.perfectPoints = 1000;
        this.goodPoints = 500;
        this.greatPoints = 750;
        this.endingPoseSeconds = 5;
        // User-selected TikTok sound length, adjusted before recording.
        this.songDurationSeconds = 30;
        // Stop spawning this many seconds before the entered song ending.
        this.endingReserveSeconds = 5;
        /*
         * Sound Library does not expose the selected song duration or an
         * end pulse. This input receives Sound Library -> Volume Detection.
         * The quiet-audio fallback is deliberately configurable because a
         * long silent passage can otherwise look like the end of a song.
         */
        this.audioVolume = 0;
        this.enableQuietEndFallback = false;
        this.quietVolumeThreshold = 0.5;
        this.quietEndSeconds = 2.5;
        /* Optional future input for a genuine selected-song completion pulse. */
        this.songHasEnded = false;
        // Diagnostic/game outputs
        this.estimatedBpm = 0;
        this.stable = false;
        this.activeNoteCount = 0;
        this.generatedNoteCount = 0;
        this.score = 0;
        this.perfectCount = 0;
        this.greatCount = 0;
        this.goodCount = 0;
        this.missCount = 0;
        this.lastJudgment = "";
        this.status = "Listening for beats...";
        this.elapsedSeconds = 0;
        this.previousBeatValue = -1;
        this.previousBeatTime = -1;
        this.intervals = [];
        this.maximumIntervals = 9;
        this.poolInitialized = false;
        this.pool = [];
        this.activeNotes = [];
        this.chartStarted = false;
        this.detectedBeatCount = 0;
        this.nextNoteSpawnTime = -1;
        this.lastGeneratedLane = -1;
        this.gameRunning = false;
        this.acceptingNewNotes = false;
        this.postSongElapsed = 0;
        this.quietElapsed = 0;
        this.previousSongHasEnded = false;
        this.hasStartedGame = false;
        this.previousRecordingActive = false;
        this.selectedSongDuration = 30;
        this.activeSongDuration = 30;
        this.durationUiInitialized = false;
        this.gestureListenerInitialized = false;
        this.durationTextObject = null;
        this.durationText = null;
        this.footInputInitialized = false;
        this.previousLeftLane = -1;
        this.previousRightLane = -1;
        this.scoreText = null;
        this.judgmentObject = null;
        this.judgmentText = null;
        this.judgmentTransform = null;
        this.judgmentBaseScale = new APJS.Vector2f(1, 1);
        this.judgmentElapsed = 1;
        this.judgmentDuration = 0.42;
        this.judgmentPeakScale = 1;
        this.judgmentRotationAmplitude = 0;
        this.laneTransforms = [
            null,
            null,
            null,
            null,
        ];
        this.laneBaseScales = [
            new APJS.Vector2f(1, 1),
            new APJS.Vector2f(1, 1),
            new APJS.Vector2f(1, 1),
            new APJS.Vector2f(1, 1),
        ];
        this.lanePulses = [
            { elapsed: 1, duration: 0, peakScale: 1 },
            { elapsed: 1, duration: 0, peakScale: 1 },
            { elapsed: 1, duration: 0, peakScale: 1 },
            { elapsed: 1, duration: 0, peakScale: 1 },
        ];
        /*
         * Each array is one four-beat measure.
         * Selection between motifs is deterministic.
         */
        this.motifs = [
            [0, 1, 2, 3],
            [3, 2, 1, 0],
            [0, 2, 1, 3],
            [1, 0, 3, 2],
            [0, 1, 3, 2],
            [2, 3, 1, 0],
            [1, 2, 3, 1],
            [2, 1, 0, 2],
        ];
    }
    execute() {
        const dt = Math.max(0, Math.min(this.deltaTime, 0.1));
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
        const validBeat = roundedBeat >= 1 && roundedBeat <= 4;
        if (validBeat &&
            roundedBeat !== this.previousBeatValue) {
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
    updateRecordingState() {
        const recordingStarted = this.recordingActive &&
            !this.previousRecordingActive;
        const recordingStopped = !this.recordingActive &&
            this.previousRecordingActive;
        if (recordingStarted) {
            this.startNewGame();
        }
        else if (recordingStopped && this.gameRunning) {
            this.finishGame();
        }
        this.previousRecordingActive =
            this.recordingActive;
    }
    startNewGame() {
        this.clearActiveNotes();
        this.gameRunning = true;
        this.acceptingNewNotes = true;
        this.postSongElapsed = 0;
        this.quietElapsed = 0;
        this.previousSongHasEnded = this.songHasEnded;
        this.hasStartedGame = true;
        this.activeSongDuration = Math.max(10, Math.min(180, this.selectedSongDuration));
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
    finishGame() {
        this.gameRunning = false;
        this.acceptingNewNotes = false;
        this.clearActiveNotes();
        this.resetLanePulses();
        this.hideJudgmentFeedback();
        this.activeNoteCount = 0;
        this.status = "Finished | Score:" + this.score;
        this.refreshScoreText();
        this.setDurationControlsVisible(true);
        console.log("[BeatGrid] Game finished. Score: " +
            this.score);
    }
    clearActiveNotes() {
        for (const note of this.activeNotes) {
            note.object.setEnabledInHierarchy(false);
        }
        this.activeNotes = [];
    }
    resetLanePulses() {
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
    initializePool() {
        if (this.poolInitialized || !this.noteObject) {
            return;
        }
        const requestedSize = Math.max(4, Math.min(32, Math.floor(this.poolSize)));
        const noteImage = this.noteObject.getComponent("Image");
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
        console.log("[BeatGrid] Pool ready: " +
            this.pool.length +
            "/" +
            requestedSize);
    }
    bindFeedbackObjects() {
        if (!this.scoreText && this.scoreTextObject) {
            this.scoreText = this.scoreTextObject.getComponent("Text");
            if (this.scoreText) {
                this.refreshScoreText();
            }
        }
        this.createJudgmentFeedback();
        const laneObjects = [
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
            const transform = object.getComponent("ScreenTransform");
            if (!transform) {
                continue;
            }
            this.laneTransforms[lane] = transform;
            const scale = transform.scale;
            this.laneBaseScales[lane] =
                new APJS.Vector2f(scale.x, scale.y);
        }
    }
    createJudgmentFeedback() {
        if (this.judgmentObject) {
            return;
        }
        let object = null;
        let isDedicatedObject = false;
        if (this.judgmentTextObject) {
            object = this.judgmentTextObject;
            isDedicatedObject = true;
        }
        else if (this.scoreTextObject) {
            object = this.scoreTextObject.clone();
        }
        if (!object) {
            return;
        }
        const text = object.getComponent("Text");
        const transform = object.getComponent("ScreenTransform");
        if (!text || !transform) {
            object.setEnabledInHierarchy(false);
            return;
        }
        if (!isDedicatedObject) {
            object.parent = null;
            transform.anchors = new APJS.Vector4f(0.5, 0.5, 0.5, 0.5);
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
    initializeDurationControls() {
        if (this.durationUiInitialized ||
            !this.scoreTextObject) {
            return;
        }
        this.selectedSongDuration = Math.max(10, Math.min(180, Math.round(this.songDurationSeconds)));
        let durationDisplay = null;
        if (this.songDurationTextObject) {
            const sceneText = this.songDurationTextObject.getComponent("Text");
            if (sceneText) {
                durationDisplay = {
                    object: this.songDurationTextObject,
                    text: sceneText,
                };
            }
        }
        /* Backward-compatible fallback for projects without the new input. */
        if (!durationDisplay) {
            durationDisplay = this.createRootTextClone(this.getDurationLabel(), new APJS.Vector2f(0, 105), 52);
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
            APJS.EventManager.getGestureEmitter().on(APJS.GestureType.Tap, this.onDurationTap, this);
            this.gestureListenerInitialized = true;
        }
        this.durationUiInitialized = true;
        this.setDurationControlsVisible(!this.gameRunning);
    }
    createRootTextClone(label, position, fontSize) {
        const object = this.scoreTextObject.clone();
        const text = object.getComponent("Text");
        const transform = object.getComponent("ScreenTransform");
        if (!text || !transform) {
            object.setEnabledInHierarchy(false);
            return null;
        }
        object.parent = null;
        transform.anchors = new APJS.Vector4f(0.5, 0.5, 0.5, 0.5);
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
    onDurationTap(event) {
        if (this.gameRunning || this.recordingActive) {
            return;
        }
        const gesture = event.args[0];
        const point = gesture.endPoint;
        /* The minus and plus sit on the second centered text line. */
        if (point.y < 0.40 || point.y > 0.62) {
            return;
        }
        if (point.x >= 0.12 && point.x <= 0.43) {
            this.adjustSongDuration(-1);
        }
        else if (point.x >= 0.57 && point.x <= 0.88) {
            this.adjustSongDuration(1);
        }
    }
    adjustSongDuration(change) {
        this.selectedSongDuration = Math.max(10, Math.min(180, this.selectedSongDuration + change));
        this.songDurationSeconds = this.selectedSongDuration;
        if (this.durationText) {
            this.durationText.text = this.getDurationLabel();
        }
    }
    getDurationLabel() {
        return ("Song Length:\n- " +
            this.selectedSongDuration +
            "s +");
    }
    setDurationControlsVisible(visible) {
        const objects = [
            this.durationTextObject,
        ];
        for (const object of objects) {
            if (object) {
                object.setEnabledInHierarchy(visible);
            }
        }
    }
    updateSongEnding(dt) {
        if (!this.gameRunning) {
            this.previousSongHasEnded = this.songHasEnded;
            return;
        }
        const explicitEnd = this.songHasEnded && !this.previousSongHasEnded;
        this.previousSongHasEnded = this.songHasEnded;
        if (this.acceptingNewNotes) {
            const endingLead = Math.max(1, Math.min(this.endingReserveSeconds, this.activeSongDuration - 1));
            const spawnStopTime = this.activeSongDuration - endingLead;
            const reachedSpawnStop = this.elapsedSeconds >= spawnStopTime;
            const canMeasureQuiet = this.enableQuietEndFallback &&
                this.chartStarted &&
                this.estimatedBpm > 0;
            if (canMeasureQuiet &&
                this.audioVolume <= this.quietVolumeThreshold) {
                this.quietElapsed += dt;
            }
            else {
                this.quietElapsed = 0;
            }
            if (reachedSpawnStop ||
                explicitEnd ||
                (canMeasureQuiet &&
                    this.quietElapsed >= this.quietEndSeconds)) {
                this.beginPostSongGrace();
            }
        }
        else {
            this.postSongElapsed += dt;
            if (this.elapsedSeconds >= this.activeSongDuration ||
                this.postSongElapsed >= this.endingPoseSeconds) {
                this.finishGame();
            }
        }
    }
    beginPostSongGrace() {
        this.acceptingNewNotes = false;
        this.postSongElapsed = 0;
        this.quietElapsed = 0;
        this.status = "Finishing notes";
        console.log("[BeatGrid] Ending reserve started");
    }
    observeBeat(beat) {
        if (!this.acceptingNewNotes) {
            return;
        }
        const now = this.elapsedSeconds;
        this.detectedBeatCount += 1;
        if (this.previousBeatTime >= 0) {
            const interval = now - this.previousBeatTime;
            if (interval >= 0.18 && interval <= 1.5) {
                this.intervals.push(interval);
                if (this.intervals.length >
                    this.maximumIntervals) {
                    this.intervals.shift();
                }
            }
        }
        this.previousBeatTime = now;
        this.recalculateTempo();
        if (!this.chartStarted) {
            const requiredBeats = Math.max(2, Math.floor(this.beatsRequiredToStart));
            if (this.detectedBeatCount >= requiredBeats &&
                this.estimatedBpm > 0) {
                this.chartStarted = true;
                this.generatedNoteCount = 0;
                this.lastGeneratedLane = -1;
                this.nextNoteSpawnTime = now;
                this.stable = true;
            }
            else {
                return;
            }
        }
    }
    /*
     * Once the first beats establish a tempo, note generation is driven
     * by elapsed time rather than future detector pulses. Quiet passages
     * therefore do not pause or corrupt the deterministic chart.
     */
    updateChartClock() {
        if (!this.gameRunning ||
            !this.acceptingNewNotes ||
            !this.chartStarted ||
            this.estimatedBpm <= 0 ||
            this.nextNoteSpawnTime < 0) {
            return;
        }
        const beatInterval = 60 / this.estimatedBpm;
        const travelDuration = beatInterval * this.travelBeats;
        /* The cap prevents a frame hitch from exhausting the pool at once. */
        let spawnedThisFrame = 0;
        while (this.elapsedSeconds >= this.nextNoteSpawnTime &&
            spawnedThisFrame < 4) {
            const lane = this.nextDeterministicLane();
            const spawnTime = this.nextNoteSpawnTime;
            this.spawnNote(lane, spawnTime, spawnTime + travelDuration);
            this.nextNoteSpawnTime += beatInterval;
            spawnedThisFrame += 1;
        }
    }
    nextDeterministicLane() {
        const noteIndex = this.generatedNoteCount;
        const measureIndex = Math.floor(noteIndex / 4);
        const positionInMeasure = noteIndex % 4;
        const motifIndex = this.deterministicHash(measureIndex) %
            this.motifs.length;
        const motif = this.motifs[motifIndex];
        let lane = motif[positionInMeasure];
        /*
         * Deterministically prevent the final lane of one
         * measure from repeating as the first lane of the next.
         */
        if (lane === this.lastGeneratedLane) {
            const adjustment = (this.deterministicHash(noteIndex + 1000) % 3) +
                1;
            lane = (lane + adjustment) % 4;
        }
        this.lastGeneratedLane = lane;
        this.generatedNoteCount += 1;
        return lane;
    }
    deterministicHash(index) {
        let value = (Math.floor(this.chartSeed) ^
            Math.imul(index + 1, 374761393)) |
            0;
        value = Math.imul(value ^ (value >>> 13), 1274126177);
        value = value ^ (value >>> 16);
        return value >>> 0;
    }
    spawnNote(lane, spawnTime, targetTime) {
        const object = this.acquireNote();
        if (!object) {
            console.log("[BeatGrid] Pool exhausted");
            return;
        }
        const transform = object.getComponent("ScreenTransform");
        if (!transform) {
            object.setEnabledInHierarchy(false);
            return;
        }
        const x = this.getLaneCenter(lane);
        transform.anchoredPosition =
            new APJS.Vector2f(x, this.startY);
        const image = object.getComponent("Image");
        if (image) {
            image.color = this.getLaneNoteColor(lane);
        }
        object.setEnabledInHierarchy(true);
        this.activeNotes.push({
            object,
            transform,
            spawnTime,
            targetTime,
            releaseTime: targetTime +
                this.goodWindowSeconds +
                0.1,
            lane,
            judged: false,
        });
    }
    getLaneNoteColor(lane) {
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
    acquireNote() {
        for (const object of this.pool) {
            if (!object.enabled) {
                return object;
            }
        }
        return null;
    }
    processFootEntries() {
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
        if (this.leftLane >= 0 &&
            this.leftLane !== this.previousLeftLane) {
            this.attemptHit(this.leftLane);
        }
        if (this.rightLane >= 0 &&
            this.rightLane !== this.previousRightLane) {
            this.attemptHit(this.rightLane);
        }
        this.previousLeftLane = this.leftLane;
        this.previousRightLane = this.rightLane;
    }
    attemptHit(lane) {
        let closestNote = null;
        let closestDifference = Number.MAX_VALUE;
        for (const note of this.activeNotes) {
            if (note.judged || note.lane !== lane) {
                continue;
            }
            const difference = Math.abs(this.elapsedSeconds - note.targetTime);
            if (difference <= this.goodWindowSeconds &&
                difference < closestDifference) {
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
            new APJS.Vector2f(this.getLaneCenter(lane), this.targetY);
        if (closestDifference <=
            this.perfectWindowSeconds) {
            this.score += this.perfectPoints;
            this.perfectCount += 1;
            this.lastJudgment = "PERFECT";
            this.startLanePulse(lane, 1.3);
            this.showJudgment("PERFECT", 1.7, 0.56);
        }
        else if (closestDifference <= this.greatWindowSeconds) {
            this.score += this.greatPoints;
            this.greatCount += 1;
            this.lastJudgment = "GREAT";
            this.startLanePulse(lane, 1.23);
            this.showJudgment("GREAT", 1.5, 0.48);
        }
        else {
            this.score += this.goodPoints;
            this.goodCount += 1;
            this.lastJudgment = "GOOD";
            this.startLanePulse(lane, 1.15);
            this.showJudgment("GOOD", 1.3, 0.40);
        }
        this.refreshScoreText();
    }
    updateActiveNotes() {
        const remaining = [];
        for (const note of this.activeNotes) {
            if (!note.judged &&
                this.elapsedSeconds >
                    note.targetTime + this.goodWindowSeconds) {
                note.judged = true;
                note.releaseTime =
                    this.elapsedSeconds + 0.1;
                this.missCount += 1;
                this.lastJudgment = "MISS";
                this.startLanePulse(note.lane, 0.85);
                this.showJudgment("MISS", 1.1, 0.32);
            }
            if (this.elapsedSeconds >= note.releaseTime) {
                note.object.setEnabledInHierarchy(false);
                continue;
            }
            const duration = note.targetTime - note.spawnTime;
            if (duration <= 0) {
                note.object.setEnabledInHierarchy(false);
                continue;
            }
            const rawProgress = (this.elapsedSeconds - note.spawnTime) /
                duration;
            const progress = Math.max(0, Math.min(rawProgress, 1));
            const x = this.getLaneCenter(note.lane);
            const y = this.startY +
                (this.targetY - this.startY) * progress;
            note.transform.anchoredPosition =
                new APJS.Vector2f(x, y);
            remaining.push(note);
        }
        this.activeNotes = remaining;
    }
    showJudgment(label, peakScale, duration) {
        if (!this.judgmentObject ||
            !this.judgmentText ||
            !this.judgmentTransform) {
            return;
        }
        this.judgmentText.text = label;
        this.judgmentText.opacity = 1;
        if (label === "PERFECT") {
            this.judgmentText.color =
                new APJS.Color(0.65, 1, 0.25, 1);
            this.judgmentRotationAmplitude = 7;
        }
        else if (label === "GREAT") {
            this.judgmentText.color =
                new APJS.Color(0.2, 0.95, 1, 1);
            this.judgmentRotationAmplitude = 5;
        }
        else if (label === "GOOD") {
            this.judgmentText.color =
                new APJS.Color(1, 0.95, 0.35, 1);
            this.judgmentRotationAmplitude = 3;
        }
        else {
            this.judgmentText.color =
                new APJS.Color(1, 0.3, 0.3, 1);
            this.judgmentRotationAmplitude = 1.5;
        }
        this.judgmentPeakScale = peakScale;
        this.judgmentDuration = duration;
        this.judgmentElapsed = 0;
        this.judgmentTransform.scale =
            new APJS.Vector2f(this.judgmentBaseScale.x, this.judgmentBaseScale.y);
        this.judgmentObject.setEnabledInHierarchy(true);
    }
    updateJudgmentFeedback(dt) {
        if (!this.judgmentObject ||
            !this.judgmentText ||
            !this.judgmentTransform ||
            this.judgmentElapsed >= this.judgmentDuration) {
            return;
        }
        this.judgmentElapsed += dt;
        const progress = Math.min(this.judgmentElapsed / this.judgmentDuration, 1);
        const scaleWave = Math.sin(Math.PI * progress);
        const multiplier = 1 + (this.judgmentPeakScale - 1) * scaleWave;
        this.judgmentTransform.scale = new APJS.Vector2f(this.judgmentBaseScale.x * multiplier, this.judgmentBaseScale.y * multiplier);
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
    hideJudgmentFeedback() {
        this.judgmentElapsed = this.judgmentDuration;
        if (this.judgmentText) {
            this.judgmentText.opacity = 0;
            this.judgmentText.text = "";
        }
        if (this.judgmentTransform) {
            this.judgmentTransform.rotation = 0;
            this.judgmentTransform.scale = new APJS.Vector2f(this.judgmentBaseScale.x, this.judgmentBaseScale.y);
        }
        if (this.judgmentObject) {
            this.judgmentObject.setEnabledInHierarchy(false);
        }
    }
    startLanePulse(lane, peakScale) {
        if (lane < 0 || lane > 3) {
            return;
        }
        this.lanePulses[lane] = {
            elapsed: 0,
            duration: 0.18,
            peakScale,
        };
    }
    updateLanePulses(dt) {
        for (let lane = 0; lane < 4; lane++) {
            const transform = this.laneTransforms[lane];
            if (!transform) {
                continue;
            }
            const pulse = this.lanePulses[lane];
            const base = this.laneBaseScales[lane];
            if (pulse.duration <= 0 ||
                pulse.elapsed >= pulse.duration) {
                transform.scale =
                    new APJS.Vector2f(base.x, base.y);
                continue;
            }
            pulse.elapsed += dt;
            const progress = Math.min(pulse.elapsed / pulse.duration, 1);
            const wave = Math.sin(Math.PI * progress);
            const multiplier = 1 + (pulse.peakScale - 1) * wave;
            transform.scale = new APJS.Vector2f(base.x * multiplier, base.y * multiplier);
        }
    }
    getLaneCenter(lane) {
        const laneWidth = this.playfieldWidth / 4;
        const leftEdge = -this.playfieldWidth / 2;
        return (leftEdge + laneWidth * (lane + 0.5));
    }
    recalculateTempo() {
        if (this.intervals.length === 0) {
            this.estimatedBpm = 0;
            this.stable = false;
            return;
        }
        const sorted = this.intervals
            .slice()
            .sort((a, b) => a - b);
        const middle = Math.floor(sorted.length / 2);
        const median = sorted.length % 2 === 1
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
        const intervalsNeeded = Math.max(1, Math.floor(this.beatsRequiredToStart) - 1);
        if (this.intervals.length < intervalsNeeded) {
            this.stable = false;
            return;
        }
        let consistentCount = 0;
        for (const interval of this.intervals) {
            const relativeError = Math.abs(interval - median) / median;
            if (relativeError <= 0.2) {
                consistentCount += 1;
            }
        }
        this.stable =
            this.intervals.length <= 2 ||
                consistentCount >=
                    Math.ceil(this.intervals.length * 0.8);
    }
    refreshScoreText() {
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
    updateStatus(beat) {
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
                    Math.max(0, this.endingPoseSeconds - this.postSongElapsed).toFixed(1) +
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
};
__decorate([
    input()
], BeatGridNotePrototype.prototype, "beatValue", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "deltaTime", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "noteObject", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "startY", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "targetY", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "playfieldWidth", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "travelBeats", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "beatsRequiredToStart", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "poolSize", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "chartSeed", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "recordingActive", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "leftLane", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "rightLane", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "trackingActive", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "perfectWindowSeconds", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "goodWindowSeconds", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "greatWindowSeconds", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "perfectPoints", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "goodPoints", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "greatPoints", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "endingPoseSeconds", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "songDurationSeconds", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "endingReserveSeconds", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "audioVolume", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "enableQuietEndFallback", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "quietVolumeThreshold", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "quietEndSeconds", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "songHasEnded", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "songDurationTextObject", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "judgmentTextObject", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "scoreTextObject", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "lane0Object", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "lane1Object", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "lane2Object", void 0);
__decorate([
    input()
], BeatGridNotePrototype.prototype, "lane3Object", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "estimatedBpm", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "stable", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "activeNoteCount", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "generatedNoteCount", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "score", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "perfectCount", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "greatCount", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "goodCount", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "missCount", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "lastJudgment", void 0);
__decorate([
    output()
], BeatGridNotePrototype.prototype, "status", void 0);
BeatGridNotePrototype = __decorate([
    customNode()
], BeatGridNotePrototype);
exports.BeatGridNotePrototype = BeatGridNotePrototype;
