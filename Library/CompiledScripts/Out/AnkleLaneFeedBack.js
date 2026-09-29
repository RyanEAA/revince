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
exports.AnkleLaneFeedback = void 0;
let AnkleLaneFeedback = class AnkleLaneFeedback extends BasicScriptNode {
    constructor() {
        super(...arguments);
        this.leftDetected = false;
        this.rightDetected = false;
        this.screenWidth = 720;
        /*
         * Normalized playfield boundaries.
         *
         * For a centered 600-pixel playfield on a 720-pixel screen:
         * left  = 60 / 720  = 0.0833
         * right = 660 / 720 = 0.9167
         */
        this.playfieldLeft = 0.0833;
        this.playfieldRight = 0.9167;
        this.leftLane = -1;
        this.rightLane = -1;
        this.trackingActive = false;
        this.status = "No ankles detected";
        this.previousStates = [
            false,
            false,
            false,
            false,
        ];
        this.firstUpdate = true;
    }
    execute() {
        const leftX = this.leftAnklePosition
            ? this.leftAnklePosition.x
            : 0;
        const rightX = this.rightAnklePosition
            ? this.rightAnklePosition.x
            : 0;
        this.leftLane = this.leftDetected
            ? this.calculateLane(leftX)
            : -1;
        this.rightLane = this.rightDetected
            ? this.calculateLane(rightX)
            : -1;
        this.trackingActive =
            this.leftLane >= 0 || this.rightLane >= 0;
        const occupied = [
            false,
            false,
            false,
            false,
        ];
        if (this.leftLane >= 0) {
            occupied[this.leftLane] = true;
        }
        if (this.rightLane >= 0) {
            occupied[this.rightLane] = true;
        }
        const laneObjects = [
            this.lane0Object,
            this.lane1Object,
            this.lane2Object,
            this.lane3Object,
        ];
        for (let lane = 0; lane < 4; lane++) {
            if (this.firstUpdate ||
                occupied[lane] !== this.previousStates[lane]) {
                this.setLaneColor(laneObjects[lane], occupied[lane]);
            }
        }
        this.previousStates = occupied;
        this.firstUpdate = false;
        this.status =
            "Left lane: " +
                this.leftLane +
                " | Right lane: " +
                this.rightLane;
    }
    calculateLane(normalizedX) {
        if (normalizedX < this.playfieldLeft ||
            normalizedX > this.playfieldRight) {
            return -1;
        }
        const width = this.playfieldRight - this.playfieldLeft;
        if (width <= 0) {
            return -1;
        }
        const positionInsidePlayfield = (normalizedX - this.playfieldLeft) / width;
        const lane = Math.floor(positionInsidePlayfield * 4);
        return Math.max(0, Math.min(lane, 3));
    }
    setLaneColor(object, occupied) {
        if (!object) {
            return;
        }
        const neutralColor = new APJS.Color(1.0, 1.0, 1.0, 0.4);
        const activeColor = new APJS.Color(0.1, 0.9, 1.0, 1.0);
        const color = occupied
            ? activeColor
            : neutralColor;
        const image = object.getComponent("Image");
        if (image) {
            image.color = color;
            return;
        }
        const text = object.getComponent("Text");
        if (text) {
            text.color = color;
        }
    }
};
__decorate([
    input()
], AnkleLaneFeedback.prototype, "leftAnklePosition", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "rightAnklePosition", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "leftDetected", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "rightDetected", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "screenWidth", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "playfieldLeft", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "playfieldRight", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "lane0Object", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "lane1Object", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "lane2Object", void 0);
__decorate([
    input()
], AnkleLaneFeedback.prototype, "lane3Object", void 0);
__decorate([
    output()
], AnkleLaneFeedback.prototype, "leftLane", void 0);
__decorate([
    output()
], AnkleLaneFeedback.prototype, "rightLane", void 0);
__decorate([
    output()
], AnkleLaneFeedback.prototype, "trackingActive", void 0);
__decorate([
    output()
], AnkleLaneFeedback.prototype, "status", void 0);
AnkleLaneFeedback = __decorate([
    customNode()
], AnkleLaneFeedback);
exports.AnkleLaneFeedback = AnkleLaneFeedback;
