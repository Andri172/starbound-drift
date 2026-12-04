// The survey ship: a point mass with a heading. Thrust pushes along the nose, the ship
// keeps its velocity between burns (drift you can see), and a light drag keeps a runaway
// from coasting forever. Fuel is spent by the caller, never here.

import { SHIP } from './config.js';

/** The ship starts docked beside the relay, nose pointing east into the sector. */
export function createShip() {
  return {
    x: 420,
    y: 1000,
    vx: 0,
    vy: 0,
    angle: 0,
    thrusting: false,
    braking: false,
    flame: 0,
  };
}

/** Turn and burn for one fixed step. `steer` is -1, 0 or 1; `thrust` and `brake` are held keys. */
export function stepShip(ship, steer, thrust, brake, dt) {
  ship.angle += steer * SHIP.turn * dt;
  ship.thrusting = thrust;
  ship.braking = brake;
  if (thrust) {
    ship.vx += Math.cos(ship.angle) * SHIP.accel * dt;
    ship.vy += Math.sin(ship.angle) * SHIP.accel * dt;
    ship.flame = 1;
  } else {
    ship.flame = Math.max(0, ship.flame - dt * 6);
  }
  if (brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const cut = Math.min(speed, SHIP.brake * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
    }
  }
  const drag = Math.exp(-SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
}

/** The ship's speed in px/s. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/** Distance from the ship to a point. */
export function distanceTo(ship, x, y) {
  return Math.hypot(x - ship.x, y - ship.y);
}
