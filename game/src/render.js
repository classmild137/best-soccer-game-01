// render.js — everything the eye sees: the stands and their crowd, the striped
// pitch and its marked areas, the two goals with nets, the kits with numbers,
// the ball with its shadow, and the scoreboard that never leaves the top.
import { AWAY_TEAM, BALL, COLOURS, GOAL, HOME_TEAM, PITCH, PLAYER, VIEW } from './config.js';
import { GOAL_CELEBRATION_SECONDS, PHASE_GOAL, PHASE_OVER, PHASE_PAUSED, PHASE_PLAY, PHASE_TITLE, clockText, goalMouth, possessionShare } from './world.js';

export { PHASE_GOAL, PHASE_OVER, PHASE_PAUSED, PHASE_PLAY, PHASE_TITLE };

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const STRIPES = 13;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, world, time) {
  ctx.fillStyle = COLOURS.stand;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Stand tiers: a darker band, then the crowd dots on it.
  ctx.fillStyle = COLOURS.standEdge;
  ctx.fillRect(0, 0, VIEW.width, PITCH.y - 84);
  ctx.fillRect(0, PITCH.y + PITCH.height + 84, VIEW.width, VIEW.height - (PITCH.y + PITCH.height + 84));
  ctx.fillRect(0, 0, PITCH.x - 100, VIEW.height);
  ctx.fillRect(PITCH.x + PITCH.width + 100, 0, VIEW.width - (PITCH.x + PITCH.width + 100), VIEW.height);
  const excite = world.crowdExcite;
  for (const dot of world.crowd) {
    const jump = excite > 0.02 ? Math.abs(Math.sin(time * 9 + dot.phase)) * 7 * excite : Math.sin(time * 1.4 + dot.phase) * 0.8;
    ctx.fillStyle = dot.colour;
    ctx.globalAlpha = 0.55 + excite * 0.45;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx) {
  const stripeW = PITCH.width / STRIPES;
  for (let i = 0; i < STRIPES; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? COLOURS.grassA : COLOURS.grassB;
    ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
  }
  ctx.strokeStyle = COLOURS.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  const cx = PITCH.x + PITCH.width / 2;
  const cy = PITCH.y + PITCH.height / 2;
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(cx, PITCH.y);
  ctx.lineTo(cx, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLOURS.line;
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal areas and spots, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), cy - 170, 150, 340);
    ctx.strokeRect(Math.min(x0, x0 + dir * 62), cy - 104, 62, 208);
    ctx.beginPath();
    ctx.arc(x0 + dir * 108, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs: a quarter circle tucked inside each corner of the pitch.
  const corners = [
    { x: PITCH.x, y: PITCH.y, from: 0, to: Math.PI / 2 },
    { x: PITCH.x, y: PITCH.y + PITCH.height, from: -Math.PI / 2, to: 0 },
    { x: PITCH.x + PITCH.width, y: PITCH.y, from: Math.PI / 2, to: Math.PI },
    { x: PITCH.x + PITCH.width, y: PITCH.y + PITCH.height, from: Math.PI, to: Math.PI * 1.5 },
  ];
  for (const corner of corners) {
    ctx.beginPath();
    ctx.arc(corner.x, corner.y, 14, corner.from, corner.to);
    ctx.stroke();
  }
}

function drawGoals(ctx) {
  const mouth = goalMouth();
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? -1 : 1;
    const netX = x0 + dir * GOAL.depth;
    // Net: faint mesh behind the mouth.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(x0, netX), mouth.top, GOAL.depth, mouth.bottom - mouth.top);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let y = mouth.top; y <= mouth.bottom; y += 12) {
      ctx.beginPath();
      ctx.moveTo(Math.min(x0, netX), y);
      ctx.lineTo(Math.max(x0, netX), y);
      ctx.stroke();
    }
    for (let x = Math.min(x0, netX); x <= Math.max(x0, netX); x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, mouth.top);
      ctx.lineTo(x, mouth.bottom);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x0, mouth.top);
    ctx.lineTo(netX, mouth.top);
    ctx.lineTo(netX, mouth.bottom);
    ctx.lineTo(x0, mouth.bottom);
    ctx.stroke();
  }
}

