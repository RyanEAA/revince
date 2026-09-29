@customNode()
export class AnkleLaneFeedback extends BasicScriptNode {
  @input()
  public leftAnklePosition!: APJS.Vector2f;

  @input()
  public rightAnklePosition!: APJS.Vector2f;

  @input()
  public leftDetected: boolean = false;

  @input()
  public rightDetected: boolean = false;

  @input()
  public screenWidth: number = 720;

  /*
   * Normalized playfield boundaries.
   *
   * For a centered 600-pixel playfield on a 720-pixel screen:
   * left  = 60 / 720  = 0.0833
   * right = 660 / 720 = 0.9167
   */
  @input()
  public playfieldLeft: number = 0.0833;

  @input()
  public playfieldRight: number = 0.9167;

  @input()
  public lane0Object!: APJS.SceneObject;

  @input()
  public lane1Object!: APJS.SceneObject;

  @input()
  public lane2Object!: APJS.SceneObject;

  @input()
  public lane3Object!: APJS.SceneObject;

  @output()
  public leftLane: number = -1;

  @output()
  public rightLane: number = -1;

  @output()
  public trackingActive: boolean = false;

  @output()
  public status: string = "No ankles detected";

  private previousStates: boolean[] = [
    false,
    false,
    false,
    false,
  ];

  private firstUpdate: boolean = true;

  public execute(): void {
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

    const occupied: boolean[] = [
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

    const laneObjects: APJS.SceneObject[] = [
      this.lane0Object,
      this.lane1Object,
      this.lane2Object,
      this.lane3Object,
    ];

    for (let lane = 0; lane < 4; lane++) {
      if (
        this.firstUpdate ||
        occupied[lane] !== this.previousStates[lane]
      ) {
        this.setLaneColor(
          laneObjects[lane],
          occupied[lane],
        );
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

  private calculateLane(normalizedX: number): number {
    if (
      normalizedX < this.playfieldLeft ||
      normalizedX > this.playfieldRight
    ) {
      return -1;
    }

    const width =
      this.playfieldRight - this.playfieldLeft;

    if (width <= 0) {
      return -1;
    }

    const positionInsidePlayfield =
      (normalizedX - this.playfieldLeft) / width;

    const lane = Math.floor(
      positionInsidePlayfield * 4,
    );

    return Math.max(0, Math.min(lane, 3));
  }

  private setLaneColor(
    object: APJS.SceneObject,
    occupied: boolean,
  ): void {
    if (!object) {
      return;
    }

    const neutralColor = new APJS.Color(
      1.0,
      1.0,
      1.0,
      0.4,
    );

    const activeColor = new APJS.Color(
      0.1,
      0.9,
      1.0,
      1.0,
    );

    const color = occupied
      ? activeColor
      : neutralColor;

    const image = object.getComponent(
      "Image",
    ) as APJS.Image;

    if (image) {
      image.color = color;
      return;
    }

    const text = object.getComponent(
      "Text",
    ) as APJS.Text;

    if (text) {
      text.color = color;
    }
  }
}