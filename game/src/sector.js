// Charts the sector: a seeded starfield, three nebulae, and seven worlds worth reaching,
// each with a name, a resource, a richness and the discovery its survey writes into the log.
// Nothing here moves; world.js moves the ship through what this builds.

import { RESOURCE_KINDS, SECTOR, STATION } from './config.js';
import { intBetween, pick } from './random.js';

const WORLD_NAMES = [
  'Veyra', 'Keth Minor', 'Solmar', 'Ilyndor', 'Tarnach', 'Ossu Prime', 'Nereth',
  'Callow', 'Brine', 'Zhal', 'Mirelle', 'Korvath', 'Essyl', 'Durn',
];
const WORLD_HUES = [
  { base: '#c96a3b', light: '#f2a56b', dark: '#5e2f16' },
  { base: '#4f8fc9', light: '#8fc3ee', dark: '#1d4266' },
  { base: '#7fb069', light: '#b5d99a', dark: '#33502a' },
  { base: '#b06ab0', light: '#d9a0d9', dark: '#542a54' },
  { base: '#c9b458', light: '#eee08a', dark: '#63551f' },
  { base: '#8a97a8', light: '#c3cedb', dark: '#3d4654' },
  { base: '#5ec4b6', light: '#9be0d4', dark: '#1f5a52' },
];
const DISCOVERIES = {
  'Ferrum Ore': [
    'ferrum seams run like veins under the dust — a refinery world in waiting',
    'magnetite ridges hum against the compass; the ore here is almost pure',
    'an old impact crater exposes ferrum ingots the size of a skiff',
  ],
  'Cryo Ice': [
    'glacier fields of water-ice, clean enough to drink and to burn as reaction mass',
    'frozen methane lakes crack in blue hexagons under the landing lights',
    'ice cores hold bubbles of ancient air — and a faint, warm signal',
  ],
  Xenogas: [
    'the storms breathe xenogas; the scoops fill faster than the tanks can take it',
    'violet auroras curl over gas vents that never stop exhaling',
    'a gas giant\'s moon, venting xenogas in geysers tall as mountains',
  ],
  'Relic Cache': [
    'a buried vault, not ours, not anyone\'s — its door opens for a survey ping',
    'stone arches in a perfect ring, older than the relay, older than the charts',
    'a beacon, dead for centuries, still warm at its heart',
  ],
};

/** Worlds are charted far apart so no two surveys overlap. */
const MIN_SEPARATION = 520;

/**
 * Build the sector for `seed`: stars, nebulae and planets, plus the relay station's place.
 * The station sits near the sector's west edge; the richest worlds lie furthest from it,
 * so the long haul is the paying one.
 */
export function createSector(random) {
  const stars = [];
  for (let i = 0; i < 420; i += 1) {
    stars.push({
      x: random() * SECTOR.width,
      y: random() * SECTOR.height,
      size: 0.6 + random() * 1.8,
      twinkle: random() * Math.PI * 2,
      bright: 0.35 + random() * 0.65,
    });
  }
  const nebulae = [];
  const nebulaPalette = ['#1b2a52', '#3a1f4d', '#0e3a34'];
  for (let i = 0; i < 9; i += 1) {
    nebulae.push({
      x: random() * SECTOR.width,
      y: random() * SECTOR.height,
      radius: 260 + random() * 420,
      color: nebulaPalette[i % nebulaPalette.length],
    });
  }

  const names = [...WORLD_NAMES];
  const planets = [];
  let guard = 0;
  while (planets.length < 7 && guard < 400) {
    guard += 1;
    const x = 320 + random() * (SECTOR.width - 640);
    const y = 240 + random() * (SECTOR.height - 480);
    const radius = 30 + random() * 38;
    const farFromStation = Math.hypot(x - STATION.x, y - STATION.y) > 700;
    const farFromOthers = planets.every(
      (other) => Math.hypot(x - other.x, y - other.y) > MIN_SEPARATION + radius + other.radius,
    );
    if (!farFromStation && planets.length > 1) continue;
    if (!farFromOthers) continue;
    const kind = pick(random, RESOURCE_KINDS);
    const distance = Math.hypot(x - STATION.x, y - STATION.y);
    // Richness grows with distance from the relay: the far haul pays.
    const richness = distance > 1900 ? 3 : distance > 1200 ? 2 : 1;
    const hue = pick(random, WORLD_HUES);
    const name = names.splice(Math.floor(random() * names.length), 1)[0];
    planets.push({
      name,
      x,
      y,
      radius,
      kind,
      richness,
      hue,
      ring: random() < 0.3,
      craters: Array.from({ length: intBetween(random, 3, 6) }, () => ({
        angle: random() * Math.PI * 2,
        dist: random() * 0.55,
        size: 0.12 + random() * 0.16,
      })),
      discovery: pick(random, DISCOVERIES[kind]),
      scanned: false,
      charted: false,
    });
  }
  // The farthest world always hides the richest find, so the edge of the chart matters.
  if (planets.length > 0) {
    let farthest = planets[0];
    for (const planet of planets) {
      if (Math.hypot(planet.x - STATION.x, planet.y - STATION.y)
        > Math.hypot(farthest.x - STATION.x, farthest.y - STATION.y)) farthest = planet;
    }
    farthest.richness = 3;
    farthest.kind = 'Relic Cache';
    farthest.discovery = DISCOVERIES['Relic Cache'][0];
  }
  return { stars, nebulae, planets };
}