function drawPlayer(ctx, world, p, time) {
  const team = p.team === 0 ? HOME_TEAM : AWAY_TEAM;
  const controlled = world.players[world.controlled] === p;
  const bob = p.role === 'GK' && p.dive > 0 ? 0 : Math.sin(time * 6 + p.bobPhase) * (Math.hypot(p.vx, p.vy) > 40 ? 1.2 : 0.4);
  const x = p.x;
  const y = p.y + bob * 0.3;
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, p.y + PLAYER.radius * 0.85, PLAYER.radius * 0.95, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Ring under the controlled player so the eye never loses him.
  if (controlled && world.phase === PHASE_PLAY) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, p.y, PLAYER.radius + 5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Kit circle, number, and a facing tick.
  ctx.fillStyle = team.kit;
  ctx.strokeStyle = team.kitDark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, PLAYER.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), x, y + 0.5);
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + p.facing.x * (PLAYER.radius + 4), y + p.facing.y * (PLAYER.radius + 4));
  ctx.stroke();
  // Stamina bar under every player; it only turns red when it matters.
  const barW = 26;
  const frac = p.stamina / 100;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - barW / 2, p.y + PLAYER.radius + 4, barW, 4);
  ctx.fillStyle = frac > 0.5 ? '#7ee787' : frac > 0.25 ? '#ffb020' : '#ff5a4e';
  ctx.fillRect(x - barW / 2, p.y + PLAYER.radius + 4, barW * frac, 4);
  // Name tag for the controlled player.
  if (controlled && world.phase === PHASE_PLAY) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const label = `${p.name}  #${p.num}`;
    ctx.font = 'bold 11px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 10;
    roundRect(ctx, x - w / 2, p.y - PLAYER.radius - 26, w, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x, p.y - PLAYER.radius - 17);
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  const lift = b.z;
  const scale = 1 + lift / 160;
  // Shadow stays on the grass and shrinks as the ball climbs.
  const shadowScale = Math.max(0.45, 1 - lift / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + BALL.radius, BALL.radius * shadowScale, BALL.radius * 0.45 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const y = b.y - lift * 0.9;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#20242a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(b.x, y, BALL.radius * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Pentagon spots so the ball reads at speed.
  ctx.fillStyle = '#20242a';
  ctx.beginPath();
  ctx.arc(b.x, y, BALL.radius * 0.32 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x - BALL.radius * 0.55 * scale, y - BALL.radius * 0.4 * scale, BALL.radius * 0.2 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x + BALL.radius * 0.55 * scale, y + BALL.radius * 0.35 * scale, BALL.radius * 0.2 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawConfetti(ctx, world, dt) {
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.angle);
    ctx.fillStyle = c.colour;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
}

function drawScoreboard(ctx, world) {
  const w = 560;
  const x = (VIEW.width - w) / 2;
  const y = 10;
  ctx.fillStyle = COLOURS.hudBg;
  roundRect(ctx, x, y, w, 46, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, 46, 10);
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = HOME_TEAM.trim;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(HOME_TEAM.short, x + 168, y + 23);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${world.score[0]}  -  ${world.score[1]}`, x + w / 2, y + 24);
  ctx.fillStyle = AWAY_TEAM.trim;
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(AWAY_TEAM.short, x + w - 168, y + 23);
  // Clock chip under the score, with the match state beside it.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '12px system-ui, sans-serif';
  const phase = world.phase === PHASE_OVER ? 'FULL TIME' : world.phase === PHASE_GOAL ? 'GOAL!' : world.phase === PHASE_PAUSED ? 'PAUSED' : 'MATCH';
  ctx.fillText(`${clockText(world)}  ·  ${phase}`, x + w / 2, y + 62);
}

function drawHelpLine(ctx, world) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, 250, VIEW.height - 30, VIEW.width - 500, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#e8f0e4';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD / Arrows move  ·  Space hold to shoot, release to fire  ·  K pass  ·  Shift sprint  ·  Click shoot toward mouse  ·  P pause  ·  R restart', VIEW.width / 2, VIEW.height - 19);
}

function drawChargeBar(ctx, world) {
  if (world.charge <= 0 || !world.chargePlayer) return;
  const p = world.chargePlayer;
  const w = 120;
  const x = (VIEW.width - w) / 2;
  const y = VIEW.height - 64;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  roundRect(ctx, x - 8, y - 8, w + 16, 26, 9);
  ctx.fill();
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, 10);
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, '#7ee787');
  grad.addColorStop(0.6, '#ffb020');
  grad.addColorStop(1, '#ff5a4e');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w * world.charge, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SHOT POWER ${Math.round(world.charge * 100)}%`, VIEW.width / 2, y + 22);
}

