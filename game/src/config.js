// Every tuning number and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. World units are feet: altitude in feet, speed in knots
// (1 knot = 1.6878 ft/s), distances along the course in feet.

export const FIELD = { width: 1280, height: 720, horizonY: 330 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const KNOT_TO_FPS = 1.6878;

export const PLANE = {
  /** Collision radius, in feet. */
  radius: 55,
  /** Seconds of invulnerability after a hit. */
  invulnerable: 2,
  /** Knots per second the speed chases its target. */
  accel: 14,
  decel: 24,
  /** Speed at throttle 0 and at throttle 1, in knots. */
  minSpeed: 55,
  maxSpeed: 225,
  /** Climb rate at full pitch, feet per second, scaled a little by speed. */
  climbBase: 55,
  climbPerKnot: 0.55,
  /** Bank angle at full roll input, in radians. */
  maxBank: 0.62,
  /** How fast the bank chases the input, radians per second. */
  bankRate: 2.6,
  /** Turn rate at full bank, degrees per second at 140 knots. */
  turnRate: 24,
  /** Knots bled per second at full bank (turn discipline matters). */
  bankDrag: 7,
};

export const LIVES = 3;

export const FUEL = {
  max: 100,
  /** Units burned per second at throttle 0 / 1. */
  burnIdle: 0.22,
  burnFull: 0.9,
  /** Fuel a green fuel ring gives back. */
  ringRefill: 35,
  /** Fuel left when respawning after a crash. */
  respawn: 45,
};

export const RING = {
  radius: 95,
  points: 100,
  fuelPoints: 50,
  /** Rings per sortie, sortie 1..3. */
  perSortie: [8, 10, 12],
  /** Feet between one ring and the next. */
  spacing: 2600,
  /** Feet after a sortie's last ring before its runway. */
  runwayAfter: 3200,
};

export const RUNWAY = {
  length: 1200,
  halfWidth: 90,
  /** Touch-and-go counts below this altitude above the runway (feet). */
  maxAltitude: 190,
  /** ...and below this speed (knots). */
  maxSpeed: 165,
  points: 500,
  sortieBonus: 250,
};

export const OBSTACLE = {
  /** Balloons and spires per sortie. */
  perSortie: [6, 9, 12],
  /** Collision radius in feet (plane + obstacle). */
  hitRadius: 95,
};

export const WIND = {
  /** Crosswind strength per sortie, feet per second. */
  perSortie: [4, 12, 24],
};

/** Seconds of play that end a sortie's ring run is not timed: sorties end on rings. */
export const LEVEL = { max: 3 };

export const PALETTE = {
  backdrop: '#0d1524',
  skyTop: '#274b7a',
  skyMid: '#7fa8c9',
  skyHorizon: '#f7c98b',
  sun: '#ffd98a',
  sunGlow: 'rgba(255, 214, 138, 0.35)',
  mountainFar: '#7d94b8',
  mountainMid: '#5d7599',
  mountainNear: '#46608a',
  valleyLow: '#5a8f4a',
  valleyHigh: '#7fae62',
  rock: '#8a6f56',
  snow: '#e8eef2',
  river: '#3f7fb8',
  riverLight: '#6fb0dd',
  runway: '#6b7280',
  runwayLine: '#f4f6f8',
  tree: '#2f5d33',
  cloud: 'rgba(255, 255, 255, 0.85)',
  ring: '#f2c94c',
  ringGlow: 'rgba(242, 201, 76, 0.5)',
  fuelRing: '#58d68d',
  fuelRingGlow: 'rgba(88, 214, 141, 0.5)',
  balloon: '#e5534b',
  balloonAlt: '#f2c94c',
  spire: '#5c4a3d',
  planeBody: '#eef1f5',
  planeTrim: '#d9392b',
  planeWing: '#dfe6ee',
  panel: 'rgba(16, 22, 34, 0.78)',
  panelEdge: '#3a4a63',
  text: '#eef1f5',
  amber: '#ffb347',
  cyan: '#4fc3f7',
  green: '#58d68d',
  red: '#ff6b5e',
  muted: '#9fb0c3',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'ridge-runner.best';
