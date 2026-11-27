// Offline snapshots of the actual pixel renderer. No browser or external library.
// This verifies art/layout only; it does not assert browser compatibility.
import { mkdir, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { createGame, togglePause, updateGame } from '../src/game.js';
import { scheduleThrow, spawnBonus } from '../src/throws.js';
import { BALANCE, TIMING } from '../src/config.js';
import { createRenderer } from '../src/render.js';

class PixelCanvas {
  constructor(width = 320, height = 180) { this.width = width; this.height = height; }
  getContext() {
    if (this.context) return this.context;
    this.pixels = new Uint8Array(this.width * this.height * 4);
    const canvas = this;
    this.context = {
      globalAlpha: 1,
      fillStyle: '#000000',
      fillRect(x, y, width, height) {
        if (![x, y, width, height].every(Number.isFinite)) throw new Error('Non-finite drawing coordinates');
        const color = this.fillStyle.slice(1);
        const rgb = [0, 2, 4].map(i => parseInt(color.slice(i, i + 2), 16));
        if (rgb.some(Number.isNaN)) throw new Error('Invalid pixel color: ' + this.fillStyle);
        for (let row = Math.max(0, y); row < Math.min(canvas.height, y + height); row++) {
          for (let col = Math.max(0, x); col < Math.min(canvas.width, x + width); col++) {
            const offset = (row * canvas.width + col) * 4;
            rgb.forEach((channel, index) => { canvas.pixels[offset + index] = Math.round(channel * this.globalAlpha + canvas.pixels[offset + index] * (1 - this.globalAlpha)); });
            canvas.pixels[offset + 3] = 255;
          }
        }
      },
      drawImage(source, x, y) {
        if (x !== 0 || y !== 0) throw new Error('Snapshot helper expects a full background at the origin');
        canvas.pixels.set(source.pixels);
      },
    };
    return this.context;
  }
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}
async function savePng(canvas, name, scale = 4) {
  const width = canvas.width * scale;
  const height = canvas.height * scale;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const source = (Math.floor(y / scale) * canvas.width + Math.floor(x / scale)) * 4;
    const target = y * (width * 4 + 1) + 1 + x * 4;
    raw.set(canvas.pixels.subarray(source, source + 4), target);
  }
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  const png = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  await writeFile(new URL(`../.qa/${name}.png`, import.meta.url), png);
}

await mkdir(new URL('../.qa/', import.meta.url), { recursive: true });
const originalDocument = globalThis.document;
globalThis.document = { createElement: () => new PixelCanvas() };
try {
  const canvas = new PixelCanvas();
  const render = createRenderer(canvas);
  const game = createGame({ random: () => 0.9 });
  game.nextThrowAt = Infinity;
  game.periodEvents = [];
  render(game); await savePng(canvas, 'stage2-idle');
  scheduleThrow(game); scheduleThrow(game);
  render(game); await savePng(canvas, 'stage2-windup');
  updateGame(game, TIMING.windup + BALANCE.drinks.apfelschorle.flight * 0.5);
  render(game); await savePng(canvas, 'stage2-flight');
  game.hits = 2; game.stains = [BALANCE.drinks.cola.color, BALANCE.drinks.fanta.color];
  game.hitUntil = game.elapsed + 0.2;
  render(game); await savePng(canvas, 'stage2-hit');
  game.phase = 'gameover'; game.hits = 3; game.stains.push(BALANCE.drinks.sprite.color);
  game.projectiles = []; game.score = 23;
  render(game); await savePng(canvas, 'stage2-gameover');
  const title = createGame({ random: () => 0.9, best: 127, startAtTitle: true });
  render(title); await savePng(canvas, 'bonuses-title');
  const rewards = createGame({ random: () => 0.05 });
  rewards.periodEvents = [];
  rewards.nextThrowAt = Infinity;
  scheduleThrow(rewards);
  spawnBonus(rewards, 'schal', { at: 0 });
  updateGame(rewards, 0.9);
  render(rewards); await savePng(canvas, 'bonuses-flight');
  const goal = createGame({ random: () => 0.7 });
  goal.elapsed = 9.99;
  goal.nextThrowAt = Infinity;
  goal.periodEvents = [{ type: 'ball', at: 10, team: 0, fired: false, announced: false }];
  updateGame(goal, 0.7);
  render(goal); await savePng(canvas, 'bonuses-goal');
  goal.position = goal.projectiles[0].target;
  updateGame(goal, 1);
  render(goal); await savePng(canvas, 'bonuses-catch');
  goal.phase = 'intermission';
  render(goal); await savePng(canvas, 'bonuses-halftime');
  goal.phase = 'win'; goal.levelIndex = 2; goal.level = BALANCE.levels[2];
  goal.elapsed = goal.level.duration; goal.score = goal.best = 173; goal.newBest = true;
  render(goal); await savePng(canvas, 'bonuses-win');
  const paused = createGame({ random: () => 0.9 });
  paused.periodEvents = []; paused.nextThrowAt = Infinity;
  scheduleThrow(paused);
  updateGame(paused, 0.55); togglePause(paused);
  render(paused, { touch: true }); await savePng(canvas, 'complete-pause');
  const debug = createGame({ debug: true, random: () => 0.9 });
  debug.periodEvents = []; debug.nextThrowAt = Infinity;
  scheduleThrow(debug); scheduleThrow(debug);
  updateGame(debug, 0.55);
  render(debug); await savePng(canvas, 'complete-debug');
  const flashing = createGame({ random: () => 0.9 });
  flashing.goalUntil = 12.5; flashing.tvScore = [1, 0];
  flashing.elapsed = 10.05;
  render(flashing); await savePng(canvas, 'complete-goal-bright');
  flashing.elapsed = 10.35;
  render(flashing); await savePng(canvas, 'complete-goal-dim');
  render(flashing, { reducedMotion: true }); await savePng(canvas, 'complete-reduced-motion');
  console.log('Saved sixteen renderer snapshots in firstle/.qa (canvas only; HTML buttons excluded)');
} finally {
  if (originalDocument === undefined) delete globalThis.document; else globalThis.document = originalDocument;
}
