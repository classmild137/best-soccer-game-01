// input.js — keyboard and mouse, turned into one tidy frame of intent.
// The game never reads a key directly; it reads what this file reports, so
// the same intent can come from a real player or from the autopilot.
import { VIEW } from './config.js';

const MOVE_KEYS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, clicked: false, clickX: 0, clickY: 0 };
  let shootHeld = false;
  let shootReleased = false;
  let passPressed = false;
  let pausePressed = false;
  let restartPressed = false;
  let startPressed = false;

  function canvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * VIEW.width,
      y: ((clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) {
      if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
      return;
    }
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'KeyJ') {
      shootHeld = true;
      event.preventDefault();
    }
    if (event.code === 'KeyK' || event.code === 'KeyX') passPressed = true;
    if (event.code === 'KeyP') pausePressed = true;
    if (event.code === 'KeyR') restartPressed = true;
    if (event.code === 'Enter') startPressed = true;
    if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (event.code === 'Space' || event.code === 'KeyJ') {
      shootHeld = false;
      shootReleased = true;
    }
  });
  window.addEventListener('blur', () => {
    keys.clear();
    shootHeld = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPoint(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.clicked = true;
    mouse.clickX = p.x;
    mouse.clickY = p.y;
  });

  return {
    mouse,
    /** Read and clear this frame's edges; hold state stays live. */
    poll() {
      let mx = 0;
      let my = 0;
      for (const code of keys) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          mx += dir[0];
          my += dir[1];
        }
      }
      const out = {
        mx,
        my,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        shootHeld,
        shootReleased,
        passPressed,
        pausePressed,
        restartPressed,
        startPressed,
        clicked: mouse.clicked,
        clickX: mouse.clickX,
        clickY: mouse.clickY,
        mouseX: mouse.x,
        mouseY: mouse.y,
      };
      shootReleased = false;
      passPressed = false;
      pausePressed = false;
      restartPressed = false;
      startPressed = false;
      mouse.clicked = false;
      return out;
    },
  };
}
