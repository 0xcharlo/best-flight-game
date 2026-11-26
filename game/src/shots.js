// The screenshot scenes behind ?shot=start|play|end. Each one flies the real
// rules forward from a fresh world for a fixed time, steered by a simple
// autopilot (chase the next ring: pitch toward its altitude, bank toward its
// line, hold throttle, climb away from rising ground), so the frame is what a
// real flight looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 30;
const END_LIMIT_SECONDS = 600;
/** How far ahead, in feet, the autopilot looks for rising ground. */
const LOOKAHEAD = 900;

/**
 * Steer toward the next ring of the current sortie, or hold the course line
 * when none is ahead. Bearing-based pursuit: the bank follows the bearing
 * error to the target, so the plane straightens out instead of spiralling.
 * `careful` pilots also climb away from rising ground and ease off near the
 * dirt; a careless one flies flat out and gets caught. Throttle is a rate
 * input, so it is driven toward a cruise setting. Takes the world object
 * (state, groundAt, courseX live on it).
 */
export function autopilot(world, careful) {
  const state = world.state;
  const plane = state.plane;
  let ring = null;
  for (const r of state.course.rings) {
    if (!r.passed && r.sortie === state.sortie && r.z > plane.z) {
      ring = r;
      break;
    }
  }
  const targetX = ring ? ring.x : world.courseX(plane.z + 1500);
  const targetY = ring ? ring.y : 420;
  const targetZ = ring ? ring.z : plane.z + 1500;
  const dx = targetX - plane.x;
  const dz = Math.max(50, targetZ - plane.z);
  const bearing = (Math.atan2(dx, dz) * 180) / Math.PI;
  let err = bearing - plane.heading;
  while (err > 180) err -= 360;
  while (err < -180) err += 360;
  let roll = Math.max(-1, Math.min(1, err / 22));
  let pitch = Math.max(-1, Math.min(1, (targetY - plane.y) / 220));
  if (careful) {
    // Rising ground ahead: climb out early, and never dive at the dirt.
    const ahead = world.groundAt(plane.x, plane.z + LOOKAHEAD);
    const groundNow = world.groundAt(plane.x, plane.z);
    if (ahead > plane.y - 130) pitch = Math.max(pitch, 0.8);
    if (plane.y < groundNow + 130) pitch = Math.max(pitch, 0.6);
    if (plane.y > 900) pitch = Math.min(pitch, -0.3);
  } else {
    // Careless: chases the rings but sinks steadily and never watches the
    // ground — it scores a ring or two first, then the valley catches it,
    // which is what the end scene is for.
    pitch = Math.max(-1, Math.min(1, pitch * 0.8 - 0.45));
    roll = Math.max(-0.6, Math.min(0.6, roll));
  }
  const targetThrottle = careful ? 0.72 : 1;
  const throttle = Math.max(-1, Math.min(1, (targetThrottle - plane.throttle) * 4));
  return { pitch, roll, throttle };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Title scene: take off and climb gently over the runway at dawn.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { pitch: 0.55, roll: 0, throttle: 1 }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const careful = name !== 'end';
  for (let i = 0; i < limit / STEP; i += 1) {
    const controls = autopilot(world, careful);
    if (world.step(STEP, controls, false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
