// The world: one survey run's state and its fixed-step advance. It owns the ship, the
// sector, the ledger, the log and the scan, the mission clock, the camera, and the thrust
// particles. It never draws and never reads input; main.js feeds it steering each step.

import { FIELD, MISSION_SECONDS, SECTOR, SHIP, STATION } from './config.js';
import { createSector } from './sector.js';
import { createShip, distanceTo, stepShip } from './ship.js';
import { buyFuel, createResources, isDocked, sellOre, spendFuel } from './resources.js';
import { addEntry, createLog } from './log.js';
import { createScan, EVENT_CHARTED as SCAN_CHARTED, EVENT_SCANNED as SCAN_SCANNED, EVENT_SURVEYING as SCAN_SURVEYING, fireScan, stepScanTimers, stepSurvey } from './scan.js';

export const EVENT_OVER = 1;
export const EVENT_CHARTED = 2;
export const EVENT_SCANNED = 4;
export const EVENT_SURVEYING = 8;
export const EVENT_DOCKED = 16;

export const END_STRANDED = 'stranded';
export const END_TIME = 'time';
export const END_CHARTED = 'charted';

/** A fresh run in a fresh sector. */
export function createWorld(random) {
  const sector = createSector(random);
  const state = {
    sector,
    ship: createShip(),
    ledger: createResources(),
    log: createLog(),
    scan: createScan(),
    clock: 0,
    timeLeft: MISSION_SECONDS,
    endReason: null,
    camera: { x: 420 - FIELD.width / 2, y: 1000 - FIELD.height / 2 },
    particles: [],
    target: null,
    dockMessage: null,
    dockMessageAge: 0,
  };
  addEntry(state.log, 0, 'Survey launched from Relay Haven. Chart the sector, sell ore, watch the fuel.');
  return state;
}

/** Start a run over in the same sector (a restart keeps the chart you learned). */
export function resetWorld(state, random) {
  const fresh = createWorld(random);
  Object.assign(state, fresh);
}

/** Keep the ship out of a planet's rock: a soft bounce that costs speed, never a life. */
function collidePlanets(state) {
  for (const planet of state.sector.planets) {
    const d = distanceTo(state.ship, planet.x, planet.y);
    const min = planet.radius + 10;
    if (d >= min || d === 0) continue;
    const nx = (state.ship.x - planet.x) / d;
    const ny = (state.ship.y - planet.y) / d;
    state.ship.x = planet.x + nx * min;
    state.ship.y = planet.y + ny * min;
    const along = state.ship.vx * nx + state.ship.vy * ny;
    if (along < 0) {
      state.ship.vx -= along * nx * 1.4;
      state.ship.vy -= along * ny * 1.4;
    }
  }
  const stationDistance = distanceTo(state.ship, STATION.x, STATION.y);
  const stationMin = STATION.radius + 10;
  if (stationDistance < stationMin && stationDistance > 0) {
    const nx = (state.ship.x - STATION.x) / stationDistance;
    const ny = (state.ship.y - STATION.y) / stationDistance;
    state.ship.x = STATION.x + nx * stationMin;
    state.ship.y = STATION.y + ny * stationMin;
    const along = state.ship.vx * nx + state.ship.vy * ny;
    if (along < 0) {
      state.ship.vx -= along * nx * 1.4;
      state.ship.vy -= along * ny * 1.4;
    }
  }
}

function clampToSector(ship) {
  const margin = 30;
  ship.x = Math.min(SECTOR.width - margin, Math.max(margin, ship.x));
  ship.y = Math.min(SECTOR.height - margin, Math.max(margin, ship.y));
}

function spawnThrustParticles(state, dt) {
  if (!state.ship.thrusting) return;
  const back = state.ship.angle + Math.PI;
  for (let i = 0; i < 2; i += 1) {
    state.particles.push({
      x: state.ship.x + Math.cos(back) * 16 + (Math.random() - 0.5) * 8,
      y: state.ship.y + Math.sin(back) * 16 + (Math.random() - 0.5) * 8,
      vx: Math.cos(back) * 90 + (Math.random() - 0.5) * 40,
      vy: Math.sin(back) * 90 + (Math.random() - 0.5) * 40,
      life: 0.45,
      age: 0,
    });
  }
  void dt;
}

