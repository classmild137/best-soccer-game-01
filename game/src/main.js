// main.js — the loop: read the intent, move the controlled shirt, step the
// world one fixed slice at a time, drain sound cues, draw the frame. It also
// owns the ?shot= staging that makes the screenshots.
import { STEP, VIEW } from './config.js';
import { PHASE_GOAL, PHASE_OVER, PHASE_PAUSED, PHASE_PLAY, PHASE_TITLE, drawWorld } from './render.js';
import { attackGoalX, createWorld, goalMouth, resetMatch, resetPositions } from './world.js';
import { aiStep, autoSwitch, choosePassTarget } from './ai.js';
import { movePlayer, passBall, shootBall, stepBall, tryTackle } from './physics.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW.width * dpr;
  canvas.height = VIEW.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7') || 7;
const shotName = params.get('shot');
const world = createWorld(seed);
const input = createInput(canvas);
const audio = createAudio();
world.auto = false;

let staged = null;
if (shotName) {
  staged = stageShot(shotName, world, stepWorld);
}

/** One fixed step of everything that moves, except the controlled shirt. */
export function stepWorld(w, dt) {
  w.time += dt;
  w.crowdExcite = Math.max(0, w.crowdExcite - 0.22 * dt);
  if (w.phase === PHASE_PLAY) {
    w.clock -= dt;
    w.elapsed += dt;
    if (w.ball.owner) w.possession[w.ball.owner.team] += dt;
    // Every shirt but the controlled one thinks for itself.
    for (const p of w.players) {
      if (p.index === w.controlled) continue;
      aiStep(w, p, dt);
    }
    stepBall(w, dt);
    // Control follows the ball: the receiver on a completed pass, the
    // nearest Falcon when the Sharks take it.
    const owner = w.ball.owner;
    if (owner && owner.team === 0 && owner.role !== 'GK' && owner.index !== w.controlled) {
      w.controlled = owner.index;
    } else if (owner && owner.team === 1) {
      autoSwitch(w);
    }
    if (w.clock <= 0 && w.phase === PHASE_PLAY) {
      w.clock = 0;
      w.phase = PHASE_OVER;
      w.charge = 0;
      w.chargePlayer = null;
      w.events.push('whistle-fulltime');
    }
  } else if (w.phase === PHASE_GOAL) {
    w.goalTimer -= dt;
    for (const c of w.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 320 * dt;
      c.angle += c.spin * dt;
      c.life -= dt;
    }
    w.confetti = w.confetti.filter((c) => c.life > 0);
    if (w.goalTimer <= 0) {
      resetPositions(w, 1 - w.goalTeam);
      w.phase = PHASE_PLAY;
    }
  }
}

/** Where a charged shot is aimed: the mouse steers it up or down the goal. */
function shotAim(w) {
  const goalX = attackGoalX(0);
  const mouth = goalMouth();
  const mouseY = input.mouse.y;
  const offset = Math.max(-52, Math.min(52, mouseY - mouth.centre));
  return { x: goalX + 6, y: mouth.centre + offset };
}

function handleInput(w, frame) {
  if (frame.startPressed) {
    if (w.phase === PHASE_TITLE || w.phase === PHASE_OVER) {
      audio.unlock();
      audio.click();
      resetMatch(w);
      return;
    }
    if (w.phase === PHASE_PAUSED) {
      w.phase = PHASE_PLAY;
      return;
    }
  }
  if (frame.restartPressed) {
    if (w.phase !== PHASE_TITLE) {
      audio.unlock();
      resetMatch(w);
      return;
    }
  }
  if (frame.pausePressed) {
    if (w.phase === PHASE_PLAY) w.phase = PHASE_PAUSED;
    else if (w.phase === PHASE_PAUSED) w.phase = PHASE_PLAY;
    return;
  }
  if (w.phase === PHASE_TITLE && frame.clicked) {
    audio.unlock();
    audio.click();
    resetMatch(w);
    return;
  }
  if (w.phase === PHASE_OVER && frame.clicked) {
    audio.unlock();
    audio.click();
    resetMatch(w);
    return;
  }
  if (w.phase !== PHASE_PLAY) return;

  const controlled = w.players[w.controlled];
  const carrier = w.ball.owner === controlled;

  if (frame.clicked) {
    audio.unlock();
    if (carrier) {
      const dx = frame.clickX - w.ball.x;
      const dy = frame.clickY - w.ball.y;
      const power = Math.max(0.45, Math.min(1, 0.45 + Math.hypot(dx, dy) / 1100));
      shootBall(w, controlled, power, frame.clickX, frame.clickY);
      w.charge = 0;
      w.chargePlayer = null;
    }
    return;
  }

  if (frame.passPressed && carrier) {
    const aimX = Math.hypot(frame.mouseX - controlled.x, frame.mouseY - controlled.y) > 80
      ? frame.mouseX
      : controlled.x + controlled.facing.x * 300;
    const aimY = Math.hypot(frame.mouseX - controlled.x, frame.mouseY - controlled.y) > 80
      ? frame.mouseY
      : controlled.y + controlled.facing.y * 300;
    const target = choosePassTarget(w, controlled, aimX, aimY);
    if (target) {
      passBall(w, controlled, target);
      w.controlled = target.index;
    }
    return;
  }

  // Hold to charge, release to fire.
  if (frame.shootHeld && carrier) {
    w.charge = Math.min(1, w.charge + STEP / 0.85);
    w.chargePlayer = controlled;
  }
  if (frame.shootReleased && carrier && w.charge > 0.04) {
    const aim = shotAim(w);
    shootBall(w, controlled, w.charge, aim.x, aim.y);
    w.charge = 0;
    w.chargePlayer = null;
  } else if (frame.shootReleased) {
    w.charge = 0;
    w.chargePlayer = null;
  }

  // The controlled shirt runs where the keys point; everyone else is AI.
  movePlayer(w, controlled, frame.mx, frame.my, frame.sprint, STEP);
  const ballOwner = w.ball.owner;
  if (ballOwner && ballOwner.team === 1) tryTackle(w, controlled, ballOwner, STEP);
}

function drainEvents(w) {
  for (const event of w.events.splice(0)) {
    if (event === 'kick') audio.kick(0.5 + w.charge * 0.4);
    else if (event === 'bounce') audio.bounce();
    else if (event === 'save') audio.save();
    else if (event === 'goal') audio.goalCheer();
    else if (event === 'whistle') audio.whistle('start');
    else if (event === 'whistle-fulltime') audio.whistle('fulltime');
  }
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const frameInput = input.poll();
  if (!world.frozen) {
    handleInput(world, frameInput);
    accumulator += dt;
    while (accumulator >= STEP) {
      stepWorld(world, STEP);
      accumulator -= STEP;
    }
  }
  drainEvents(world);
  drawWorld(ctx, world, dt);
}

requestAnimationFrame(frame);

// Playtest hook: window.__game exposes the live world for automation.
window.__game = { world, stepWorld, resetMatch };
void staged;
