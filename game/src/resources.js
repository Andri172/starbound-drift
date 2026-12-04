// The run's economy: fuel, ore and credits. Fuel is the route's real cost — every burn and
// every scan spends it — and the relay station is the only place to buy more, paid for with
// credits earned by selling ore and charting worlds.

import { ECONOMY, STATION } from './config.js';

/** A fresh ledger: a full tank, a small purse, an empty hold. */
export function createResources() {
  return {
    fuel: ECONOMY.startFuel,
    maxFuel: ECONOMY.maxFuel,
    ore: 0,
    credits: ECONOMY.startCredits,
    charted: 0,
    score: 0,
  };
}

/** Spend `amount` of fuel; true while any remains. */
export function spendFuel(ledger, amount) {
  ledger.fuel = Math.max(0, ledger.fuel - amount);
  return ledger.fuel > 0;
}

/** Is the ship close enough to the relay to trade? */
export function isDocked(x, y) {
  return Math.hypot(x - STATION.x, y - STATION.y) <= STATION.dockRange;
}

/**
 * Buy as much fuel as `creditsToSpend` allows (1 credit = 2 fuel). Returns the fuel bought.
 * Never spends more than the tank can hold.
 */
export function buyFuel(ledger, creditsToSpend) {
  const room = ledger.maxFuel - ledger.fuel;
  if (room <= 0 || ledger.credits <= 0) return 0;
  const affordable = Math.min(ledger.credits, creditsToSpend);
  const fuel = Math.min(room, affordable * STATION.fuelPerCredit);
  const cost = Math.ceil(fuel / STATION.fuelPerCredit);
  ledger.credits -= cost;
  ledger.fuel += fuel;
  return fuel;
}

/** Sell the whole hold at the relay. Returns the credits earned. */
export function sellOre(ledger) {
  const earned = ledger.ore * STATION.orePrice;
  ledger.credits += earned;
  ledger.ore = 0;
  return earned;
}

/** Pay out a finished survey: ore into the hold, a charting bonus, and score. */
export function paySurvey(ledger, richness) {
  const ore = richness * 8;
  ledger.ore += ore;
  ledger.credits += ECONOMY.chartBonus;
  ledger.charted += 1;
  ledger.score += ECONOMY.discoveryScore * richness + ECONOMY.chartBonus;
  return ore;
}

/** Score from credits alone, for the end screen's breakdown. */
export function finalScore(ledger) {
  return ledger.score + ledger.credits;
}
