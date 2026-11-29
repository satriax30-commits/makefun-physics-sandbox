// Keyboard and pointer input for WRECKYARD. One-shot presses (play/pause, tool keys,
// reset, gravity, help) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice. The pointer reports logical
// field coordinates: the canvas scales to the window, the game does not.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESET = 4;
export const ACTION_GRAVITY = 8;
export const ACTION_HELP = 16;
export const ACTION_MUTE = 32;

const TOOL_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'];

export function createInput(canvas, hooks) {
  let actions = 0;
  let driveHeld = false;

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = FIELD.width / rect.width;
    return {
      x: (event.clientX - rect.left) * scale,
      y: (event.clientY - rect.top) * scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyW' || event.code === 'ArrowUp') {
      driveHeld = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      actions |= ACTION_RESET;
    } else if (event.code === 'KeyG') {
      actions |= ACTION_GRAVITY;
    } else if (event.code === 'KeyH') {
      actions |= ACTION_HELP;
    } else if (event.code === 'KeyM') {
      actions |= ACTION_MUTE;
    } else if (TOOL_KEYS.includes(event.code)) {
      hooks.onToolKey(TOOL_KEYS.indexOf(event.code));
    }
  });
  window.addEventListener('keyup', (event) => {
    if (event.code === 'KeyW' || event.code === 'ArrowUp') driveHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    driveHeld = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const p = toField(event);
    hooks.onPointerDown(p.x, p.y);
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toField(event);
    hooks.onPointerMove(p.x, p.y);
  });
  canvas.addEventListener('pointerup', (event) => {
    const p = toField(event);
    hooks.onPointerUp(p.x, p.y);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    get driveHeld() { return driveHeld; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
