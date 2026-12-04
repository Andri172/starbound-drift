// Scanning and surveying. A scan pulse answers: every unscanned world inside its range
// reveals its name, resource and richness and writes a line in the log. A survey is slower
// work — hold E close to a world and slow — and it is what charts the world and fills the
// hold. Both are the only way the log grows.

import { SCAN, SURVEY } from './config.js';
import { addEntry } from './log.js';
import { paySurvey, spendFuel } from './resources.js';
import { distanceTo, shipSpeed } from './ship.js';

export const EVENT_SCANNED = 1;
export const EVENT_CHARTED = 2;
export const EVENT_SURVEYING = 4;

/** The scan's state: cooldown, the expanding ring, and the survey in progress. */
export function createScan() {
  return {
    cooldown: 0,
    ringAge: Infinity,
    ringX: 0,
    ringY: 0,
    surveyTarget: null,
    surveyProgress: 0,
  };
}

/**
 * Fire a scan pulse from the ship. Costs fuel; worlds inside range are revealed. Returns
 * EVENT_SCANNED when at least one world answered, else 0. A scan on cooldown does nothing.
 */
export function fireScan(scan, state) {
  if (scan.cooldown > 0) return 0;
  scan.cooldown = SCAN.cooldown;
  scan.ringAge = 0;
  scan.ringX = state.ship.x;
  scan.ringY = state.ship.y;
  spendFuel(state.ledger, 2);
  let found = 0;
  for (const planet of state.sector.planets) {
    if (planet.scanned) continue;
    if (distanceTo(state.ship, planet.x, planet.y) > SCAN.range + planet.radius) continue;
    planet.scanned = true;
    found += 1;
    const richnessWord = ['—', 'modest', 'rich', 'exceptional'][planet.richness];
    addEntry(state.log, state.clock, `Scan: ${planet.name} — ${planet.kind}, ${richnessWord} deposits.`);
  }
  return found > 0 ? EVENT_SCANNED : 0;
}

/**
 * Advance the survey for one step. Hold `surveying` (E) near a world and slow: progress
 * builds; drift away or speed up and it slips. A finished survey charts the world, pays
 * out ore and writes its discovery into the log. Returns an event flag.
 */
export function stepSurvey(scan, state, surveying, dt) {
  let event = 0;
  const ship = state.ship;
  let target = null;
  for (const planet of state.sector.planets) {
    if (planet.charted) continue;
    const gap = distanceTo(ship, planet.x, planet.y) - planet.radius;
    if (gap <= SURVEY.reach && shipSpeed(ship) <= SURVEY.maxSpeed) {
      target = planet;
      break;
    }
  }
  if (surveying && target !== null) {
    if (scan.surveyTarget !== target) {
      scan.surveyTarget = target;
      scan.surveyProgress = 0;
    }
    scan.surveyProgress += dt / SURVEY.seconds;
    event |= EVENT_SURVEYING;
    if (scan.surveyProgress >= 1) {
      target.charted = true;
      const ore = paySurvey(state.ledger, target.richness);
      addEntry(state.log, state.clock, `Charted ${target.name}: ${target.discovery} (+${ore} ore).`);
      scan.surveyTarget = null;
      scan.surveyProgress = 0;
      event |= EVENT_CHARTED;
    }
  } else {
    scan.surveyTarget = null;
    scan.surveyProgress = Math.max(0, scan.surveyProgress - dt * 2);
  }
  return event;
}

/** Tick the scan's timers for one step. */
export function stepScanTimers(scan, dt) {
  if (scan.cooldown > 0) scan.cooldown -= dt;
  if (scan.ringAge !== Infinity) scan.ringAge += dt;
}