function overlay(ctx, alpha) {
  ctx.fillStyle = `rgba(6, 12, 8, ${alpha})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, world) {
  overlay(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px system-ui, sans-serif';
  ctx.fillText('EMBER FALCONS', VIEW.width / 2, 190);
  ctx.fillStyle = COLOURS.accent;
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText('vs  TIDE SHARKS', VIEW.width / 2, 232);
  ctx.fillStyle = '#e8f0e4';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('A 5v5 arcade soccer match — 2 minutes, one half, winner takes the roar.', VIEW.width / 2, 278);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0cc';
  const lines = [
    'WASD / Arrow keys — move (you control the Falcon nearest the ball)',
    'SPACE hold to charge a shot, release to fire — harder shots rise higher',
    'K or X — pass to the teammate in your aim  ·  Mouse click — shoot toward the click',
    'SHIFT — sprint (drains stamina; tired legs shoot weaker)  ·  P pause  ·  R restart',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 330 + i * 26));
  ctx.fillStyle = COLOURS.accent;
  ctx.font = 'bold 24px system-ui, sans-serif';
  const pulse = 0.75 + Math.sin(world.time * 3) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillText('Press ENTER or click to kick off', VIEW.width / 2, 480);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#9db8a0';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Ember Falcons attack right · Tide Sharks attack left · First to the final whistle wins', VIEW.width / 2, 520);
}

function drawGoalBanner(ctx, world) {
  const scorer = world.goalScorer;
  const team = world.goalTeam === 0 ? HOME_TEAM : AWAY_TEAM;
  const pop = 1 + Math.sin(Math.min(1, (GOAL_CELEBRATION_SECONDS - world.goalTimer) * 4)) * 0.12;
  ctx.save();
  ctx.translate(VIEW.width / 2, 300);
  ctx.scale(pop, pop);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, -260, -78, 520, 150, 18);
  ctx.fill();
  ctx.fillStyle = team.trim;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('GOAL!', 0, -6);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${scorer ? scorer.name : ''}  ·  ${team.name}`, 0, 38);
  ctx.restore();
}

function drawPaused(ctx) {
  overlay(ctx, 0.55);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 320);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0cc';
  ctx.fillText('P to resume  ·  R to restart the match  ·  Enter to kick off again', VIEW.width / 2, 360);
}

function drawEndScreen(ctx, world) {
  overlay(ctx, 0.72);
  const home = world.score[0];
  const away = world.score[1];
  const result = home > away ? 'FALCONS WIN!' : away > home ? 'SHARKS WIN!' : 'A DRAW';
  ctx.textAlign = 'center';
  ctx.fillStyle = COLOURS.accent;
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`${HOME_TEAM.name}  ${home}  –  ${away}  ${AWAY_TEAM.name}`, VIEW.width / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(result, VIEW.width / 2, 258);
  const share = possessionShare(world);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#e8f0e4';
  ctx.fillText(`Shots on target   Falcons ${world.shotsOnTarget[0]}  ·  Sharks ${world.shotsOnTarget[1]}`, VIEW.width / 2, 310);
  ctx.fillText(`Possession   Falcons ${share[0]}%  ·  Sharks ${share[1]}%`, VIEW.width / 2, 340);
  if (world.scorers.length > 0) {
    ctx.fillStyle = '#cfe0cc';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('Scorers', VIEW.width / 2, 384);
    world.scorers.forEach((s, i) => {
      const team = s.team === 0 ? HOME_TEAM : AWAY_TEAM;
      ctx.fillStyle = team.trim;
      ctx.fillText(`${s.minute}'  ${s.name}  (${team.short})`, VIEW.width / 2, 412 + i * 26);
    });
  } else {
    ctx.fillStyle = '#cfe0cc';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('No goals — the keepers take the applause.', VIEW.width / 2, 400);
  }
  ctx.fillStyle = COLOURS.accent;
  ctx.font = 'bold 22px system-ui, sans-serif';
  const pulse = 0.75 + Math.sin(world.time * 3) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillText('Press ENTER or click to play again', VIEW.width / 2, 520);
  ctx.globalAlpha = 1;
}

/** Draw one frame of the match, whatever phase it is in. */
export function drawWorld(ctx, world, dt) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawStands(ctx, world, world.time);
  drawPitch(ctx);
  drawGoals(ctx);
  // Players behind the ball read better than players on top of it.
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, world, p, world.time);
  drawBall(ctx, world);
  drawConfetti(ctx, world, dt);
  drawScoreboard(ctx, world);
  if (world.phase === PHASE_PLAY || world.phase === PHASE_GOAL) {
    drawHelpLine(ctx, world);
    drawChargeBar(ctx, world);
  }
  if (world.phase === PHASE_TITLE) drawTitle(ctx, world);
  if (world.phase === PHASE_GOAL) drawGoalBanner(ctx, world);
  if (world.phase === PHASE_PAUSED) drawPaused(ctx);
  if (world.phase === PHASE_OVER) drawEndScreen(ctx, world);
  void dt;
}