function stepParticles(state, dt) {
  for (const p of state.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  if (state.particles.length > 160) state.particles.splice(0, state.particles.length - 160);
}

function followCamera(state) {
  const targetX = state.ship.x - FIELD.width / 2;
  const targetY = state.ship.y - FIELD.height / 2;
  state.camera.x += (targetX - state.camera.x) * 0.08;
  state.camera.y += (targetY - state.camera.y) * 0.08;
  state.camera.x = Math.min(SECTOR.width - FIELD.width, Math.max(0, state.camera.x));
  state.camera.y = Math.min(SECTOR.height - FIELD.height, Math.max(0, state.camera.y));
}

/**
 * Advance one fixed step. `controls` carries steer (-1/0/1), thrust, brake, survey (E held),
 * scanPressed (Space just pressed) and tradePressed (R just pressed). `attract` is the
 * title screen's idle drift: the ship coasts and the camera wanders the sector.
 * Returns an event flag; EVENT_OVER ends the run.
 */
export function stepWorld(state, controls, dt, attract) {
  if (state.endReason !== null) return 0;
  let events = 0;
  if (attract) {
    state.ship.angle += 0.12 * dt;
    stepShip(state.ship, 0, true, false, dt);
    if (state.ship.x > SECTOR.width - 200 || state.ship.y > SECTOR.height - 200) {
      state.ship.x = 420;
      state.ship.y = 1000;
      state.ship.vx = 0;
      state.ship.vy = 0;
    }
    followCamera(state);
    stepParticles(state, dt);
    return 0;
  }

  state.clock += dt;
  state.timeLeft -= dt;

  stepShip(state.ship, controls.steer, controls.thrust, controls.brake, dt);
  if (controls.thrust) spendFuel(state.ledger, SHIP.thrustFuel * dt);
  if (controls.brake) spendFuel(state.ledger, SHIP.brakeFuel * dt);
  clampToSector(state.ship);
  collidePlanets(state);
  spawnThrustParticles(state, dt);
  stepParticles(state, dt);

  stepScanTimers(state.scan, dt);
  if (controls.scanPressed) {
    if (fireScan(state.scan, state) & SCAN_SCANNED) events |= EVENT_SCANNED;
  }
  const surveyEvents = stepSurvey(state.scan, state, controls.survey, dt);
  if (surveyEvents & SCAN_CHARTED) events |= EVENT_CHARTED;
  if (surveyEvents & SCAN_SURVEYING) events |= EVENT_SURVEYING;

  if (controls.tradePressed && isDocked(state.ship.x, state.ship.y)) {
    const earned = sellOre(state.ledger);
    const fuel = buyFuel(state.ledger, 999);
    if (earned > 0 || fuel > 0) {
      state.dockMessage = `Docked: sold ore for ${earned} cr, refuelled +${Math.round(fuel)} fuel.`;
      addEntry(state.log, state.clock, state.dockMessage);
      events |= EVENT_DOCKED;
    } else {
      state.dockMessage = 'Docked: hold empty, tank full — nothing to trade.';
    }
    state.dockMessageAge = 0;
  }
  if (state.dockMessage !== null) {
    state.dockMessageAge += dt;
    if (state.dockMessageAge > 4) state.dockMessage = null;
  }

  followCamera(state);

  if (state.ledger.fuel <= 0) {
    state.endReason = END_STRANDED;
    events |= EVENT_OVER;
  } else if (state.timeLeft <= 0) {
    state.endReason = END_TIME;
    events |= EVENT_OVER;
  } else if (state.sector.planets.every((planet) => planet.charted)) {
    state.endReason = END_CHARTED;
    events |= EVENT_OVER;
  }
  return events;
}
