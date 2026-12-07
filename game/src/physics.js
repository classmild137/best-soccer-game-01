// physics.js — the ball and the bodies: dribbling, friction, bounces, shots,
// passes, tackles and what counts as a goal. No decisions live here, only
// the rules the world plays by.
import { BALL, GOAL, PITCH, PLAYER } from './config.js';
import { goalMouth, recordGoal } from './world.js';

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** Where the ball will be in `seconds` if nothing touches it. */
export function predictBall(ball, seconds) {
  return { x: ball.x + ball.vx * seconds, y: ball.y + ball.vy * seconds };
}

function clampPlayerToPitch(p) {
  const m = PLAYER.radius;
  p.x = Math.min(PITCH.x + PITCH.width - m, Math.max(PITCH.x + m, p.x));
  p.y = Math.min(PITCH.y + PITCH.height - m, Math.max(PITCH.y + m, p.y));
}

/**
 * Steer a player toward a velocity target. Sprinting drains stamina and is
 * slower when the tank is empty; stamina comes back while jogging.
 */
export function movePlayer(world, p, mx, my, sprint, dt) {
  const wantSprint = sprint && p.stamina > 1;
  const top = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  const staminaFactor = 0.82 + 0.18 * (p.stamina / 100);
  const speed = top * staminaFactor;
  const len = Math.hypot(mx, my);
  const tx = len > 0.01 ? (mx / len) * speed : 0;
  const ty = len > 0.01 ? (my / len) * speed : 0;
  const k = Math.min(1, (PLAYER.accel / Math.max(1, speed)) * dt * 3.2);
  p.vx += (tx - p.vx) * k;
  p.vy += (ty - p.vy) * k;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (len > 0.01) p.facing = { x: mx / len, y: my / len };
  p.sprinting = wantSprint && len > 0.01;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  else p.stamina = Math.min(100, p.stamina + PLAYER.staminaRegen * dt);
  clampPlayerToPitch(p);
}

/** A player takes the ball: it rides just ahead of them while they dribble. */
export function giveBall(world, player) {
  world.ball.owner = player;
  world.ball.passTo = null;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.z = 0;
  world.ball.lastTouch = player.team;
  player.pickupCooldown = 0.25;
}

/** Kick the ball toward a point, with lift so a hard shot rises off the grass. */
export function shootBall(world, player, power, tx, ty) {
  const b = world.ball;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const len = Math.hypot(dx, dy) || 1;
  const staminaFactor = PLAYER.staminaShotFloor + (1 - PLAYER.staminaShotFloor) * (player.stamina / 100);
  const speed = (BALL.shotBase + BALL.shotPower * power) * staminaFactor;
  b.owner = null;
  b.passTo = null;
  b.vx = (dx / len) * speed;
  b.vy = (dy / len) * speed;
  // Lift is timed to the flight: the ball arcs, peaks mid-flight and is back
  // near the grass as it reaches its target, so a shot on the goalmouth is
  // a shot under the bar, not one sailing over it.
  const flight = len / speed;
  b.vz = 0.5 * BALL.gravity * flight * BALL.liftArc + BALL.liftBase + BALL.liftPower * power;
  b.lastTouch = player.team;
  world.shots[player.team] += 1;
  // Shots on target are judged where the shot is taken: does its line cross
  // the goal it attacks inside the mouth?
  const goalX = player.team === 0 ? PITCH.x + PITCH.width : PITCH.x;
  if ((goalX - b.x) * b.vx > 0) {
    const t = (goalX - b.x) / b.vx;
    const crossY = b.y + b.vy * t;
    const mouth = goalMouth();
    if (crossY > mouth.top && crossY < mouth.bottom) world.shotsOnTarget[player.team] += 1;
  }
  world.events.push('kick');
}

/** A pass that travels: the ball leads its receiver so the move keeps flowing. */
export function passBall(world, player, target) {
  const b = world.ball;
  // Lead the receiver by where they will be when the ball arrives.
  const flight = distance(b.x, b.y, target.x, target.y) / BALL.passSpeed;
  const tx = target.x + target.vx * flight * 0.8;
  const ty = target.y + target.vy * flight * 0.8;
  const dx = tx - b.x;
  const dy = ty - b.y;
  const len = Math.hypot(dx, dy) || 1;
  b.owner = null;
  b.passTo = target;
  b.vx = (dx / len) * BALL.passSpeed;
  b.vy = (dy / len) * BALL.passSpeed;
  b.vz = 0;
  b.lastTouch = player.team;
  world.events.push('kick');
}

