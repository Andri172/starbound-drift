// Paints the sector: stars, nebulae, worlds, the relay, the ship and its flame, the scan
// pulse, the HUD (fuel, ore, credits, discoveries, time), the discovery log, the minimap,
// and the title, pause and end screens. It reads the world and never changes it.

import { END_CHARTED, END_STRANDED, END_TIME } from './world.js';
import { FIELD, PALETTE, FONT, SCAN, SECTOR, STATION } from './config.js';
import { formatClock, recentEntries } from './log.js';
import { finalScore, isDocked } from './resources.js';
import { shipSpeed } from './ship.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MINIMAP = { width: 216, height: 135, margin: 16 };
const LOG_LINES = 5;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offsetX = (canvas.width - FIELD.width * scale) / 2;
    offsetY = (canvas.height - FIELD.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function toScreen(x, y) {
    return { x: (x - stateCamera.x) * scale + offsetX, y: (y - stateCamera.y) * scale + offsetY };
  }
  let stateCamera = { x: 0, y: 0 };

  function drawBackdrop(state, now) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const nebula of state.sector.nebulae) {
      const p = toScreen(nebula.x, nebula.y);
      const r = nebula.radius * scale;
      if (p.x < -r || p.y < -r || p.x > canvas.width + r || p.y > canvas.height + r) continue;
      const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gradient.addColorStop(0, `${nebula.color}55`);
      gradient.addColorStop(1, `${nebula.color}00`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const star of state.sector.stars) {
      const p = toScreen(star.x, star.y);
      if (p.x < 0 || p.y < 0 || p.x > canvas.width || p.y > canvas.height) continue;
      const twinkle = 0.75 + 0.25 * Math.sin(now / 900 + star.twinkle);
      ctx.globalAlpha = star.bright * twinkle;
      ctx.fillStyle = PALETTE.star;
      ctx.fillRect(p.x, p.y, star.size * scale, star.size * scale);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(planet) {
    const p = toScreen(planet.x, planet.y);
    const r = planet.radius * scale;
    if (p.x < -r - 80 || p.y < -r - 80 || p.x > canvas.width + r + 80 || p.y > canvas.height + r + 80) return;
    if (planet.ring) {
      ctx.strokeStyle = 'rgba(220, 225, 240, 0.45)';
      ctx.lineWidth = Math.max(1, 3 * scale);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 1.7, r * 0.42, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    const lightX = p.x - r * 0.45;
    const lightY = p.y - r * 0.45;
    const gradient = ctx.createRadialGradient(lightX, lightY, r * 0.1, p.x, p.y, r);
    gradient.addColorStop(0, planet.hue.light);
    gradient.addColorStop(0.55, planet.hue.base);
    gradient.addColorStop(1, planet.hue.dark);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    for (const crater of planet.craters) {
      const cx = p.x + Math.cos(crater.angle) * crater.dist * r;
      const cy = p.y + Math.sin(crater.angle) * crater.dist * r;
      ctx.beginPath();
      ctx.arc(cx, cy, crater.size * r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = planet.charted ? '#8dff9e' : 'rgba(220, 230, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
    if (planet.scanned || planet.charted) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 ${Math.round(15 * scale)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(planet.name.toUpperCase(), p.x, p.y - r - 26 * scale);
      ctx.fillStyle = planet.charted ? '#8dff9e' : PALETTE.muted;
      ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
      const line = planet.charted
        ? '✓ CHARTED'
        : `${planet.kind} · ${'●'.repeat(planet.richness)}${'○'.repeat(3 - planet.richness)}`;
      ctx.fillText(line, p.x, p.y - r - 10 * scale);
    }
  }

  function drawStation(state) {
    const p = toScreen(STATION.x, STATION.y);
    const r = STATION.radius * scale;
    ctx.strokeStyle = PALETTE.station;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.station;
    ctx.font = `600 ${Math.round(13 * scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('RELAY HAVEN', p.x, p.y - r - 10 * scale);
    ctx.font = `${Math.round(11 * scale)}px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('dock · R to trade', p.x, p.y + r + 18 * scale);
    if (isDocked(state.ship.x, state.ship.y)) {
      ctx.strokeStyle = 'rgba(255, 217, 77, 0.5)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, STATION.dockRange * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    const p = toScreen(ship.x, ship.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(ship.angle);
    if (ship.thrusting) {
      const flameLength = (18 + Math.random() * 10) * scale;
      ctx.fillStyle = PALETTE.flame;
      ctx.beginPath();
      ctx.moveTo(-12 * scale, -6 * scale);
      ctx.lineTo(-12 * scale - flameLength, 0);
      ctx.lineTo(-12 * scale, 6 * scale);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(18 * scale, 0);
    ctx.lineTo(-12 * scale, -11 * scale);
    ctx.lineTo(-6 * scale, 0);
    ctx.lineTo(-12 * scale, 11 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4fc3f7';
    ctx.beginPath();
    ctx.arc(6 * scale, 0, 4 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    for (const particle of state.particles) {
      const pp = toScreen(particle.x, particle.y);
      ctx.globalAlpha = Math.max(0, 1 - particle.age / particle.life) * 0.8;
      ctx.fillStyle = PALETTE.flame;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, 2.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawScanRing(state) {
    const scan = state.scan;
    if (scan.ringAge === Infinity || scan.ringAge > SCAN.ringLife) return;
    const p = toScreen(scan.ringX, scan.ringY);
    const radius = (scan.ringAge / SCAN.ringLife) * SCAN.range * scale;
    ctx.globalAlpha = Math.max(0, 1 - scan.ringAge / SCAN.ringLife);
    ctx.strokeStyle = PALETTE.scan;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawTargetLine(state) {
    if (!state.target) return;
    const from = toScreen(state.ship.x, state.ship.y);
    const to = toScreen(state.target.x, state.target.y);
    ctx.strokeStyle = 'rgba(141, 255, 158, 0.5)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const dist = Math.round(Math.hypot(state.target.x - state.ship.x, state.target.y - state.ship.y));
    ctx.fillStyle = PALETTE.target;
    ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${state.target.name} · ${dist}m`, (from.x + to.x) / 2, (from.y + to.y) / 2 - 8);
  }

  function drawSurveyBar(state) {
    const scan = state.scan;
    if (!scan.surveyTarget || scan.surveyProgress <= 0) return;
    const p = toScreen(state.ship.x, state.ship.y);
    const width = 90 * scale;
    const x = p.x - width / 2;
    const y = p.y - 42 * scale;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(x - 2, y - 2, width + 4, 10 * scale + 4);
    ctx.fillStyle = PALETTE.ore;
    ctx.fillRect(x, y, width * scan.surveyProgress, 10 * scale);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `${Math.round(11 * scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`SURVEYING ${scan.surveyTarget.name.toUpperCase()}…`, p.x, y - 6 * scale);
  }

  function drawHud(state, screen) {
    const ledger = state.ledger;
    const barWidth = 150;
    const barHeight = 12;
    const x = 16;
    const y = 14;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, FIELD.width * scale, 46 * scale);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 ${Math.round(15 * scale)}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('STARBOUND DRIFT', x * scale, (y + 14) * scale);
    // Fuel gauge.
    const fuelX = 210 * scale;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 ${Math.round(12 * scale)}px ${FONT}`;
    ctx.fillText('FUEL', fuelX, (y + 5) * scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(fuelX + 40 * scale, (y + 2) * scale, barWidth * scale, barHeight * scale);
    const fuelFraction = ledger.fuel / ledger.maxFuel;
    ctx.fillStyle = fuelFraction < 0.25 ? PALETTE.fuelLow : PALETTE.fuel;
    ctx.fillRect(fuelX + 40 * scale, (y + 2) * scale, barWidth * scale * fuelFraction, barHeight * scale);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${Math.ceil(ledger.fuel)}`, fuelX + (40 + barWidth + 8) * scale, (y + 13) * scale);
    // Ore, credits, discoveries, time.
    const stats = [
      ['ORE', `${ledger.ore}`, PALETTE.ore],
      ['CREDITS', `${ledger.credits} cr`, PALETTE.credits],
      ['CHARTED', `${ledger.charted} / ${state.sector.planets.length}`, PALETTE.text],
      ['TIME', formatClock(state.timeLeft), state.timeLeft < 60 ? PALETTE.fuelLow : PALETTE.text],
    ];
    let statX = 470;
    for (const [label, value, color] of stats) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 ${Math.round(11 * scale)}px ${FONT}`;
      ctx.fillText(label, statX * scale, (y + 5) * scale);
      ctx.fillStyle = color;
      ctx.font = `700 ${Math.round(15 * scale)}px ${FONT}`;
      ctx.fillText(value, statX * scale, (y + 20) * scale);
      statX += label === 'CREDITS' ? 130 : 110;
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${ledger.score}`, (FIELD.width - 16) * scale, (y + 14) * scale);
    ctx.textAlign = 'left';
    if (screen === SCREEN_PLAY && isDocked(state.ship.x, state.ship.y)) {
      ctx.fillStyle = PALETTE.station;
      ctx.font = `600 ${Math.round(13 * scale)}px ${FONT}`;
      ctx.fillText('Press R — docked at Relay Haven: sell ore, refuel', x * scale, 66 * scale);
    }
    if (state.dockMessage !== null) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = `${Math.round(13 * scale)}px ${FONT}`;
      ctx.fillText(state.dockMessage, x * scale, 66 * scale);
    }
  }

  function drawLog(state) {
    const entries = recentEntries(state.log, LOG_LINES);
    const panelX = 16 * scale;
    const panelWidth = 430 * scale;
    const lineHeight = 17 * scale;
    const panelHeight = (entries.length * lineHeight + 26 * scale);
    const panelY = FIELD.height * scale - panelHeight - 14 * scale;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
    ctx.strokeStyle = PALETTE.panelLine;
    ctx.lineWidth = 1;
    ctx.strokeRect(panelX, panelY, panelWidth, panelHeight);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 ${Math.round(12 * scale)}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('DISCOVERY LOG', panelX + 10 * scale, panelY + 17 * scale);
    ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
    const maxWidth = panelWidth - 20 * scale;
    entries.forEach((entry, i) => {
      ctx.fillStyle = i === 0 ? PALETTE.text : PALETTE.muted;
      let line = `${formatClock(entry.clock)}  ${entry.text}`;
      // Trim to the panel instead of running past its edge mid-word.
      while (line.length > 8 && ctx.measureText(line).width > maxWidth) {
        line = `${line.slice(0, -2)}…`;
      }
      ctx.fillText(line, panelX + 10 * scale, panelY + (34 + i * 17) * scale);
    });
  }

  function drawMinimap(state) {
    const width = MINIMAP.width * scale;
    const height = MINIMAP.height * scale;
    const x = FIELD.width * scale - width - MINIMAP.margin * scale;
    const y = FIELD.height * scale - height - MINIMAP.margin * scale;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = PALETTE.panelLine;
    ctx.strokeRect(x, y, width, height);
    const sx = width / SECTOR.width;
    const sy = height / SECTOR.height;
    ctx.fillStyle = PALETTE.station;
    ctx.fillRect(x + STATION.x * sx - 3, y + STATION.y * sy - 3, 6, 6);
    for (const planet of state.sector.planets) {
      ctx.fillStyle = planet.charted ? '#8dff9e' : planet.scanned ? PALETTE.ore : '#5a6373';
      ctx.beginPath();
      ctx.arc(x + planet.x * sx, y + planet.y * sy, planet.charted ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(238, 241, 245, 0.5)';
    ctx.strokeRect(
      x + state.camera.x * sx,
      y + state.camera.y * sy,
      FIELD.width * sx,
      FIELD.height * sy,
    );
    const shipX = x + state.ship.x * sx;
    const shipY = y + state.ship.y * sy;
    ctx.save();
    ctx.translate(shipX, shipY);
    ctx.rotate(state.ship.angle);
    ctx.fillStyle = PALETTE.ship;
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `${Math.round(10 * scale)}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('SECTOR CHART', x + 6, y - 5 * scale);
  }

  function drawCentrePanel(lines, accent) {
    const width = 720 * scale;
    const height = (lines.length * 30 + 90) * scale;
    const x = (FIELD.width * scale - width) / 2;
    const y = (FIELD.height * scale - height) / 2;
    ctx.fillStyle = 'rgba(7, 10, 22, 0.88)';
    ctx.fillRect(x, y, width, height);
    ctx.strokeStyle = PALETTE.panelLine;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, width, height);
    ctx.textAlign = 'center';
    lines.forEach((line, i) => {
      ctx.fillStyle = i === 0 ? accent : i === 1 ? PALETTE.text : PALETTE.muted;
      ctx.font = i === 0
        ? `700 ${Math.round(30 * scale)}px ${FONT}`
        : i === 1 ? `600 ${Math.round(16 * scale)}px ${FONT}` : `${Math.round(14 * scale)}px ${FONT}`;
      ctx.fillText(line, FIELD.width * scale / 2, y + (i === 0 ? 58 : 58 + i * 30) * scale);
    });
    ctx.textAlign = 'left';
  }

  function drawTitle(state, best) {
    drawCentrePanel([
      'STARBOUND DRIFT',
      'Chart the sector. Mind the fuel.',
      'W / ↑ thrust · A D steer · S brake',
      'SPACE scan · E survey a world · R trade at the relay',
      'Click a world to set your course. Scan it, survey it, sell its ore, refuel, go further.',
      `Best score: ${best}`,
      'Press ENTER or click to launch',
    ], PALETTE.ore);
  }

  function drawPaused() {
    drawCentrePanel(['PAUSED', 'Press P or ENTER to keep flying'], PALETTE.text);
  }

  function drawOver(state, best) {
    const headline = state.endReason === END_STRANDED
      ? 'OUT OF FUEL'
      : state.endReason === END_CHARTED
        ? 'SECTOR CHARTED'
        : 'MISSION WINDOW CLOSED';
    const subline = state.endReason === END_STRANDED
      ? 'Adrift among the stars — the tank ran dry'
      : state.endReason === END_CHARTED
        ? 'Every world surveyed — the sector is yours'
        : 'The five minutes are up — the survey ends here';
    const score = finalScore(state.ledger);
    drawCentrePanel([
      headline,
      subline,
      `Score ${score} · ${state.ledger.charted} of ${state.sector.planets.length} worlds charted`,
      `${state.ledger.credits} credits · ${state.ledger.ore} ore in the hold`,
      `Best score: ${Math.max(best, score)}`,
      'Press ENTER or click to fly again',
    ], state.endReason === END_CHARTED ? '#8dff9e' : PALETTE.fuelLow);
  }

  function draw(state, screen, best, now) {
    stateCamera = state.camera;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawBackdrop(state, now);
    // World drawing works in device pixels through toScreen(); the HUD works in the same
    // space by scaling the 1280x720 logical field, so no transform is set here.
    for (const planet of state.sector.planets) drawPlanet(planet);
    drawStation(state);
    drawScanRing(state);
    drawTargetLine(state);
    drawShip(state);
    drawSurveyBar(state);
    drawHud(state, screen);
    drawLog(state);
    drawMinimap(state);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
    // Low-fuel warning, always visible while flying.
    if (screen === SCREEN_PLAY && state.ledger.fuel < 20 && state.ledger.fuel > 0) {
      ctx.fillStyle = PALETTE.fuelLow;
      ctx.font = `700 ${Math.round(15 * scale)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('⚠ LOW FUEL — return to Relay Haven (R to refuel)', FIELD.width * scale / 2, 84 * scale);
      ctx.textAlign = 'left';
    }
  }

  return { draw, resize };
}
