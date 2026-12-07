// world.js — the match state: two teams, the ball, the score, the clock and
// the crowd. It knows where everyone stands at kickoff and what a goal means,
// but no rules about how the ball moves or how anyone decides to move.
import { AWAY_TEAM, COLOURS, CROWD, GOAL, HOME_TEAM, MATCH_SECONDS, PITCH } from './config.js';
import { makeRng } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_PAUSED = 'paused';
export const PHASE_OVER = 'over';

export const GOAL_CELEBRATION_SECONDS = 2.8;

/** Centre of the pitch, and of each goal mouth. */
export function pitchCentre() {
  return { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
}

function goalMouthY() {
  return pitchCentre().y;
}

/** Formation spots for the team attacking right; mirrored for the other. */
function formationSpot(team, role, index) {
  const c = pitchCentre();
  const left = PITCH.x;
  const w = PITCH.width;
  const spots = {
    GK: { x: left + 34, y: c.y },
    DF: { x: left + w * 0.22, y: c.y + (index === 0 ? -140 : 140) },
    MF: { x: left + w * 0.42, y: c.y },
    FW: { x: left + w * 0.52, y: c.y },
  };
  const spot = spots[role];
  if (team === 0) return { x: spot.x, y: spot.y };
  return { x: left + w - (spot.x - left), y: spot.y };
}

function buildPlayers(world) {
  const players = [];
  [HOME_TEAM, AWAY_TEAM].forEach((teamDef, team) => {
    teamDef.players.forEach((def, i) => {
      players.push({
        team,
        index: players.length,
        num: def.num,
        name: def.name,
        role: def.role,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        hx: 0, // home (formation) spot
        hy: 0,
        facing: { x: team === 0 ? 1 : -1, y: 0 },
        stamina: 100,
        sprinting: false,
        tackleTime: 0,
        pickupCooldown: 0,
        dive: 0, // goalkeeper dive timer, 0 when standing
        diveDir: 0,
        bobPhase: world.rng.range(0, Math.PI * 2),
      });
    });
  });
  world.players = players;
}

function buildCrowd(world) {
  // Dots in the stands around the pitch, each with a shirt colour and a bob
  // phase; excitement makes them jump when a goal goes in.
  const palette = ['#e8e4d8', '#d94f3d', '#3d7bd9', '#f2c14e', '#7ac74f', '#e88bb0', '#8a6fd9'];
  const crowd = [];
  const rng = world.rng;
  const margin = 26;
  const ring = (x0, y0, x1, y1) => {
    for (let x = x0; x < x1; x += 15) {
      for (let y = y0; y < y1; y += 15) {
        if (rng.next() < 0.72) {
          crowd.push({
            x: x + rng.range(-4, 4),
            y: y + rng.range(-4, 4),
            colour: rng.pick(palette),
            phase: rng.range(0, Math.PI * 2),
            size: rng.range(2.2, 3.6),
          });
        }
      }
    }
  };
  // Top and bottom stands, plus the two ends outside the goals.
  ring(PITCH.x - 70, PITCH.y - 78, PITCH.x + PITCH.width + 70, PITCH.y - margin);
  ring(PITCH.x - 70, PITCH.y + PITCH.height + margin, PITCH.x + PITCH.width + 70, PITCH.y + PITCH.height + 78);
  ring(PITCH.x - 96, PITCH.y - 40, PITCH.x - margin, PITCH.y + PITCH.height + 40);
  ring(PITCH.x + PITCH.width + margin, PITCH.y - 40, PITCH.x + PITCH.width + 96, PITCH.y + PITCH.height + 40);
  return crowd.slice(0, CROWD.dots * 2);
}

/** A fresh match, on the title screen, ball at the centre spot. */
export function createWorld(seed) {
  const world = {
    seed,
    rng: makeRng(seed),
    phase: PHASE_TITLE,
    clock: MATCH_SECONDS,
    elapsed: 0,
    score: [0, 0],
    players: [],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: null, passTo: null, lastTouch: -1 },
    controlled: 4, // Flint, the home forward, starts on the ball
    possession: [0, 0],
    shots: [0, 0],
    shotsOnTarget: [0, 0],
    scorers: [],
    goalTimer: 0,
    goalScorer: null,
    goalTeam: -1,
    confetti: [],
    crowdExcite: 0,
    crowd: [],
    charge: 0,
    chargePlayer: null,
    time: 0,
    auto: false, // autopilot drives the controlled player (screenshots)
    frozen: false, // screenshot staging: render only, never step
    events: [], // sound cues for main.js to drain: 'kick' | 'goal' | 'whistle' | 'save' | 'bounce' | 'click'
    message: '',
    messageTimer: 0,
    kickoffTeam: 0,
  };
  buildPlayers(world);
  world.crowd = buildCrowd(world);
  resetPositions(world, 0);
  return world;
}

