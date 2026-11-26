// Drawing only: the world's state and the current screen in, pixels out. A
// chase camera sits behind and above the plane; the valley ahead is drawn as
// projected terrain strips (a pseudo-3D ribbon), with a winding river, runways,
// golden rings, balloons and rock spires, then the plane itself in rear view,
// then the HUD: altitude, speed and heading on lit instruments, fuel and
// throttle, score, rings and lives. The 1280x720 playfield is scaled to fit
// the window and centred, the margin filled with the backdrop colour.
import { FIELD, FONT, LIVES, PALETTE, RING, RUNWAY } from './config.js';
import { courseX, riverX, terrainHeight } from './terrain.js';
import { hashRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FOCAL = 760;
const STRIP_STEP = 130;
const VIEW_AHEAD = 5200;
const PANEL = { width: 640, top: 140, line: 34, bottom: 74 };

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  /** Chase camera, recomputed from the plane at the start of every frame. */
  const cam = { x: 0, y: 0, z: 0, sinH: 0, cosH: 1 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    return fonts.get(size);
  }
  function text(value, x, y, size, color, align, glow) {
    context.font = font(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.shadowColor = glow || 'transparent';
    context.shadowBlur = glow ? 12 : 0;
    context.fillText(value, x, y);
    context.shadowBlur = 0;
  }
  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
  }

  /** Project a world point into field space; null when behind the camera. */
  function project(wx, wy, wz) {
    const dx = wx - cam.x;
    const dz = wz - cam.z;
    const fwd = dx * cam.sinH + dz * cam.cosH;
    if (fwd < 40) return null;
    const lat = dx * cam.cosH - dz * cam.sinH;
    return {
      x: FIELD.width / 2 + (lat * FOCAL) / fwd,
      y: FIELD.horizonY - ((wy - cam.y) * FOCAL) / fwd,
      scale: FOCAL / fwd,
      fwd,
    };
  }

  function terrainColor(h, x, z, course) {
    const rx = riverX(z, course.phases);
    if (Math.abs(x - rx) < 55 && h < 130) return (Math.floor(z / 90) % 2 === 0) ? PALETTE.river : PALETTE.riverLight;
    for (let i = 0; i < course.runways.length; i += 1) {
      const r = course.runways[i];
      if (Math.abs(z - r.z) < RUNWAY.length / 2 && Math.abs(x - r.x) < RUNWAY.halfWidth) {
        if (Math.abs(x - r.x) < 7 && Math.floor(z / 150) % 2 === 0) return PALETTE.runwayLine;
        return PALETTE.runway;
      }
    }
    if (h > 560) return PALETTE.snow;
    if (h > 240) return PALETTE.rock;
    if (h > 120) return PALETTE.valleyHigh;
    return PALETTE.valleyLow;
  }

  function drawSky(state, time) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.horizonY + 40);
    grad.addColorStop(0, PALETTE.skyTop);
    grad.addColorStop(0.55, PALETTE.skyMid);
    grad.addColorStop(1, PALETTE.skyHorizon);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.horizonY + 40);
    // Sun with a warm glow, upper right.
    const sunX = 1010;
    const sunY = 128;
    const glow = context.createRadialGradient(sunX, sunY, 8, sunX, sunY, 120);
    glow.addColorStop(0, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255, 214, 138, 0)');
    context.fillStyle = glow;
    context.fillRect(sunX - 120, sunY - 120, 240, 240);
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(sunX, sunY, 34, 0, Math.PI * 2);
    context.fill();
    // Mountain silhouettes, three layers, drifting with the heading.
    const heading = state.plane.heading;
    const layers = [
      { base: 34, amp: 42, freq: 0.004, phase: 1.2, color: PALETTE.mountainFar, par: 0.35 },
      { base: 74, amp: 66, freq: 0.006, phase: 4.0, color: PALETTE.mountainMid, par: 0.8 },
      { base: 128, amp: 96, freq: 0.009, phase: 2.3, color: PALETTE.mountainNear, par: 1.5 },
    ];
    for (const layer of layers) {
      context.fillStyle = layer.color;
      context.beginPath();
      context.moveTo(0, FIELD.horizonY + 2);
      for (let x = 0; x <= FIELD.width; x += 16) {
        const y = FIELD.horizonY - layer.base
          - Math.abs(Math.sin(x * layer.freq + layer.phase + heading * 0.02 * layer.par)) * layer.amp
          - Math.sin(x * layer.freq * 2.7 + layer.phase * 2) * layer.amp * 0.25;
        context.lineTo(x, y);
      }
      context.lineTo(FIELD.width, FIELD.horizonY + 2);
      context.closePath();
      context.fill();
    }
    void time;
  }

  function drawClouds(state) {
    for (let i = 0; i < 10; i += 1) {
      const cz = state.plane.z + 900 + ((i * 1373 + 4000) % 9000);
      const cx = courseX(cz, state.course.phases) + (hashRandom(7, i) - 0.5) * 2600;
      const cy = 1500 + hashRandom(7, i + 50) * 700;
      const p = project(cx, cy, cz);
      if (!p || p.fwd > 9000) continue;
      const s = p.scale * 90;
      context.fillStyle = PALETTE.cloud;
      context.beginPath();
      context.ellipse(p.x, p.y, s * 1.6, s * 0.55, 0, 0, Math.PI * 2);
      context.ellipse(p.x - s * 0.7, p.y + s * 0.12, s * 0.9, s * 0.4, 0, 0, Math.PI * 2);
      context.ellipse(p.x + s * 0.7, p.y + s * 0.1, s, s * 0.42, 0, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTerrain(state) {
    const { plane, course } = state;
    // Base ground under everything, so no gap ever shows near the camera.
    context.fillStyle = PALETTE.valleyLow;
    context.fillRect(0, FIELD.horizonY, FIELD.width, FIELD.height - FIELD.horizonY);
    const stripCount = Math.floor(VIEW_AHEAD / STRIP_STEP);
    let prev = null;
    for (let s = 0; s <= stripCount; s += 1) {
      const z = plane.z + 100 + s * STRIP_STEP;
      const samples = [];
      for (let k = -10; k <= 10; k += 1) {
        const x = cam.x + k * 170;
        const h = terrainHeight(x, z, course);
        const p = project(x, h, z);
        samples.push({ x, h, p });
      }
      if (prev) {
        for (let k = 0; k < samples.length - 1; k += 1) {
          const a = prev[k];
          const b = prev[k + 1];
          const c = samples[k + 1];
          const d = samples[k];
          if (!a.p || !b.p || !c.p || !d.p) continue;
          const midX = (a.x + b.x) / 2;
          const midH = (a.h + b.h) / 2;
          context.fillStyle = terrainColor(midH, midX, z - STRIP_STEP / 2, course);
          context.beginPath();
          context.moveTo(a.p.x, a.p.y);
          context.lineTo(b.p.x, b.p.y);
          context.lineTo(c.p.x, c.p.y);
          context.lineTo(d.p.x, d.p.y);
          context.closePath();
          context.fill();
          // A pine or two on the near valley floor.
          if (s < 12 && midH < 130 && hashRandom(11, s * 40 + k) < 0.14) {
            const tp = project(midX, midH, z - STRIP_STEP / 2);
            if (tp) {
              const th = 26 * tp.scale;
              context.fillStyle = PALETTE.tree;
              context.beginPath();
              context.moveTo(tp.x, tp.y - th);
              context.lineTo(tp.x - th * 0.45, tp.y);
              context.lineTo(tp.x + th * 0.45, tp.y);
              context.closePath();
              context.fill();
            }
          }
        }
      }
      prev = samples;
    }
  }

  function drawRings(state) {
    const { plane, course } = state;
    let nearest = null;
    for (const ring of course.rings) {
      if (ring.passed || ring.sortie !== state.sortie) continue;
      const dz = ring.z - plane.z;
      if (dz < -100 || dz > VIEW_AHEAD) continue;
      const p = project(ring.x, ring.y, ring.z);
      if (!p) continue;
      if (!nearest || dz < nearest.dz) nearest = { ring, dz, p };
      const r = RING.radius * p.scale;
      const alpha = clamp(1.25 - p.fwd / 5200, 0.15, 1);
      const color = ring.fuel ? PALETTE.fuelRing : PALETTE.ring;
      const glow = ring.fuel ? PALETTE.fuelRingGlow : PALETTE.ringGlow;
      context.globalAlpha = alpha;
      context.strokeStyle = glow;
      context.lineWidth = Math.max(2, r * 0.16);
      context.beginPath();
      context.ellipse(p.x, p.y, r, r * 0.92, 0, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = color;
      context.lineWidth = Math.max(2, r * 0.09);
      context.beginPath();
      context.ellipse(p.x, p.y, r, r * 0.92, 0, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }
    if (nearest) {
      text(`${Math.round(nearest.dz)} ft`, nearest.p.x, nearest.p.y - RING.radius * nearest.p.scale - 14, 20, PALETTE.amber, 'center', PALETTE.amber);
    }
  }

  function drawObstacles(state) {
    const { plane, course } = state;
    for (const ob of course.obstacles) {
      if (ob.hit) continue;
      const dz = ob.z - plane.z;
      if (dz < -120 || dz > VIEW_AHEAD) continue;
      const oy = ob.kind === 'spire' ? terrainHeight(ob.x, ob.z, course) + 95 : ob.y;
      const p = project(ob.x, oy, ob.z);
      if (!p) continue;
      if (ob.kind === 'balloon') {
        const r = 30 * p.scale;
        context.fillStyle = (Math.floor(ob.z / 100) % 2 === 0) ? PALETTE.balloon : PALETTE.balloonAlt;
        context.beginPath();
        context.arc(p.x, p.y, r, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#3a2c22';
        context.fillRect(p.x - r * 0.3, p.y + r * 1.05, r * 0.6, r * 0.5);
        context.strokeStyle = 'rgba(20, 20, 20, 0.5)';
        context.lineWidth = 1.5;
        context.beginPath();
        context.moveTo(p.x - r * 0.6, p.y + r * 0.7);
        context.lineTo(p.x - r * 0.3, p.y + r * 1.05);
        context.moveTo(p.x + r * 0.6, p.y + r * 0.7);
        context.lineTo(p.x + r * 0.3, p.y + r * 1.05);
        context.stroke();
      } else {
        const base = project(ob.x, terrainHeight(ob.x, ob.z, course), ob.z);
        if (!base) continue;
        context.fillStyle = PALETTE.spire;
        context.beginPath();
        context.moveTo(p.x, p.y - 190 * p.scale);
        context.lineTo(p.x - 34 * p.scale, base.y);
        context.lineTo(p.x + 34 * p.scale, base.y);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawPlane(state, time) {
    const { plane } = state;
    // Blink while invulnerable after a hit.
    if (plane.invulnerable > 0 && Math.floor(time * 10) % 2 === 0) return;
    const bob = Math.sin(time * 2.2) * 2;
    const x = FIELD.width / 2;
    const y = 498 + bob;
    context.save();
    context.translate(x, y);
    context.rotate(plane.bank * 0.85);
    // Prop blur, seen over the nose.
    context.fillStyle = 'rgba(220, 230, 240, 0.28)';
    context.beginPath();
    context.ellipse(0, -66, 16, 30, 0, 0, Math.PI * 2);
    context.fill();
    // Wings.
    context.fillStyle = PALETTE.planeWing;
    context.beginPath();
    context.moveTo(-14, -6);
    context.lineTo(-108, 16);
    context.lineTo(-102, 30);
    context.lineTo(-12, 18);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(14, -6);
    context.lineTo(108, 16);
    context.lineTo(102, 30);
    context.lineTo(12, 18);
    context.closePath();
    context.fill();
    // Red wingtips with blinking nav lights.
    context.fillStyle = PALETTE.planeTrim;
    context.fillRect(-108, 14, 14, 14);
    context.fillRect(94, 14, 14, 14);
    const blink = Math.floor(time * 2) % 2 === 0;
    context.fillStyle = blink ? '#ff5b4d' : '#37e08a';
    context.beginPath();
    context.arc(-101, 21, 4, 0, Math.PI * 2);
    context.arc(101, 21, 4, 0, Math.PI * 2);
    context.fill();
    // Fuselage, rear view: tail cone toward the camera, nose away.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.ellipse(0, 6, 25, 58, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.planeTrim;
    context.fillRect(-25, -2, 50, 9);
    // Tail fin and tailplane.
    context.fillStyle = PALETTE.planeTrim;
    context.beginPath();
    context.moveTo(-13, -42);
    context.lineTo(0, -88);
    context.lineTo(13, -42);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.planeWing;
    context.fillRect(-52, -46, 104, 9);
    // Engine glow at full throttle.
    if (plane.throttle > 0.75) {
      context.fillStyle = 'rgba(255, 180, 80, 0.75)';
      context.beginPath();
      context.arc(0, 52, 7 + Math.sin(time * 30) * 2, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawHud(state, best) {
    const { plane } = state;
    // Left: altitude and speed, lit amber and cyan.
    panel(18, 14, 250, 92);
    text('ALT', 34, 44, 18, PALETTE.muted, 'left');
    text(`${Math.round(plane.y).toLocaleString('en-US')} FT`, 34, 78, 30, PALETTE.amber, 'left', PALETTE.amber);
    text('SPD', 158, 44, 18, PALETTE.muted, 'left');
    text(`${Math.round(plane.speed)} KT`, 158, 78, 30, PALETTE.cyan, 'left', PALETTE.cyan);
    // Centre: compass strip with heading.
    const cx = FIELD.width / 2;
    panel(cx - 190, 14, 380, 62);
    const headings = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
    for (let d = -60; d <= 60; d += 15) {
      let h = Math.round((plane.heading + d) / 15) * 15;
      const off = ((h - plane.heading + 540) % 360) - 180;
      const x = cx + off * 2.4;
      if (x < cx - 180 || x > cx + 180) continue;
      const label = headings.find(([_, v]) => v === ((h % 360) + 360) % 360);
      context.strokeStyle = PALETTE.muted;
      context.lineWidth = label ? 2 : 1;
      context.beginPath();
      context.moveTo(x, 52);
      context.lineTo(x, label ? 38 : 44);
      context.stroke();
      if (label) text(label[0], x, 32, 15, PALETTE.text, 'center');
    }
    context.fillStyle = PALETTE.amber;
    context.beginPath();
    context.moveTo(cx - 7, 52);
    context.lineTo(cx + 7, 52);
    context.lineTo(cx, 62);
    context.closePath();
    context.fill();
    text(`HDG ${String(Math.round(plane.heading)).padStart(3, '0')}°`, cx, 72, 17, PALETTE.amber, 'center', PALETTE.amber);
    // Right: score, rings, lives.
    panel(FIELD.width - 268, 14, 250, 92);
    text('SCORE', FIELD.width - 252, 44, 18, PALETTE.muted, 'left');
    text(String(state.score), FIELD.width - 252, 78, 30, PALETTE.text, 'left', PALETTE.text);
    text(`RINGS ${state.ringsHit}/${state.ringsTotal}`, FIELD.width - 34, 44, 18, PALETTE.amber, 'right');
    for (let i = 0; i < LIVES; i += 1) {
      const lx = FIELD.width - 62 - i * 30;
      context.fillStyle = i < state.lives ? PALETTE.planeTrim : 'rgba(120, 130, 145, 0.4)';
      context.beginPath();
      context.moveTo(lx, 62);
      context.lineTo(lx - 9, 80);
      context.lineTo(lx + 9, 80);
      context.closePath();
      context.fill();
    }
    // Bottom left: fuel and throttle bars.
    panel(18, FIELD.height - 84, 300, 70);
    text('FUEL', 34, FIELD.height - 56, 16, PALETTE.muted, 'left');
    const fuelW = 200 * clamp(plane.fuel / 100, 0, 1);
    context.fillStyle = plane.fuel < 20 ? PALETTE.red : plane.fuel < 45 ? PALETTE.amber : PALETTE.green;
    context.fillRect(96, FIELD.height - 68, fuelW, 14);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(96, FIELD.height - 68, 200, 14);
    text('THR', 34, FIELD.height - 28, 16, PALETTE.muted, 'left');
    context.fillStyle = PALETTE.cyan;
    context.fillRect(96, FIELD.height - 40, 200 * plane.throttle, 14);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(96, FIELD.height - 40, 200, 14);
    // Bottom centre: sortie and objective.
    const sortieNames = ['SORTIE 1 — VALLEY RINGS', 'SORTIE 2 — RIVER RUN', 'SORTIE 3 — STORM RIDGE'];
    const need = RING.perSortie[state.sortie] || 0;
    let got = 0;
    for (const ring of state.course.rings) if (ring.sortie === state.sortie && ring.passed) got += 1;
    const obj = state.sortie >= 2 && got >= need
      ? 'All sorties complete — free flight'
      : `${sortieNames[state.sortie] || ''}: rings ${got}/${need}, then land low over the runway`;
    text(obj, FIELD.width / 2, FIELD.height - 24, 18, PALETTE.text, 'center');
    // Centre message, fading.
    if (state.message && state.elapsed < state.messageUntil) {
      const alpha = clamp((state.messageUntil - state.elapsed) / 0.6, 0, 1);
      context.globalAlpha = alpha;
      text(state.message, FIELD.width / 2, 150, 34, PALETTE.amber, 'center', PALETTE.amber);
      context.globalAlpha = 1;
    }
    if (plane.fuel < 20 && plane.fuel > 0) {
      const blink = Math.floor(state.elapsed * 3) % 2 === 0;
      if (blink) text('LOW FUEL', FIELD.width / 2, 196, 26, PALETTE.red, 'center', PALETTE.red);
    }
  }

  function drawSpeedLines(state) {
    if (state.plane.speed < 165) return;
    context.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    context.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const y = 60 + hashRandom(31, i) * (FIELD.height - 120);
      const len = 40 + hashRandom(31, i + 20) * 90;
      const x = i % 2 === 0 ? 8 : FIELD.width - 8 - len;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + (i % 2 === 0 ? len : -len), y);
      context.stroke();
    }
  }

  function drawPanel(title, lines, prompt, best) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.amber, 'center', PALETTE.amber);
    if (best > 0) text(`Best ${best}`, FIELD.width / 2, y + height - 12, 16, PALETTE.muted, 'center');
  }

  const TITLE_LINES = [
    'Fly the Meridian Valley: thread the golden rings,',
    'mind your fuel, and bring her home low over the runway.',
    '↑ ↓ pitch   ← → bank   W / S throttle   P pause   M mute',
  ];
  const PAUSED_LINES = ['The valley waits for you.'];
  const OVER_LINES = ['', ''];

  /** Paint one frame: sky, terrain, rings, obstacles, plane, HUD or a panel. */
  function draw(state, screen, best, time) {
    // Chase camera: behind and above the plane, looking along its heading.
    const h = (state.plane.heading * Math.PI) / 180;
    cam.x = state.plane.x - Math.sin(h) * 60;
    cam.z = state.plane.z - Math.cos(h) * 60;
    cam.y = state.plane.y + 15;
    cam.sinH = Math.sin(h);
    cam.cosH = Math.cos(h);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state, time);
    drawClouds(state);
    drawTerrain(state);
    drawRings(state);
    drawObstacles(state);
    drawPlane(state, time);
    drawSpeedLines(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('RIDGE RUNNER', TITLE_LINES, 'Press Space or click to fly', best);
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume', best);
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = `Score ${state.score} — rings ${state.ringsHit}/${state.ringsTotal}`;
      OVER_LINES[1] = `Best ${best}`;
      drawPanel('Flight over', OVER_LINES, 'Press Space or click to fly again', best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
