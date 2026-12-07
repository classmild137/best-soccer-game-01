// shots.js — the screenshot scenes behind ?shot=start|play|goal|end. Each one
// plays the real rules forward from a fresh world for a fixed number of steps,
// steered by the autopilot, so the frame is what a short game really looks
// like and the same seed always gives the same frame.
import { PITCH, STEP } from './config.js';
import { PHASE_OVER, PHASE_PLAY, PHASE_TITLE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { PHASE_GOAL, goalMouth, resetMatch, resetPositions } from './world.js';
import { autopilotMove } from './ai.js';
import { movePlayer, passBall, shootBall, tryTackle } from './physics.js';

const PLAY_SECONDS = 34;
const SAMPLE = STEP;

/** Drive the controlled shirt for one step, the way a decent player would. */
function autopilotStep(world, dt) {
  const player = world.players[world.controlled];
  const move = autopilotMove(world, player);
  if (move.shoot) {
    shootBall(world, player, move.power, move.tx, move.ty);
    return;
  }
  if (move.pass) {
    const target = world.players.find((p) => p.team === player.team && p.role === 'MF') ?? player;
    passBall(world, player, target);
    return;
  }
  movePlayer(world, player, move.mx, move.my, move.sprint, dt);
  // The autopilot presses like a human would: glued to the carrier, the
  // ball comes loose.
  const carrier = world.ball.owner;
  if (carrier && carrier.team !== player.team) tryTackle(world, player, carrier, dt);
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world, stepWorld) {
  world.auto = true;
  if (name === 'goal') {
    // Script the goal: the Falcons' forward takes a shot from the edge of the
    // box, the keeper dives, the net ripples, the crowd erupts.
    resetMatch(world);
    const forward = world.players.find((p) => p.team === 0 && p.role === 'FW');
    const keeper = world.players.find((p) => p.team === 1 && p.role === 'GK');
    const mouth = goalMouth();
    forward.x = PITCH.x + PITCH.width - 260;
    forward.y = mouth.centre - 40;
    forward.facing = { x: 1, y: 0.1 };
    // The keeper shades the near post; the shot goes to the far top corner.
    keeper.x = PITCH.x + PITCH.width - 40;
    keeper.y = mouth.centre + 48;
    world.ball.owner = forward;
    world.ball.x = forward.x + 20;
    world.ball.y = forward.y;
    shootBall(world, forward, 0.9, PITCH.x + PITCH.width + 10, mouth.centre - 58);
    let scored = false;
    for (let t = 0; t < 3; t += SAMPLE) {
      stepWorld(world, SAMPLE);
      if (world.phase === PHASE_GOAL) {
        scored = true;
        break;
      }
    }
    if (!scored) {
      // The keeper got a glove to it: put the ball on the line, moving in,
      // and step until the rules call it a goal, so the frame still shows a
      // real celebration.
      world.ball.owner = null;
      world.ball.passTo = null;
      world.ball.x = PITCH.x + PITCH.width - 2;
      world.ball.y = mouth.centre - 20;
      world.ball.z = 0;
      world.ball.vx = 300;
      world.ball.vy = 0;
      world.ball.vz = 0;
      for (let t = 0; t < 1; t += SAMPLE) {
        stepWorld(world, SAMPLE);
        if (world.phase === PHASE_GOAL) break;
      }
    }
    // Let the celebration breathe for a second before the frame is taken.
    for (let t = 0; t < 1.1; t += SAMPLE) {
      world.frozen = true;
      world.time += SAMPLE;
      world.goalTimer = Math.max(0.4, world.goalTimer - SAMPLE);
      for (const c of world.confetti) {
        c.x += c.vx * SAMPLE;
        c.y += c.vy * SAMPLE;
        c.vy += 300 * SAMPLE;
        c.angle += c.spin * SAMPLE;
      }
    }
    world.frozen = true;
    return { screen: SCREEN_PLAY };
  }

  if (name === 'end') {
    resetMatch(world);
    // Play until the whistle, however many celebrations eat the clock: the
    // loop is capped far past any real match length, never by it.
    for (let t = 0; t < 240; t += SAMPLE) {
      autopilotStep(world, SAMPLE);
      stepWorld(world, SAMPLE);
      if (world.phase === PHASE_OVER) break;
    }
    world.frozen = true;
    return { screen: SCREEN_OVER };
  }

  if (name === 'play') {
    resetMatch(world);
    for (let t = 0; t < PLAY_SECONDS; t += SAMPLE) {
      autopilotStep(world, SAMPLE);
      stepWorld(world, SAMPLE);
      if (world.phase === PHASE_GOAL) {
        // A goal mid-flight is fine drama: let it celebrate, then kick off.
        for (let k = 0; k < 3 / SAMPLE; k += 1) stepWorld(world, SAMPLE);
      }
      if (world.phase === PHASE_OVER) break;
    }
    // If the sim ended mid-celebration, play it out to open play so the
    // frame shows the match, not the banner. Otherwise the frame is exactly
    // where the played seconds left it: ball, players and all.
    if (world.phase === PHASE_GOAL) {
      for (let k = 0; k < 3.5 / SAMPLE; k += 1) stepWorld(world, SAMPLE);
    }
    world.frozen = true;
    return { screen: SCREEN_PLAY };
  }

  // start: kickoff formation on the title screen.
  resetPositions(world, 0);
  world.phase = PHASE_TITLE;
  world.frozen = true;
  return { screen: SCREEN_TITLE };
}
