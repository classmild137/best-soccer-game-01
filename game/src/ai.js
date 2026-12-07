// ai.js — every brain that is not the player's: the keeper who guards his
// line, the press that hunts the carrier, the teammates who shape a move,
// and the autopilot that plays the controlled shirt for screenshots.
import { PITCH, PLAYER } from './config.js';
import { attackGoalX, goalMouth, pitchCentre } from './world.js';
import { distance, movePlayer, passBall, predictBall, shootBall, tryTackle } from './physics.js';

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

/** The keeper's line: between the posts, shading the ball's angle. */
function keeperSpot(world, keeper) {
  const b = world.ball;
  const gx = keeper.team === 0 ? PITCH.x + 26 : PITCH.x + PITCH.width - 26;
  const mouth = goalMouth();
  const t = clamp01((b.y - mouth.top) / (mouth.bottom - mouth.top));
  const shade = mouth.top + 14 + t * (mouth.bottom - mouth.top - 28);
  // Step out when the ball is close, stay home when it is far away.
  const closeness = clamp01(1 - distance(b.x, b.y, gx, keeper.y) / 700);
  const out = 6 + closeness * 46;
  return { x: keeper.team === 0 ? gx + out : gx - out, y: shade };
}

/** A defender's mark: on the carrier, a step goal-side, close enough to tackle. */
function pressTarget(world, defender, carrier) {
  const gx = defender.team === 0 ? PITCH.x : PITCH.x + PITCH.width;
  const cy = pitchCentre().y;
  // Almost on the carrier, just goal-side of him: near enough that the press
  // turns into a tackle instead of a polite escort.
  return {
    x: carrier.x + (gx - carrier.x) * 0.07,
    y: carrier.y + (cy - carrier.y) * 0.07,
  };
}

/** Where a teammate without the ball should be: ahead of it, in space. */
function supportSpot(world, player) {
  const b = world.ball;
  const dir = player.team === 0 ? 1 : -1;
  const lane = player.role === 'DF' ? -0.5 : player.role === 'MF' ? 0.4 : 1;
  const spread = player.role === 'FW' ? 150 : player.role === 'MF' ? 90 : 60;
  const x = Math.min(PITCH.x + PITCH.width - 40, Math.max(PITCH.x + 40, b.x + dir * 150 * lane + player.hx * 0.08));
  const y = Math.min(PITCH.y + PITCH.height - 40, Math.max(PITCH.y + 40, player.hy + (b.y - player.hy) * 0.25 + (player.index % 2 === 0 ? -spread * 0.3 : spread * 0.3)));
  return { x, y };
}

