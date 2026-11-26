// The valley the plane flies through: an analytic heightfield, a winding course
// centreline and river, and the rings, obstacles and runways of the three sorties.
// Everything is a pure function of (seed, position), so the same seed always
// builds the same valley and the same course.
import { OBSTACLE, RING, RUNWAY } from './config.js';
import { hashRandom } from './random.js';

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The course centreline's lateral offset, in feet, at distance z along the course. */
export function courseX(z, phases) {
  return 320 * Math.sin(z * 0.00032 + phases[0]) + 140 * Math.sin(z * 0.0009 + phases[1]);
}

/** The river's lateral offset, in feet, at distance z. */
export function riverX(z, phases) {
  return 430 * Math.sin(z * 0.00021 + phases[2]) + 150 * Math.sin(z * 0.0006 + phases[3]);
}

/** Terrain height, in feet, at lateral x and course distance z. */
export function terrainHeight(x, z, course) {
  const cx = courseX(z, course.phases);
  const off = Math.abs(x - cx);
  let h = 46;
  h += 62 * Math.sin(z * 0.0009 + 1.7) * Math.sin(x * 0.0011 + 0.6);
  h += 46 * Math.sin(z * 0.0021 + x * 0.0007 + 2.0);
  h += 118 * Math.sin(z * 0.00045 + 2.2) * Math.sin(x * 0.0005 + 1.1);
  // Valley walls rise steeply beyond the flyable corridor.
  h += 760 * smoothstep(720, 1750, off);
  // The river carves a low channel.
  const rx = riverX(z, course.phases);
  h -= 26 * Math.max(0, 1 - Math.abs(x - rx) / 70);
  // A runway is a flat pad.
  for (let i = 0; i < course.runways.length; i += 1) {
    const r = course.runways[i];
    if (Math.abs(z - r.z) < RUNWAY.length / 2 + 160 && Math.abs(x - r.x) < RUNWAY.halfWidth + 60) {
      const edge = smoothstep(RUNWAY.length / 2, RUNWAY.length / 2 + 160, Math.abs(z - r.z));
      const side = smoothstep(RUNWAY.halfWidth, RUNWAY.halfWidth + 60, Math.abs(x - r.x));
      h = 46 + (h - 46) * Math.max(edge, side);
    }
  }
  return Math.min(940, Math.max(30, h));
}

/** Build the whole course for a seed: phases, rings, fuel rings, obstacles, runways. */
export function createCourse(seed) {
  const phases = [
    hashRandom(seed, 1) * Math.PI * 2,
    hashRandom(seed, 2) * Math.PI * 2,
    hashRandom(seed, 3) * Math.PI * 2,
    hashRandom(seed, 4) * Math.PI * 2,
  ];
  const rings = [];
  const obstacles = [];
  const runways = [];
  let z = 2600;
  let index = 10;
  for (let sortie = 0; sortie < 3; sortie += 1) {
    const count = RING.perSortie[sortie];
    for (let i = 0; i < count; i += 1) {
      const rz = z + i * RING.spacing;
      const fuel = i > 0 && i % 4 === 3;
      rings.push({
        x: courseX(rz, phases) + (hashRandom(seed, index) - 0.5) * 560,
        y: 210 + hashRandom(seed, index + 1) * 420,
        z: rz,
        fuel,
        passed: false,
        sortie,
      });
      index += 2;
    }
    z += count * RING.spacing + RING.runwayAfter;
    const runwayZ = z;
    runways.push({ x: courseX(runwayZ, phases), z: runwayZ, sortie, done: false });
    // Obstacles for this sortie: balloons drifting over the valley, rock spires.
    for (let i = 0; i < OBSTACLE.perSortie[sortie]; i += 1) {
      const oz = runwayZ - RING.runwayAfter + 1200 + hashRandom(seed, index) * (count * RING.spacing - 1600);
      const kind = hashRandom(seed, index + 1) < 0.55 ? 'balloon' : 'spire';
      obstacles.push({
        kind,
        x: courseX(oz, phases) + (hashRandom(seed, index + 2) - 0.5) * 900,
        y: kind === 'balloon' ? 260 + hashRandom(seed, index + 3) * 420 : 0,
        z: oz,
        hit: false,
      });
      index += 4;
    }
    z = runwayZ + RUNWAY.length + 2400;
  }
  return { seed, phases, rings, obstacles, runways, totalRings: rings.length };
}
