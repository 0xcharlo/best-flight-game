// The game's rules and state, with no drawing and no browser in it: the plane's
// flight model (throttle, pitch, bank, heading, fuel), the rings and obstacles
// of the course, the three sorties, touch-and-go landings, score, lives and
// level. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns.
import { FUEL, KNOT_TO_FPS, LIVES, OBSTACLE, PLANE, RING, RUNWAY, WIND } from './config.js';
import { createCourse, courseX, riverX, terrainHeight } from './terrain.js';
import { hashRandom } from './random.js';

export const EVENT_RING = 1;
export const EVENT_FUEL_RING = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_TOUCHDOWN = 16;
export const EVENT_SORTIE = 32;
export const EVENT_LOW_FUEL = 64;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function deg2rad(deg) {
  return (deg * Math.PI) / 180;
}

export function createWorld(seed) {
  const course = createCourse(seed);
  const plane = {
    x: 0, y: 420, z: 0,
    heading: 0, bank: 0, pitch: 0,
    speed: 0, throttle: 0, fuel: FUEL.max,
    invulnerable: 0, airborne: false,
  };
  const state = {
    plane, course,
    score: 0, lives: LIVES, sortie: 0,
    ringsHit: 0, ringsTotal: course.totalRings,
    elapsed: 0, wind: 0, windTime: 0,
    message: '', messageUntil: 0,
    respawnZ: 0, respawnX: 0,
    lowFuelWarned: false,
    over: false,
  };

  function sortieRingsHit() {
    let n = 0;
    for (const ring of course.rings) if (ring.sortie === state.sortie && ring.passed) n += 1;
    return n;
  }

  function sortieRingCount() {
    return RING.perSortie[state.sortie] || 0;
  }

  function reset() {
    plane.x = courseX(0, course.phases);
    plane.y = terrainHeight(plane.x, 0, course) + 6;
    plane.z = 0;
    plane.heading = 0;
    plane.bank = 0;
    plane.pitch = 0;
    plane.speed = 0;
    plane.throttle = 0;
    plane.fuel = FUEL.max;
    plane.invulnerable = 0;
    plane.airborne = false;
    for (const ring of course.rings) ring.passed = false;
    for (const obstacle of course.obstacles) obstacle.hit = false;
    for (const runway of course.runways) runway.done = false;
    state.score = 0;
    state.lives = LIVES;
    state.sortie = 0;
    state.ringsHit = 0;
    state.elapsed = 0;
    state.wind = 0;
    state.windTime = 0;
    state.message = '';
    state.messageUntil = 0;
    state.respawnZ = 0;
    state.respawnX = plane.x;
    state.lowFuelWarned = false;
    state.over = false;
  }

  function crash(events) {
    state.lives -= 1;
    plane.invulnerable = PLANE.invulnerable;
    if (state.lives <= 0) {
      state.over = true;
      return events | EVENT_HIT | EVENT_OVER;
    }
    // Respawn at the last ring passed (or the start), wings level, engine idling.
    plane.x = state.respawnX;
    plane.z = state.respawnZ;
    plane.y = Math.max(420, terrainHeight(plane.x, plane.z, course) + 320);
    plane.heading = 0;
    plane.bank = 0;
    plane.pitch = 0;
    plane.speed = 120;
    plane.throttle = 0.55;
    plane.fuel = Math.max(FUEL.respawn, plane.fuel);
    state.message = 'Crash! Back in the air.';
    state.messageUntil = state.elapsed + 2.5;
    return events | EVENT_HIT;
  }

  /**
   * One fixed step. `controls` is { pitch: -1..1, roll: -1..1, throttle: -1..1 }.
   * With `harmless` set (the title screen's backdrop) the plane flies on its own
   * and nothing scores, hits or ends the game.
   */
  function step(dt, controls, harmless) {
    let events = 0;
    state.elapsed += dt;

    // Wind: a slow crosswind per sortie, gusting with time.
    const windBase = WIND.perSortie[state.sortie] || 0;
    state.windTime += dt;
    state.wind = windBase * (0.6 + 0.4 * Math.sin(state.windTime * 0.35) + 0.3 * Math.sin(state.windTime * 1.1));
    plane.x += state.wind * dt;

    // Throttle chases the input; speed chases the throttle's target.
    plane.throttle = clamp(plane.throttle + controls.throttle * 0.5 * dt, 0, 1);
    const targetSpeed = PLANE.minSpeed + plane.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    const rate = targetSpeed > plane.speed ? PLANE.accel : PLANE.decel;
    plane.speed += clamp(targetSpeed - plane.speed, -rate * dt, rate * dt);
    // Banking bleeds speed: turn discipline matters.
    plane.speed = Math.max(PLANE.minSpeed * 0.6, plane.speed - Math.abs(plane.bank) * PLANE.bankDrag * dt);

    // Pitch and bank chase the inputs; heading follows the bank.
    plane.pitch = clamp(plane.pitch + (controls.pitch - plane.pitch) * Math.min(1, 6 * dt), -1, 1);
    const bankTarget = controls.roll * PLANE.maxBank;
    plane.bank += clamp(bankTarget - plane.bank, -PLANE.bankRate * dt, PLANE.bankRate * dt);
    plane.heading += plane.bank * PLANE.turnRate * (plane.speed / 140) * dt;
    if (plane.heading >= 360) plane.heading -= 360;
    if (plane.heading < 0) plane.heading += 360;

    // Climb and descend. On the runway the plane rolls until it is fast enough
    // to rotate; once airborne, ground contact is a crash.
    const ground = terrainHeight(plane.x, plane.z, course);
    const climb = plane.pitch * (PLANE.climbBase + plane.speed * PLANE.climbPerKnot);
    const onGround = plane.y <= ground + 7;
    if (onGround) {
      plane.y = ground + 6;
      if (plane.speed > 85 && plane.pitch > 0.15) plane.y += climb * dt * 0.6;
    } else {
      plane.y += climb * dt;
    }
    plane.y = clamp(plane.y, 30, 3200);
    if (plane.y > ground + 40) plane.airborne = true;

    // Move along the course.
    const speedFps = plane.speed * KNOT_TO_FPS;
    const h = deg2rad(plane.heading);
    plane.x += Math.sin(h) * speedFps * dt;
    plane.z += Math.cos(h) * speedFps * dt;

    // Fuel burns with throttle; empty tanks quit the engine.
    if (plane.airborne) {
      plane.fuel -= (FUEL.burnIdle + plane.throttle * (FUEL.burnFull - FUEL.burnIdle)) * dt;
      if (plane.fuel <= 0) {
        plane.fuel = 0;
        plane.throttle = Math.min(plane.throttle, 0.12);
        if (!state.lowFuelWarned) {
          state.lowFuelWarned = true;
          state.message = 'OUT OF FUEL — glide to the runway!';
          state.messageUntil = state.elapsed + 3;
          events |= EVENT_LOW_FUEL;
        }
      } else if (plane.fuel < 20 && !state.lowFuelWarned) {
        state.lowFuelWarned = true;
        state.message = 'LOW FUEL — chase a green ring!';
        state.messageUntil = state.elapsed + 2.5;
        events |= EVENT_LOW_FUEL;
      } else if (plane.fuel > 30) {
        state.lowFuelWarned = false;
      }
    }
    if (plane.invulnerable > 0) plane.invulnerable = Math.max(0, plane.invulnerable - dt);

    if (harmless) return events;

    // Rings: flying through one scores; a green one also refuels. A ring flown
    // past comes back ahead, so a missed ring never soft-locks the sortie.
    for (let i = 0; i < course.rings.length; i += 1) {
      const ring = course.rings[i];
      if (ring.passed || ring.sortie !== state.sortie) continue;
      const dz = plane.z - ring.z;
      if (dz > 1500) {
        ring.respawns = (ring.respawns || 0) + 1;
        const salt = i * 31 + ring.respawns * 7;
        ring.z = plane.z + 2200;
        ring.x = courseX(ring.z, course.phases) + (hashRandom(course.seed, salt) - 0.5) * 560;
        ring.y = 210 + hashRandom(course.seed, salt + 1) * 420;
        state.message = 'Missed a ring — it is back ahead';
        state.messageUntil = state.elapsed + 1.6;
        continue;
      }
      if (dz < -PLANE.radius || dz > PLANE.radius) continue;
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      if (dx * dx + dy * dy < RING.radius * RING.radius) {
        ring.passed = true;
        state.ringsHit += 1;
        if (ring.fuel) {
          plane.fuel = Math.min(FUEL.max, plane.fuel + FUEL.ringRefill);
          state.score += RING.fuelPoints;
          state.message = `Fuel ring! +${RING.fuelPoints} — fuel topped up`;
          events |= EVENT_FUEL_RING;
        } else {
          state.score += RING.points;
          state.message = `Ring! +${RING.points}`;
          events |= EVENT_RING;
        }
        state.messageUntil = state.elapsed + 1.6;
        state.respawnX = ring.x;
        state.respawnZ = ring.z;
      }
    }

    // Obstacles: balloons and rock spires cost a life on contact.
    if (plane.invulnerable === 0) {
      for (let i = 0; i < course.obstacles.length; i += 1) {
        const ob = course.obstacles[i];
        if (ob.hit) continue;
        const dz = plane.z - ob.z;
        if (dz < -OBSTACLE.hitRadius || dz > OBSTACLE.hitRadius) continue;
        const oy = ob.kind === 'spire' ? terrainHeight(ob.x, ob.z, course) + 90 : ob.y;
        const dx = plane.x - ob.x;
        const dy = plane.y - oy;
        if (dx * dx + dy * dy < OBSTACLE.hitRadius * OBSTACLE.hitRadius) {
          ob.hit = true;
          return crash(events);
        }
      }
    }

    // Terrain: flying into a ridge ends the run.
    if (plane.y <= ground + 6 && plane.airborne) {
      return crash(events);
    }

    // Runway touch-and-go: low and slow over the runway refuels and starts the
    // next sortie — but only once the sortie's rings are all flown. Fly past it
    // and the next approach is set up further ahead.
    const runway = course.runways[state.sortie];
    if (runway && !runway.done && plane.z > runway.z + RUNWAY.length) {
      runway.z = plane.z + 3000;
      runway.x = courseX(runway.z, course.phases);
      state.message = 'Missed the runway — next approach ahead';
      state.messageUntil = state.elapsed + 2;
    }
    if (runway && !runway.done && sortieRingsHit() >= sortieRingCount()) {
      const dz = plane.z - runway.z;
      if (Math.abs(dz) < RUNWAY.length / 2 && Math.abs(plane.x - runway.x) < RUNWAY.halfWidth + 30) {
        if (plane.y < RUNWAY.maxAltitude && plane.speed < RUNWAY.maxSpeed) {
          runway.done = true;
          plane.fuel = FUEL.max;
          state.score += RUNWAY.points;
          state.message = `Touch and go! +${RUNWAY.points} — fuel full`;
          state.messageUntil = state.elapsed + 2.5;
          events |= EVENT_TOUCHDOWN;
          if (state.sortie < 2) {
            state.sortie += 1;
            state.score += RUNWAY.sortieBonus;
            events |= EVENT_SORTIE;
          } else {
            // Third sortie complete: the flight is won; keep flying, score only.
            state.message = 'All sorties complete! Free flight — enjoy the valley';
            state.sortie = 2;
          }
        }
      }
    }

    return events;
  }

  reset();
  return {
    state, reset, step,
    sortieRingsHit, sortieRingCount,
    courseX: (z) => courseX(z, course.phases),
    riverX: (z) => riverX(z, course.phases),
    groundAt: (x, z) => terrainHeight(x, z, course),
  };
}