/** Everyone back to formation; the kicking team's forward takes the ball. */
export function resetPositions(world, kickoffTeam) {
  const c = pitchCentre();
  const dfSeen = [0, 0];
  for (const p of world.players) {
    const dfIndex = p.role === 'DF' ? dfSeen[p.team]++ : 0;
    const spot = formationSpot(p.team, p.role, dfIndex);
    p.hx = spot.x;
    p.hy = spot.y;
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = { x: p.team === 0 ? 1 : -1, y: 0 };
    p.tackleTime = 0;
    p.dive = 0;
    p.pickupCooldown = 0;
  }
  const kicker = world.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  world.ball.x = c.x;
  world.ball.y = c.y;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.owner = kicker;
  world.ball.passTo = null;
  world.ball.lastTouch = kickoffTeam;
  world.kickoffTeam = kickoffTeam;
  world.controlled = kicker.index;
  world.charge = 0;
  world.chargePlayer = null;
}

/** Start a fresh match from the title screen. */
export function resetMatch(world) {
  world.score = [0, 0];
  world.clock = MATCH_SECONDS;
  world.elapsed = 0;
  world.possession = [0, 0];
  world.shots = [0, 0];
  world.shotsOnTarget = [0, 0];
  world.scorers = [];
  world.confetti = [];
  world.crowdExcite = 0;
  world.goalTimer = 0;
  world.goalScorer = null;
  world.goalTeam = -1;
  world.message = '';
  world.messageTimer = 0;
  for (const p of world.players) p.stamina = 100;
  resetPositions(world, 0);
  world.phase = PHASE_PLAY;
  world.events.push('whistle');
}

/** Record a goal, celebrate it, then kick off again to the team that conceded. */
export function recordGoal(world, scoringTeam, scorer) {
  world.score[scoringTeam] += 1;
  const minute = Math.max(1, Math.ceil(world.elapsed / 60));
  world.scorers.push({ team: scoringTeam, name: scorer.name, num: scorer.num, minute });
  world.goalTeam = scoringTeam;
  world.goalScorer = scorer;
  world.goalTimer = GOAL_CELEBRATION_SECONDS;
  world.phase = PHASE_GOAL;
  world.crowdExcite = 1;
  world.charge = 0;
  world.chargePlayer = null;
  world.ball.owner = null;
  world.ball.passTo = null;
  spawnConfetti(world, scoringTeam);
  world.events.push('goal');
}

/** A burst of team-coloured paper over the goal that was just scored in. */
export function spawnConfetti(world, scoringTeam) {
  const c = pitchCentre();
  const gx = scoringTeam === 0 ? PITCH.x + PITCH.width : PITCH.x;
  const colours = scoringTeam === 0
    ? [HOME_TEAM.kit, HOME_TEAM.trim, '#ffffff']
    : [AWAY_TEAM.kit, AWAY_TEAM.trim, '#ffffff'];
  for (let i = 0; i < 90; i += 1) {
    world.confetti.push({
      x: gx + world.rng.range(-30, 30),
      y: c.y + world.rng.range(-70, 70),
      vx: world.rng.range(-40, 40) + (scoringTeam === 0 ? -30 : 30),
      vy: world.rng.range(-160, -40),
      colour: world.rng.pick(colours),
      size: world.rng.range(3, 6),
      spin: world.rng.range(-6, 6),
      angle: world.rng.range(0, Math.PI * 2),
      life: world.rng.range(1.2, 2.4),
    });
  }
}

/** The goal the given team attacks: 0 attacks right, 1 attacks left. */
export function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
}

/** Y range of a goal mouth, shared by both ends. */
export function goalMouth() {
  const cy = goalMouthY();
  return { top: cy - GOAL.mouth / 2, bottom: cy + GOAL.mouth / 2, centre: cy };
}

/** Seconds left, as a clock string the scoreboard shows. */
export function clockText(world) {
  const t = Math.max(0, Math.ceil(world.clock));
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Possession share of each team, as a percentage of the ball-held time. */
export function possessionShare(world) {
  const total = world.possession[0] + world.possession[1];
  if (total < 1) return [50, 50];
  return [
    Math.round((world.possession[0] / total) * 100),
    Math.round((world.possession[1] / total) * 100),
  ];
}

export { COLOURS, GOAL, PITCH };
