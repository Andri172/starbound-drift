// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the sector's chart. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CHARTED, EVENT_DOCKED, EVENT_OVER, EVENT_SCANNED, resetWorld, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_SCAN, ACTION_TRADE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, state, stepWorld);
  // Test hook: play-test scripts read the live state through this handle.
  window.__starbound = { state, get screen() { return scene.screen; } };
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, scene.best, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  // Test hook: play-test scripts read the live state through this handle.
  window.__starbound = { state, get screen() { return screen; } };
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each find.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(state, createRandom(seed));
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Survey launched. Chart the sector, sell ore at the relay, watch the fuel.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = state.ledger.score + state.ledger.credits;
    if (score > best) {
      best = score;
      saveBest(best);
    }
    announce(`Mission over. Score ${score}. ${state.ledger.charted} worlds charted. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Flying.');
    }
    return actions;
  }

  function handleClick() {
    const click = input.takeClick();
    if (click === null || screen !== SCREEN_PLAY) return;
    // A click on a world marks it as the course; a click on empty space fires a scan.
    // Convert the click from canvas CSS pixels into sector coordinates via the camera.
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const viewScale = Math.min(canvas.width / 1280, canvas.height / 720);
    const offsetX = (canvas.width - 1280 * viewScale) / 2;
    const offsetY = (canvas.height - 720 * viewScale) / 2;
    const worldX = (click.x * scaleX - offsetX) / viewScale + state.camera.x;
    const worldY = (click.y * scaleY - offsetY) / viewScale + state.camera.y;
    let nearest = null;
    let nearestDist = Infinity;
    for (const planet of state.sector.planets) {
      const d = Math.hypot(planet.x - worldX, planet.y - worldY);
      if (d < planet.radius + 24 && d < nearestDist) {
        nearestDist = d;
        nearest = planet;
      }
    }
    if (nearest !== null) {
      state.target = nearest;
      announce(`Course set for ${nearest.name}.`);
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      stepWorld(state, { steer: 0, thrust: false, brake: false, survey: false, scanPressed: false, tradePressed: false }, STEP, true);
      return;
    }
    const events = stepWorld(state, {
      steer: input.steer(),
      thrust: input.thrustHeld(),
      brake: input.brakeHeld(),
      survey: input.surveyHeld(),
      scanPressed: Boolean(actions & ACTION_SCAN),
      tradePressed: Boolean(actions & ACTION_TRADE),
    }, STEP, false);
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_CHARTED) announce(`Charted. ${state.ledger.charted} worlds surveyed.`);
    else if (events & EVENT_SCANNED) announce('Scan answered: a world revealed.');
    else if (events & EVENT_DOCKED && state.dockMessage !== null) announce(state.dockMessage);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    handleClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // One-shot presses belong to the frame's first step only, never to its catch-up steps.
      let firstStep = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(state, screen, best, now);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starbound Drift. Press Enter or click to launch the survey.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
