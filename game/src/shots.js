// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh sector for a fixed time, steered by a simple autopilot (point at the nearest
// uncharted world, burn when lined up, brake when close, scan in range, survey slow and
// close, refuel at the relay when the tank runs low), so the frame is what a short game
// really looks like and the same seed always gives the same frame.

import { SCAN, STEP, STATION, SURVEY } from './config.js';
import { EVENT_OVER } from './world.js';
import { isDocked } from './resources.js';
import { shipSpeed } from './ship.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 55;
const END_LIMIT_SECONDS = 300;
const SAMPLE = STEP;

/** Smallest signed turn from `from` to `to`, in radians. */
function angleDifference(from, to) {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * One autopilot decision for the current step. `careful` flies the play scene: it brakes
 * early and refuels. A careless pilot (the end scene) never trades and burns until the tank
 * is dry, as a hurried player does.
 *
 * Steering is a pursuit controller: it aims for a velocity that points at the target and
 * shrinks as the target nears, so the ship arrives slow enough to survey or dock instead
 * of orbiting at full speed. While a survey runs it holds station over the world.
 */
function autopilot(state, careful) {
  const ship = state.ship;
  const idle = { steer: 0, thrust: false, brake: false, survey: false, scanPressed: false, tradePressed: false };
  let target = null;
  let targetKind = 'planet';
  if (state.scan.surveyTarget !== null) {
    target = state.scan.surveyTarget;
  } else if (careful && state.ledger.fuel < 55
    && !(isDocked(ship.x, ship.y) && state.ledger.fuel > 25)) {
    // Head home early: the tank only holds twenty seconds of full burn, and the relay is
    // the only place to buy more. Stay on the station until the trade is done: the moment
    // the ship is docked with fuel to spare, the survey resumes.
    target = { x: STATION.x, y: STATION.y };
    targetKind = 'station';
  } else {
    let nearest = null;
    let nearestDist = Infinity;
    for (const planet of state.sector.planets) {
      if (planet.charted) continue;
      const d = Math.hypot(planet.x - ship.x, planet.y - ship.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = planet;
      }
    }
    target = nearest;
  }
  if (target === null) return idle;
  state.target = targetKind === 'planet' ? target : null;

  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const cruise = careful ? 240 : 360;
  const holding = state.scan.surveyTarget !== null;
  // Approach speed shrinks as the target nears; a survey hold wants no speed at all. The
  // station approach is gentle on purpose: a fast pass overshoots the dock again and again.
  const approach = holding ? 0 : targetKind === 'planet'
    ? Math.min(cruise, 30 + dist * 0.35)
    : Math.min(cruise, 25 + dist * 0.25);
  const wantVx = dist > 0 ? (dx / dist) * approach : 0;
  const wantVy = dist > 0 ? (dy / dist) * approach : 0;
  const errX = wantVx - ship.vx;
  const errY = wantVy - ship.vy;
  const err = Math.hypot(errX, errY);
  const wanted = Math.atan2(errY, errX);
  const diff = angleDifference(ship.angle, wanted);
  const steer = diff > 0.15 ? 1 : diff < -0.15 ? -1 : 0;
  const speed = shipSpeed(ship);
  const gap = targetKind === 'planet' ? dist - target.radius : dist;
  const thrust = err > 25 && Math.abs(diff) < 0.6;
  const brake = err > 25 && speed > approach + 40;
  const survey = !holding && targetKind === 'planet' && gap <= SURVEY.reach && speed <= SURVEY.maxSpeed;
  const scanPressed = targetKind === 'planet' && dist < SCAN.range && state.scan.cooldown <= 0;
  const tradePressed = targetKind === 'station' && isDocked(ship.x, ship.y);
  return { steer, thrust, brake, survey: survey || holding, scanPressed, tradePressed };
}

/**
 * Set `state` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best score to show. The caller hands in a fresh world,
 * so the scenes play forward from the same start every seed gives.
 */
export function stageShot(name, state, stepWorld) {
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) {
      stepWorld(state, { steer: 0, thrust: false, brake: false, survey: false, scanPressed: false, tradePressed: false }, SAMPLE, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const careful = name === 'play';
  for (let i = 0; i < limit / SAMPLE; i += 1) {
    const controls = autopilot(state, careful);
    const events = stepWorld(state, controls, SAMPLE, false);
    if (events & EVENT_OVER) break;
  }
  const over = state.endReason !== null;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.ledger.score };
}