/** Pick the pass: the teammate best aligned with the aim, weighted to space. */
export function choosePassTarget(world, player, aimX, aimY) {
  const mates = world.players.filter((p) => p.team === player.team && p !== player && p.role !== 'GK');
  if (mates.length === 0) return null;
  const ax = aimX - player.x;
  const ay = aimY - player.y;
  const alen = Math.hypot(ax, ay) || 1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const alignment = (dx * ax + dy * ay) / (d * alen);
    // Prefer a forward pass into space over a safe sideways one.
    const forward = player.team === 0 ? dx / d : -dx / d;
    const space = nearestOpponentDistance(world, mate);
    const score = alignment * 2 + forward * 0.8 + Math.min(1, space / 220) * 0.7 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function nearestOpponentDistance(world, player) {
  let best = Infinity;
  for (const p of world.players) {
    if (p.team === player.team) continue;
    best = Math.min(best, distance(player.x, player.y, p.x, p.y));
  }
  return best;
}

/** One brain-step for a player the human is not driving. */
export function aiStep(world, player, dt) {
  const b = world.ball;
  const myTeamHasIt = b.owner !== null && b.owner.team === player.team;
  const iHaveIt = b.owner === player;
  const goalX = attackGoalX(player.team);
  const goalY = goalMouth().centre;

  if (player.role === 'GK') {
    // A keeper who has just claimed the ball distributes it at once: no one
    // holds the ball in his own box while the game waits.
    if (b.owner === player) {
      const target = choosePassTarget(world, player, attackGoalX(player.team), goalMouth().centre)
        ?? world.players.find((p) => p.team === player.team && p.role === 'DF');
      if (target) passBall(world, player, target);
      return;
    }
    const spot = keeperSpot(world, player);
    if (b.owner === null && b.lastTouch !== player.team) {
      // A loose ball flying at my goal: come and claim it.
      const predicted = predictBall(b, 0.25);
      const headingAtMe = player.team === 0
        ? b.vx < -80 && predicted.x < PITCH.x + 220
        : b.vx > 80 && predicted.x > PITCH.x + PITCH.width - 220;
      if (headingAtMe) {
        movePlayer(world, player, predicted.x - player.x, predicted.y - player.y, true, dt);
        return;
      }
    }
    if (player.dive > 0) {
      player.dive -= dt;
      movePlayer(world, player, 0, player.diveDir * 2, true, dt);
      return;
    }
    movePlayer(world, player, spot.x - player.x, spot.y - player.y, false, dt);
    return;
  }

  if (iHaveIt) {
    // Carry at goal, shoot in range, pass when the press closes in.
    const dGoal = distance(player.x, player.y, goalX, goalY);
    const press = nearestOpponentDistance(world, player);
    if (dGoal < 300) {
      const jitter = goalY + (player.y < goalY ? -34 : 34);
      shootBall(world, player, 0.55 + 0.3 * (player.stamina / 100), goalX, jitter);
      return;
    }
    if (press < 46 && world.rng.next() < dt * 2.2) {
      const target = choosePassTarget(world, player, goalX, goalY);
      if (target) {
        passBall(world, player, target);
        return;
      }
    }
    const mx = goalX - player.x;
    const my = (goalY - player.y) * 0.35 + (player.hy - player.y) * 0.1;
    movePlayer(world, player, mx, my, dGoal < 420, dt);
    return;
  }

  if (myTeamHasIt) {
    // Off the ball: make the run that stretches the defence.
    const spot = supportSpot(world, player);
    movePlayer(world, player, spot.x - player.x, spot.y - player.y, false, dt);
    return;
  }

  // Defending: the nearest outfield man presses, the rest hold the shape.
  const carrier = b.owner;
  const mates = world.players.filter((p) => p.team === player.team && p.role !== 'GK');
  const nearest = mates.reduce((a, p) => (distance(p.x, p.y, b.x, b.y) < distance(a.x, a.y, b.x, b.y) ? p : a), mates[0]);
  if (player === nearest) {
    const target = carrier ? pressTarget(world, player, carrier) : { x: b.x, y: b.y };
    movePlayer(world, player, target.x - player.x, target.y - player.y, true, dt);
    if (carrier) tryTackle(world, player, carrier, dt);
    return;
  }
  // Second defender covers the goal side; the rest fall back to shape.
  const gx = player.team === 0 ? PITCH.x : PITCH.x + PITCH.width;
  const cy = pitchCentre().y;
  const holdX = player.hx + (b.x - player.hx) * 0.22;
  const holdY = player.hy + (b.y - player.hy) * 0.3;
  const coverX = (gx + b.x) / 2;
  const coverY = (cy + b.y) / 2;
  const second = mates.filter((p) => p !== nearest).reduce((a, p) => (distance(p.x, p.y, b.x, b.y) < distance(a.x, a.y, b.x, b.y) ? p : a), mates.find((p) => p !== nearest) ?? player);
  if (player === second) {
    movePlayer(world, player, coverX - player.x, coverY - player.y, false, dt);
  } else {
    movePlayer(world, player, holdX - player.x, holdY - player.y, false, dt);
  }
}

/** The autopilot's move for the controlled shirt, used by the screenshots. */
export function autopilotMove(world, player) {
  const b = world.ball;
  const goalX = attackGoalX(player.team);
  const goalY = goalMouth().centre;
  if (b.owner === player) {
    const dGoal = distance(player.x, player.y, goalX, goalY);
    if (dGoal < 290) return { shoot: true, power: 0.8, tx: goalX, ty: goalY + (player.y < goalY ? -30 : 30) };
    if (nearestOpponentDistance(world, player) < 42) return { pass: true };
    return { mx: goalX - player.x, my: (goalY - player.y) * 0.4, sprint: dGoal < 430 };
  }
  if (b.owner && b.owner.team === player.team) {
    const spot = supportSpot(world, player);
    return { mx: spot.x - player.x, my: spot.y - player.y, sprint: false };
  }
  return { mx: b.x - player.x, my: b.y - player.y, sprint: true };
}

/** Hand control to the home outfield player nearest the ball. */
export function autoSwitch(world) {
  const b = world.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 0 || p.role === 'GK') continue;
    const d = distance(p.x, p.y, b.x, b.y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (best && best.index !== world.controlled) {
    world.controlled = best.index;
    return true;
  }
  return false;
}
