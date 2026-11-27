import test from 'node:test';
import assert from 'node:assert/strict';
import { BALANCE, RULES, TIMING, VIEW } from '../src/config.js';
import { createGame, getPlayerPose, moveTo, restartGame, updateGame } from '../src/game.js';
import { bartenderPose, canScheduleLanding, projectilePosition, scheduleThrow } from '../src/throws.js';
import { BARTENDERS, CAN_ROTATIONS, DRINK_SPRITES, PALETTE } from '../src/sprites.js';

function seeded(seed = 47) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
}

function collisionGame() {
  const game = createGame({ random: seeded() });
  game.nextThrowAt = Infinity;
  game.periodEvents = [];
  return game;
}

function landing(game, target, landAt, drink = 'cola') {
  const flight = BALANCE.drinks[drink].flight;
  const projectile = { id: game.nextProjectileId++, target, landAt, drink, bartender: 0, flight, releaseAt: landAt - flight,
    plannedAt: landAt - flight - TIMING.windup, originX: 61, originY: 88, arc: BALANCE.drinks[drink].arc };
  game.projectiles.push(projectile);
  return projectile;
}

test('both bartenders and all four drinks appear, with a complete windup before flight', () => {
  const game = createGame({ random: seeded(), level: { ...BALANCE.levels[0], duration: 600 } });
  game.periodEvents = [];
  const drinks = new Set();
  const bartenders = new Set();
  for (let i = 0; i < 120; i++) {
    game.elapsed = i * 4;
    game.projectiles = [];
    game.reservations = [];
    const projectile = scheduleThrow(game);
    assert.ok(projectile);
    if (projectile.drink) drinks.add(projectile.drink);
    bartenders.add(projectile.bartender);
    assert.ok(Math.abs(projectile.releaseAt - game.elapsed - 0.35) < 1e-10);
    assert.equal(bartenderPose(game.bartenders[projectile.bartender], game.elapsed), 'windup');
    assert.equal(bartenderPose(game.bartenders[projectile.bartender], projectile.releaseAt), 'throw');
    assert.equal(bartenderPose(game.bartenders[projectile.bartender], projectile.releaseAt + TIMING.throwPose), 'idle');
    const target = projectile.target;
    moveTo(game, (target + 1) % 4);
    assert.equal(projectile.target, target);
  }
  assert.equal(drinks.size, 4);
  assert.equal(bartenders.size, 2);
});

test('Cola lands sooner and Apfelschorle travels higher, with exact target endpoints', () => {
  const game = collisionGame();
  const cola = landing(game, 3, BALANCE.drinks.cola.flight, 'cola');
  const apple = landing(game, 3, BALANCE.drinks.apfelschorle.flight, 'apfelschorle');
  assert.ok(cola.flight < apple.flight);
  assert.ok(projectilePosition(apple, apple.flight / 2).y < projectilePosition(cola, cola.flight / 2).y - 50);
  for (const drink of Object.keys(BALANCE.drinks)) {
    const projectile = landing(game, 0, 3, drink);
    assert.equal(projectilePosition(projectile, projectile.releaseAt).x, 61);
    const end = projectilePosition(projectile, projectile.landAt);
    assert.ok(Math.abs(end.x - VIEW.positions[0]) < 1e-8);
    assert.ok(Math.abs(end.y - VIEW.landingY) < 1e-8);
  }
});

test('leaving the target just before landing awards one point, with no earlier damage', () => {
  const game = collisionGame();
  landing(game, game.position, 1);
  updateGame(game, 0.99);
  assert.equal(game.hits, 0);
  assert.equal(game.score, 0);
  moveTo(game, 3);
  updateGame(game, 0.02);
  assert.equal(game.hits, 0);
  assert.equal(game.score, 1);
  assert.equal(game.projectiles.length, 0);
  updateGame(game, 1);
  assert.equal(game.score, 1);
  assert.equal(game.splashes.length, 0);
});

test('arriving at the target during the jump is a hit and preserves the drink stain', () => {
  const game = collisionGame();
  landing(game, 3, 1, 'fanta');
  updateGame(game, 0.99);
  moveTo(game, 3);
  updateGame(game, 0.02);
  assert.equal(game.hits, 1);
  assert.equal(game.score, 0);
  assert.equal(game.stains[0], BALANCE.drinks.fanta.color);
  assert.equal(getPlayerPose(game).frame, 'hit');
  assert.equal(game.splashes[0].color, BALANCE.drinks.fanta.color);
});

test('invulnerability lasts one second from the actual landing, not the render frame', () => {
  const game = collisionGame();
  landing(game, game.position, 1, 'cola');
  landing(game, game.position, 1.4, 'fanta');
  landing(game, game.position, 1.99, 'sprite');
  landing(game, game.position, 2, 'apfelschorle');
  updateGame(game, 2.01);
  assert.equal(game.hits, 2);
  assert.equal(game.score, 0);
  assert.deepEqual(game.stains, [BALANCE.drinks.cola.color, BALANCE.drinks.apfelschorle.color]);
});

