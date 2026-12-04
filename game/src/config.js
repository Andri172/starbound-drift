// Every tuning number and colour in one place. The sector is a fixed 3200x2000 chart; the
// renderer shows a 1280x720 window of it that follows the ship, so no rule below depends on
// the browser window's size.

export const FIELD = { width: 1280, height: 720 };
export const SECTOR = { width: 3200, height: 2000 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A survey run lasts five minutes of mission time; the clock is the route's real pressure. */
export const MISSION_SECONDS = 300;

export const SHIP = {
  radius: 14,
  /** Thrust acceleration, px/s^2. */
  accel: 300,
  /** Turn rate, radians/s. */
  turn: 3.4,
  /** Retro-brake acceleration, px/s^2. */
  brake: 340,
  /** Exponential velocity damping per second (space is never quite frictionless here). */
  drag: 0.12,
  maxSpeed: 360,
  /** Fuel burned per second of main thrust. */
  thrustFuel: 5,
  /** Fuel burned by one scan pulse. */
  scanFuel: 2,
  /** Fuel burned per second of retro-brake. */
  brakeFuel: 3,
};

export const SCAN = {
  /** How far a scan pulse reaches, in px. */
  range: 420,
  /** Cooldown between scans, in seconds. */
  cooldown: 2,
  /** How long the pulse ring stays visible, in seconds. */
  ringLife: 1.1,
};

export const SURVEY = {
  /** How close to a planet's surface a survey must start, in px beyond its radius. */
  reach: 96,
  /** The ship must be slower than this, px/s, to hold a survey. */
  maxSpeed: 90,
  /** Seconds of holding E to finish a survey. */
  seconds: 1.4,
};

export const STATION = {
  x: 420,
  y: 1000,
  radius: 46,
  /** Docking distance from the station's centre. */
  dockRange: 150,
  /** Credits that buy one unit of fuel at the relay. */
  fuelPrice: 1,
  /** Fuel bought per credit. */
  fuelPerCredit: 2,
  /** Credits paid per unit of ore sold at the relay. */
  orePrice: 3,
};

export const ECONOMY = {
  startFuel: 100,
  maxFuel: 100,
  startCredits: 24,
  /** Bonus credits paid on top of ore for charting a world. */
  chartBonus: 12,
  /** Score points per charted world, on top of credits. */
  discoveryScore: 25,
};

export const PALETTE = {
  backdrop: '#070a16',
  nebulaA: '#1b2a52',
  nebulaB: '#3a1f4d',
  nebulaC: '#0e3a34',
  star: '#dfe8ff',
  text: '#eef1f5',
  muted: '#9aa5b8',
  dim: '#6b7488',
  fuel: '#ffb454',
  fuelLow: '#ff5d5d',
  ore: '#7dd7ff',
  credits: '#ffd94d',
  panel: 'rgba(10, 15, 30, 0.82)',
  panelLine: 'rgba(140, 170, 220, 0.35)',
  ship: '#e8f1ff',
  flame: '#ffb454',
  scan: '#7dd7ff',
  station: '#ffd94d',
  target: '#8dff9e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'starbound-drift.best';

/** Planet resource kinds, with the colour their ore glows in the HUD. */
export const RESOURCE_KINDS = ['Ferrum Ore', 'Cryo Ice', 'Xenogas', 'Relic Cache'];