/** One fixed step of the ball: dribble, roll, bounce, pick up, score. */
export function stepBall(world, dt) {
  const b = world.ball;
  for (const p of world.players) {
    if (p.pickupCooldown > 0) p.pickupCooldown -= dt;
  }
  if (b.owner) {
    const o = b.owner;
    b.x = o.x + o.facing.x * PLAYER.dribbleOffset;
    b.y = o.y + o.facing.y * PLAYER.dribbleOffset;
    b.z = 0;
    return;
  }

  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  b.vx *= damp;
  b.vy *= damp;
  if (b.z > 0 || b.vz > 0) {
    b.z += b.vz * dt;
    b.vz -= BALL.gravity * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = Math.abs(b.vz) > 90 ? -b.vz * 0.35 : 0;
      if (Math.abs(b.vz) < 1) b.vz = 0;
    }
  }
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > BALL.maxSpeed) {
    b.vx = (b.vx / speed) * BALL.maxSpeed;
    b.vy = (b.vy / speed) * BALL.maxSpeed;
  }

  const mouth = goalMouth();
  const inMouth = b.y > mouth.top && b.y < mouth.bottom;

  // Goal lines: a low ball inside the mouth is a goal; anything else bounces.
  if (b.x < PITCH.x) {
    if (inMouth && b.z < GOAL.bar) {
      recordGoal(world, 1, lastTouchPlayer(world, 1) ?? world.players.find((p) => p.team === 1));
      return;
    }
    b.x = PITCH.x;
    b.vx = Math.abs(b.vx) * BALL.wallBounce;
    world.events.push('bounce');
  } else if (b.x > PITCH.x + PITCH.width) {
    if (inMouth && b.z < GOAL.bar) {
      recordGoal(world, 0, lastTouchPlayer(world, 0) ?? world.players.find((p) => p.team === 0));
      return;
    }
    b.x = PITCH.x + PITCH.width;
    b.vx = -Math.abs(b.vx) * BALL.wallBounce;
    world.events.push('bounce');
  }
  if (b.y < PITCH.y) {
    b.y = PITCH.y;
    b.vy = Math.abs(b.vy) * BALL.wallBounce;
  } else if (b.y > PITCH.y + PITCH.height) {
    b.y = PITCH.y + PITCH.height;
    b.vy = -Math.abs(b.vy) * BALL.wallBounce;
  }

  // A slow ball near a player is theirs; a fast ball can still be trapped by
  // the keeper or the pass receiver, who are allowed to catch it hot.
  const ballSpeed = Math.hypot(b.vx, b.vy);
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.pickupCooldown > 0) continue;
    const d = distance(b.x, b.y, p.x, p.y);
    const reach = p.role === 'GK' || b.passTo === p ? 30 : PLAYER.pickupRadius;
    const canTrap = ballSpeed < 300 || p.role === 'GK' || b.passTo === p;
    if (d < reach && canTrap && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (best) {
    if (best.role === 'GK' && ballSpeed > 420 && b.lastTouch !== best.team) {
      world.events.push('save');
      best.dive = 0.45;
      best.diveDir = b.y > best.y ? 1 : -1;
    }
    giveBall(world, best);
  }
}

function lastTouchPlayer(world, team) {
  // The shooter is the most recent attacker near the ball's line; the forward
  // is the honest fallback for a scrappy goal.
  const b = world.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== team) continue;
    const d = distance(b.x, b.y, p.x, p.y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

/**
 * A defender glued to the carrier wears them down: hold the press and the
 * ball comes loose. Returns the new owner when a tackle lands, else null.
 */
export function tryTackle(world, defender, carrier, dt) {
  if (!carrier || defender.team === carrier.team) return null;
  const d = distance(defender.x, defender.y, carrier.x, carrier.y);
  if (d > PLAYER.tackleRadius + 4) {
    defender.tackleTime = 0;
    return null;
  }
  defender.tackleTime += dt;
  const tired = carrier.stamina < 35 ? 1.6 : 1;
  if (defender.tackleTime > PLAYER.tackleSeconds / tired) {
    defender.tackleTime = 0;
    giveBall(world, defender);
    world.events.push('kick');
    return defender;
  }
  return null;
}
