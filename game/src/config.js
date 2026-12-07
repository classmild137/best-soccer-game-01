// config.js — every tunable number for Ember Falcons vs Tide Sharks.
// One place holds the pitch, the teams, the match length and the feel of the
// ball, so balancing the game never means hunting through the other files.
export const VIEW = { width: 1280, height: 720 };

export const PITCH = { x: 120, y: 112, width: 1040, height: 500 };
export const GOAL = { mouth: 150, depth: 20, bar: 26 };
export const MATCH_SECONDS = 120;
export const STEP = 1 / 60;

export const BALL = {
  radius: 7,
  friction: 0.42, // per-second exponential damping of a rolling ball
  wallBounce: 0.55,
  maxSpeed: 980,
  passSpeed: 470,
  shotBase: 520,
  shotPower: 460,
  liftArc: 0.85, // share of the flight the ball spends climbing before it dips
  liftBase: 30, // flat lift so even a soft shot leaves the grass a little
  liftPower: 30, // extra lift on a fully charged shot
  gravity: 950, // pulls the ball's height back to the grass
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 238,
  sprintSpeed: 312,
  accel: 2100,
  dribbleOffset: 20,
  pickupRadius: 20,
  tackleRadius: 22,
  tackleSeconds: 0.38,
  staminaDrain: 26, // per second of sprinting
  staminaRegen: 15, // per second while not sprinting
  staminaShotFloor: 0.55, // a gassed player still shoots at 55% power
};

export const HOME_TEAM = {
  name: 'Ember Falcons',
  short: 'FALCONS',
  kit: '#e23b2e',
  kitDark: '#8f1d14',
  trim: '#ffb020',
  shorts: '#5c130c',
  players: [
    { num: 1, name: 'Ash', role: 'GK' },
    { num: 2, name: 'Blaze', role: 'DF' },
    { num: 3, name: 'Cinder', role: 'DF' },
    { num: 4, name: 'Ember', role: 'MF' },
    { num: 5, name: 'Flint', role: 'FW' },
  ],
};

export const AWAY_TEAM = {
  name: 'Tide Sharks',
  short: 'SHARKS',
  kit: '#0e8f8a',
  kitDark: '#06534f',
  trim: '#bfefff',
  shorts: '#043d3a',
  players: [
    { num: 1, name: 'Marina', role: 'GK' },
    { num: 2, name: 'Reef', role: 'DF' },
    { num: 3, name: 'Coral', role: 'DF' },
    { num: 4, name: 'Tide', role: 'MF' },
    { num: 5, name: 'Finn', role: 'FW' },
  ],
};

export const CROWD = { dots: 520, excitementDecay: 0.25 };

export const COLOURS = {
  grassA: '#3da33f',
  grassB: '#37973a',
  line: 'rgba(255,255,255,0.92)',
  stand: '#1d2b1f',
  standEdge: '#2c4630',
  hudBg: 'rgba(10, 18, 12, 0.88)',
  hudText: '#f4f7f0',
  accent: '#ffb020',
};
