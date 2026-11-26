// Keyboard and pointer input. Held keys give pitch, roll and throttle; one-shot
// presses (start or restart, pause, mute) are queued as bit flags and taken once
// by the loop, so a press between two frames is never lost and never counted
// twice. Dragging the pointer steers too: sideways for roll, up and down for
// pitch, so the game plays with mouse or touch as well as keys.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const PITCH_UP = new Set(['ArrowUp', 'KeyW']);
const PITCH_DOWN = new Set(['ArrowDown', 'KeyS']);
const ROLL_LEFT = new Set(['ArrowLeft', 'KeyA']);
const ROLL_RIGHT = new Set(['ArrowRight', 'KeyD']);
const THROTTLE_UP = new Set(['ShiftLeft', 'ShiftRight', 'Equal']);
const THROTTLE_DOWN = new Set(['ControlLeft', 'ControlRight', 'Minus']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  let pitchUp = false;
  let pitchDown = false;
  let rollLeft = false;
  let rollRight = false;
  let throttleUp = false;
  let throttleDown = false;
  let actions = 0;
  let drag = null;

  window.addEventListener('keydown', (event) => {
    if (PITCH_UP.has(event.code)) pitchUp = true;
    else if (PITCH_DOWN.has(event.code)) pitchDown = true;
    else if (ROLL_LEFT.has(event.code)) rollLeft = true;
    else if (ROLL_RIGHT.has(event.code)) rollRight = true;
    else if (THROTTLE_UP.has(event.code)) throttleUp = true;
    else if (THROTTLE_DOWN.has(event.code)) throttleDown = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (PITCH_UP.has(event.code)) pitchUp = false;
    else if (PITCH_DOWN.has(event.code)) pitchDown = false;
    else if (ROLL_LEFT.has(event.code)) rollLeft = false;
    else if (ROLL_RIGHT.has(event.code)) rollRight = false;
    else if (THROTTLE_UP.has(event.code)) throttleUp = false;
    else if (THROTTLE_DOWN.has(event.code)) throttleDown = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    pitchUp = pitchDown = rollLeft = rollRight = throttleUp = throttleDown = false;
    drag = null;
  });

  target.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY, moved: false };
  });
  target.addEventListener('pointermove', (event) => {
    if (drag) {
      if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 12) drag.moved = true;
      drag.x = event.clientX;
      drag.y = event.clientY;
    }
  });
  target.addEventListener('pointerup', () => {
    // A tap (no drag) confirms, like Space; a drag steers and ends cleanly.
    if (drag && !drag.moved) actions |= ACTION_CONFIRM;
    drag = null;
  });

  return {
    /** { pitch: -1..1 (up positive), roll: -1..1 (right positive), throttle: -1..1 } */
    controls() {
      let pitch = (pitchUp ? 1 : 0) - (pitchDown ? 1 : 0);
      let roll = (rollRight ? 1 : 0) - (rollLeft ? 1 : 0);
      if (drag && drag.moved) {
        const rect = target.getBoundingClientRect();
        const nx = (drag.x - rect.left) / rect.width - 0.5;
        const ny = (drag.y - rect.top) / rect.height - 0.5;
        roll = Math.max(-1, Math.min(1, nx * 3));
        pitch = Math.max(-1, Math.min(1, -ny * 3));
      }
      const throttle = (throttleUp ? 1 : 0) - (throttleDown ? 1 : 0);
      return { pitch, roll, throttle };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