test('three hits end the round; replay clears every old throw, stain and point', () => {
  const game = collisionGame();
  for (const time of [1, 2.1, 3.2]) landing(game, game.position, time);
  landing(game, 3, 4);
  updateGame(game, 3.3);
  assert.equal(game.phase, 'gameover');
  assert.equal(game.hits, 3);
  assert.equal(game.projectiles.length, 0);
  assert.equal(moveTo(game, 0), false);
  updateGame(game, 10);
  assert.equal(game.score, 0);
  restartGame(game);
  assert.equal(game.phase, 'playing');
  assert.equal(game.hits, 0);
  assert.equal(game.score, 0);
  assert.equal(game.elapsed, 0);
  assert.equal(game.stains.length + game.projectiles.length + game.reservations.length + game.splashes.length, 0);
  updateGame(game, TIMING.firstThrow + TIMING.step);
  assert.equal(game.projectiles.length, 1);
});

test('fairness checks the entire ±0.35 window, including windows not centred on the new arrival', () => {
  const reserved = [{ target: 0, landAt: 1 }, { target: 1, landAt: 1.2 }, { target: 2, landAt: 1.4 }];
  assert.equal(canScheduleLanding(reserved, { target: 3, landAt: 1.65 }), false);
  assert.equal(canScheduleLanding(reserved, { target: 3, landAt: 1.7 }), false);
  assert.equal(canScheduleLanding(reserved, { target: 3, landAt: 1.701 }), true);
  assert.equal(canScheduleLanding([{ target: 0, landAt: 1 }], { target: 0, landAt: 1.299 }), false);
  assert.equal(canScheduleLanding([{ target: 0, landAt: 1 }], { target: 0, landAt: 1.3 }), true);
});

test('a long seeded simulation always offers a safe lane and respects all flight caps', () => {
  for (const level of BALANCE.levels) {
    const game = createGame({ random: seeded(981), level: { ...level, duration: 660 } });
    game.periodEvents = [];
    const seen = new Set();
    const history = [];
    for (let step = 0; step < 600 * 60; step++) {
      const aboutToLand = game.projectiles.filter(p => p.kind !== 'bonus' && p.landAt <= game.elapsed + TIMING.step + 1e-8);
      const safe = VIEW.positions.findIndex((_, index) => !aboutToLand.some(p => p.target === index));
      assert.ok(safe >= 0);
      moveTo(game, safe);
      updateGame(game, TIMING.step);
      assert.equal(game.phase, 'playing');
      assert.ok(game.projectiles.length <= level.maxInFlight);
      for (const p of game.projectiles) if (!seen.has(p.id)) { seen.add(p.id); history.push({ target: p.target, landAt: p.landAt, kind: p.kind }); }
    }
    assert.ok(game.score > 250);
    history.sort((a, b) => a.landAt - b.landAt);
    // Independent oracle: sample every event boundary and inter-event midpoint.
    const boundaries = history.flatMap(p => [p.landAt - 0.35, p.landAt + 0.35]).sort((a, b) => a - b);
    for (let i = 0; i < boundaries.length - 1; i++) {
      const center = (boundaries[i] + boundaries[i + 1]) / 2;
      assert.ok(new Set(history.filter(p => p.kind !== 'bonus' && Math.abs(p.landAt - center) <= 0.35).map(p => p.target)).size < 4);
    }
    for (let target = 0; target < 4; target++) {
      const arrivals = history.filter(p => p.target === target);
      for (let i = 1; i < arrivals.length; i++) assert.ok(arrivals[i].landAt - arrivals[i - 1].landAt >= 0.3 - 1e-8);
    }
  }
});

test('a full scheduler waits instead of adding an unsafe or excess throw', () => {
  const game = createGame({ random: seeded() });
  assert.ok(scheduleThrow(game));
  assert.ok(scheduleThrow(game));
  assert.equal(scheduleThrow(game), null);
  assert.equal(game.projectiles.length, BALANCE.levels[0].maxInFlight);
});

test('new original sprites and rotation frames have consistent rows and valid colors', () => {
  const maps = [...BARTENDERS.flatMap(frames => Object.values(frames)), ...Object.values(DRINK_SPRITES), ...CAN_ROTATIONS];
  for (const map of maps) {
    assert.equal(new Set(map.map(row => row.length)).size, 1, map.join('\n'));
    for (const pixel of map.join('')) assert.ok(pixel === '.' || PALETTE[pixel]);
  }
  for (const frames of BARTENDERS) for (const map of Object.values(frames)) {
    assert.equal(map.length, 32);
    assert.equal(map[0].length, 24);
  }
});
