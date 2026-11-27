import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEW, TIMING } from '../src/config.js';
import { createGame, moveTo, updateGame, getPlayerPose, getLayout } from '../src/game.js';
import { floorPosition } from '../src/input.js';
import { BOTTLE, EDWARD, FLAG, FONT, PALETTE } from '../src/sprites.js';
import { TEXT } from '../src/strings.de.js';

test('a jump changes the logical position immediately and its pose settles', () => {
  const game = createGame();
  assert.equal(moveTo(game, 3), true);
  assert.equal(game.position, 3);
  assert.equal(getPlayerPose(game).frame, 'hop0');
  updateGame(game, TIMING.hopDuration / 2 + TIMING.step);
  assert.equal(getPlayerPose(game).frame, 'hop1');
  updateGame(game, TIMING.hopDuration);
  assert.match(getPlayerPose(game).frame, /^idle/);
  assert.equal(game.position, 3);
});

test('rapid moves and repeated input never leave a stale position or restart a hop', () => {
  const game = createGame();
  for (const position of [3, 0, 2, 1, 0]) moveTo(game, position);
  assert.equal(game.position, 0);
  updateGame(game, TIMING.step);
  const remaining = game.hopRemaining;
  assert.equal(moveTo(game, 0), false);
  assert.equal(game.hopRemaining, remaining);
  for (const invalid of [-1, 4, 2.5, NaN, '2']) assert.equal(moveTo(game, invalid), false);
  assert.equal(game.position, 0);
});

test('reduced motion keeps the same instant position with a stationary pose', () => {
  const game = createGame();
  moveTo(game, 3);
  assert.deepEqual(getPlayerPose(game, true), { frame: 'idle0', lift: 0 });
  assert.equal(game.position, 3);
});

test('desktop and landscape phone layouts fit, keep 16:9 and allow 48px controls', () => {
  for (const [width, height] of [[1920,1080], [1280,720], [844,390], [667,375], [568,320], [926,364]]) {
    const layout = getLayout(width, height);
    assert.ok(layout.width <= width);
    assert.ok(layout.width * 9 / 16 + layout.controlsHeight + VIEW.controlsGap <= height);
    assert.ok(layout.controlsHeight >= 48);
    assert.ok((VIEW.positions[1] - VIEW.positions[0]) / VIEW.width * layout.width >= 48);
  }
});

test('floor taps follow letterboxing and fractional CSS scaling for all four slots', () => {
  for (const width of [320, 483, 601, 1144]) {
    const bounds = { left: 37, top: 63, width, height: width * 9 / 16 };
    VIEW.positions.forEach((x, index) => {
      assert.equal(floorPosition(bounds.left + x / 320 * bounds.width, bounds.top + 148 / 180 * bounds.height, bounds), index);
    });
    assert.equal(floorPosition(bounds.left + width / 2, bounds.top + 20, bounds), null);
    assert.equal(floorPosition(bounds.left - 10, bounds.top + bounds.height * 0.8, bounds), null);
  }
  assert.equal(floorPosition(0, 0, { left: 0, top: 0, width: 0, height: 0 }), null);
});

test('all original maps are rectangular and use only defined palette entries', () => {
  for (const [name, map] of Object.entries({ ...EDWARD, flag0: FLAG[0], flag1: FLAG[1], bottle: BOTTLE })) {
    assert.equal(new Set(map.map(row => row.length)).size, 1, name);
    for (const pixel of map.join('')) assert.ok(pixel === '.' || PALETTE[pixel], `${name}: ${pixel}`);
  }
  for (const map of Object.values(EDWARD)) {
    assert.equal(map.length, 32);
    assert.equal(map[0].length, 16);
  }
});

test('the local bitmap font covers every supplied German string', () => {
  const strings = Object.values(TEXT).flatMap(value => typeof value === 'function' ? [value(1)] : Array.isArray(value) ? value : [value]);
  for (const value of strings) for (const letter of value) assert.ok(FONT[letter], `Missing glyph: ${letter}`);
  for (const [letter, rows] of Object.entries(FONT)) {
    assert.equal(rows.length, 7, letter);
    for (const row of rows) assert.match(row, /^[01]{5}$/, letter);
  }
});
