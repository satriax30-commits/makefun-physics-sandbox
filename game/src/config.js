// WRECKYARD tuning: every number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. Gravity is Earth by default; Moon and Jupiter are a keypress away.

export const FIELD = { width: 1280, height: 720, groundY: 620, toolbarY: 648 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const GRAVITY = { moon: 380, earth: 980, jupiter: 2150 };
export const GRAVITY_ORDER = ['moon', 'earth', 'jupiter'];
export const GRAVITY_LABEL = { moon: 'Moon 0.4g', earth: 'Earth 1.0g', jupiter: 'Jupiter 2.2g' };

/** Canyon gap for the Gap Runner challenge: the ground is missing between these x values. */
export const GAP = { left: 560, right: 880 };

/** Scrap costs: every part the player places spends scrap from the challenge budget. */
export const COST = { beam: 6, box: 4, ball: 3, wheel: 5, rope: 2, pin: 1, bomb: 0 };

export const TOOL = {
  beam: 0,
  box: 1,
  ball: 2,
  wheel: 3,
  rope: 4,
  pin: 5,
  bomb: 6,
  grab: 7,
  erase: 8,
};
export const TOOL_ORDER = ['beam', 'box', 'ball', 'wheel', 'rope', 'pin', 'bomb', 'grab', 'erase'];
export const TOOL_NAME = {
  beam: 'Beam',
  box: 'Crate',
  ball: 'Ball',
  wheel: 'Wheel',
  rope: 'Rope',
  pin: 'Pin',
  bomb: 'Bomb',
  grab: 'Grab',
  erase: 'Erase',
};
export const TOOL_KEY = { beam: '1', box: '2', ball: '3', wheel: '4', rope: '5', pin: '6', bomb: '7', grab: '8', erase: '9' };

export const BEAM = { thickness: 14, minLength: 40, maxLength: 340, weldRadius: 30, breakForce: 9000 };
export const BOX = { size: 46 };
export const BALL = { radius: 20 };
export const WHEEL = { radius: 26, driveTorque: 1800, maxSpin: 10 };
export const ROPE = { maxLength: 320, segments: 9 };
export const BOMB = { radius: 150, impulse: 26000, maxPerChallenge: 3 };

/** Physics solver tuning: substeps per fixed step, then constraint iterations each. */
export const SOLVER = { substeps: 2, iterations: 10, slop: 0.4, correction: 0.35 };

export const PALETTE = {
  skyTop: '#7ec8e3',
  skyMid: '#bfe6f2',
  skyBottom: '#f6e8c8',
  sun: '#ffd94d',
  hillFar: '#9db98a',
  hillNear: '#7aa568',
  groundTop: '#5d8a4a',
  groundDirt: '#8a6b46',
  groundDeep: '#4a3423',
  pit: '#241a12',
  wood: '#b07a3e',
  woodDark: '#8a5a28',
  woodLight: '#d09a58',
  steel: '#9aa7b5',
  steelDark: '#6b7887',
  steelLight: '#c8d2dd',
  crate: '#c98f4e',
  crateDark: '#9a6a33',
  rubber: '#2b2f36',
  rope: '#e8dcc0',
  flag: '#37c978',
  danger: '#e5534b',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f2f4f7',
  muted: '#9aa3b2',
  accent: '#ffb02e',
  star: '#ffd94d',
  bomb: '#33373f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where challenge bests are kept between visits (this browser only). */
export const BEST_KEY = 'wreckyard.best.v1';

/** The three challenges and the open yard. Each one is a small fixed scene plus an objective. */
export const CHALLENGES = [
  {
    id: 'gap',
    name: 'Gap Runner',
    tag: 'Bridge the 320px canyon',
    budget: 60,
    objective: 'Get the steel ball across the canyon to the green flag.',
    detail: 'Beams weld where they touch. Spend 40 scrap or less for 3 stars.',
    stars: [40, 60, 999],
  },
  {
    id: 'tower',
    name: 'Crate Avalanche',
    tag: 'Topple the 9-crate tower',
    budget: 0,
    bombs: 3,
    objective: 'Knock all 9 crates off the platform. You have 3 bombs.',
    detail: 'Bombs are free here. 1 bomb for 3 stars, 2 for 2 stars.',
    stars: [1, 2, 3],
  },
  {
    id: 'ramp',
    name: 'Ramp Racer',
    tag: 'Build a cart, ring the bell',
    budget: 70,
    objective: 'Build a wheeled cart, roll it down the ramp, ring the bell.',
    detail: 'Hold W to drive the wheels. Under 12 seconds for 3 stars.',
    stars: [12, 20, 999],
  },
  {
    id: 'yard',
    name: 'Open Yard',
    tag: 'Free play, 200 scrap',
    budget: 200,
    objective: 'No objective. Build, break, launch. Press Space to run the physics.',
    detail: 'Every tool is unlocked. Bombs are unlimited here.',
    stars: null,
  },
];
