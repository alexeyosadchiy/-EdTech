import test from 'node:test';
import assert from 'node:assert/strict';
import { BALANCE, MATCH, TIMING, VIEW } from '../src/config.js';
import { advanceGame, createGame, getPlayerPose, matchMinute, moveTo, updateGame } from '../src/game.js';
import { bartenderPose, canScheduleLanding, projectilePosition, scheduleThrow, spawnBonus } from '../src/throws.js';
import { BONUS_SPRITES, PALETTE } from '../src/sprites.js';
import { readBest, saveBest } from '../src/storage.js';
import { createAudio } from '../src/audio.js';

function seeded(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
}

function isolated() {
  const game = createGame({ random: seeded(401) });
  game.nextThrowAt = Infinity;
  game.periodEvents = [];
  return game;
}

test('each caught bonus awards its points once, even during drink invulnerability; misses cost nothing', () => {
  for (const [bonus, points] of [['brezel', 5], ['ball', 10], ['schal', 20]]) {
    for (const catchIt of [false, true]) {
      const game = isolated();
      game.score = 3;
      game.invulnerableUntil = 20;
      const target = catchIt ? game.position : (game.position + 1) % 4;
      game.projectiles.push({ id: 1, kind: 'bonus', bonus, target, landAt: 1 });
      updateGame(game, 0.99);
      assert.equal(game.score, 3);
      updateGame(game, 0.02);
      assert.equal(game.score, 3 + (catchIt ? points : 0));
      assert.equal(game.hits, 0);
      assert.equal(game.stains.length + game.splashes.length, 0);
      assert.equal(game.popups.length, catchIt ? 1 : 0);
      if (catchIt) assert.equal(game.popups[0].bonus, bonus);
      updateGame(game, TIMING.popup + 0.1);
      assert.equal(game.score, 3 + (catchIt ? points : 0));
      assert.equal(game.popups.length, 0);
    }
  }
});

test('pretzels replace about ten percent of throws and keep their 1.4 second flight in every half', () => {
  for (const level of BALANCE.levels) {
    const game = createGame({ random: seeded(1551), level: { ...level, duration: 50000 } });
    game.periodEvents = [];
    let pretzels = 0;
    const drinks = Object.fromEntries(Object.keys(BALANCE.drinks).map(key => [key, 0]));
    for (let i = 0; i < 10000; i++) {
      game.elapsed = i * 4;
      game.projectiles = []; game.reservations = [];
      const p = scheduleThrow(game);
      assert.ok(p);
      if (p.bonus === 'brezel') {
        pretzels++;
        assert.equal(p.flight, 1.4);
        assert.equal(p.drink, null);
      } else {
        drinks[p.drink]++;
        assert.equal(p.flight, BALANCE.drinks[p.drink].flight / level.speed);
      }
    }
    assert.ok(pretzels > 850 && pretzels < 1150, String(pretzels));
    for (const count of Object.values(drinks)) assert.ok(count > 2000 && count < 2500);
  }
});

test('goals stay away from period edges, while scarves occur at most once and about sixty percent of periods', () => {
  const random = seeded(9724);
  for (const level of BALANCE.levels) {
    let scarves = 0;
    const goalCounts = new Set();
    for (let i = 0; i < 2000; i++) {
      const game = createGame({ random, level });
      const goals = game.periodEvents.filter(event => event.type === 'ball');
      assert.ok(goals.length >= 1 && goals.length <= (level.label === 'overtime' ? 1 : 2));
      goalCounts.add(goals.length);
      for (const goal of goals) assert.ok(goal.at > 5 && goal.at < level.duration - 5);
      if (goals.length === 2) assert.ok(goals[1].at - goals[0].at >= MATCH.goalMinGap);
      const scarfs = game.periodEvents.filter(event => event.type === 'schal');
      assert.ok(scarfs.length <= 1);
      for (const scarf of scarfs) assert.ok(scarf.at >= 0 && scarf.at + 2.5 < level.duration);
      scarves += scarfs.length;
    }
    assert.equal(goalCounts.size, level.label === 'overtime' ? 1 : 2);
    assert.ok(scarves > 1080 && scarves < 1320, String(scarves));
  }
});

test('every goal changes the TV score, produces one ball, and pauses throws for 2.5 seconds without stopping airborne drinks', () => {
  const game = isolated();
  game.elapsed = 9.9;
  game.periodEvents = [{ type: 'ball', at: 10, team: 1, fired: false, announced: false }];
  game.projectiles = [{ id: game.nextProjectileId++, kind: 'drink', drink: 'cola', bartender: 0, target: 3,
    plannedAt: 9.3, releaseAt: 9.65, landAt: 10.55, flight: 0.9, originX: 61, originY: 88, arc: 20 }];
  game.reservations = [{ id: 1, kind: 'drink', target: 3, landAt: 10.55 }];
  updateGame(game, 0.11);
  assert.deepEqual(game.tvScore, [0, 1]);
  assert.equal(game.goalUntil, 12.5);
  assert.equal(game.projectiles.filter(p => p.bonus === 'ball').length, 1);
  assert.equal(game.projectiles.filter(p => p.drink === 'cola').length, 1);
  for (const bartender of game.bartenders) assert.equal(bartenderPose(bartender, game.elapsed, true), 'tv');
  assert.equal(scheduleThrow(game), null);
  updateGame(game, 0.55);
  assert.equal(game.score, 1);
  assert.equal(game.projectiles.filter(p => p.drink).length, 0);
  game.position = game.projectiles.find(p => p.bonus === 'ball').target;
  updateGame(game, 1);
  assert.equal(game.score, 11);
  assert.equal(scheduleThrow(game), null);
  game.elapsed = 12.5;
  assert.ok(scheduleThrow(game));
  assert.deepEqual(game.tvScore, [0, 1]);
});

test('a bartender never releases a newly planned throw during a goal celebration', () => {
  const game = isolated();
  game.periodEvents = [{ type: 'ball', at: 10, team: 0, fired: false }];
  game.elapsed = 9.8;
  assert.equal(scheduleThrow(game), null);
  game.elapsed = 9.6;
  assert.ok(scheduleThrow(game));
});

test('the ball starts at the television and a scarf sways from the ceiling, with fixed landing endpoints', () => {
  for (const type of ['ball', 'schal']) {
    const game = isolated();
    const event = { type, at: 1 };
    game.periodEvents = [event];
    const p = spawnBonus(game, type, event);
    assert.ok(p);
    assert.equal(p.flight, type === 'ball' ? 1.5 : 2.5);
    assert.equal(p.originY, type === 'ball' ? VIEW.television.y : 22);
    assert.equal(p.originX, type === 'ball' ? VIEW.television.x : VIEW.positions[p.target]);
    const end = projectilePosition(p, p.landAt);
    assert.ok(Math.abs(end.x - VIEW.positions[p.target]) < 1e-8);
    assert.equal(end.y, VIEW.landingY);
    if (type === 'schal') {
      const at = p.releaseAt + p.flight / 12;
      assert.ok(Math.abs(projectilePosition(p, at).x - p.originX) > 3.9);
      assert.equal(projectilePosition(p, at, true).x, p.originX);
    }
  }
});

test('a bonus is safe to catch, is not counted as a danger, and still respects the same-slot landing gap', () => {
  const reservation = [{ kind: 'bonus', target: 2, landAt: 10 }];
  assert.equal(canScheduleLanding(reservation, { kind: 'drink', target: 2, landAt: 10.35 }), false);
  assert.equal(canScheduleLanding(reservation, { kind: 'drink', target: 2, landAt: 10.36 }), true);
  assert.equal(canScheduleLanding(reservation, { kind: 'bonus', target: 2, landAt: 10.29 }), false);
  const dangerous = [0, 1, 2].map(target => ({ kind: 'drink', target, landAt: 10 }));
  assert.equal(canScheduleLanding(dangerous, { kind: 'bonus', target: 3, landAt: 10 }), true);
  assert.equal(canScheduleLanding(dangerous, { kind: 'drink', target: 3, landAt: 10 }), false);
});

test('complete matches preserve every goal and scarf, respect flight caps, and end at 120 minutes', () => {
  const collected = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const game = createGame({ random: seeded(seed), startAtTitle: true });
    updateGame(game, 10);
    assert.equal(game.elapsed, 0);
    assert.equal(moveTo(game, 3), false);
    assert.equal(advanceGame(game), true);
    let goals = 0;
    for (let period = 0; period < 3; period++) {
      const planned = game.periodEvents.map(event => ({ ...event }));
      const history = new Map();
      assert.equal(matchMinute(game), [0, 45, 90][period]);
      while (game.phase === 'playing') {
        const due = game.projectiles.filter(p => p.landAt <= game.elapsed + TIMING.step + 1e-8);
        const catchable = due.find(p => p.kind === 'bonus');
        const safe = catchable?.target ?? VIEW.positions.findIndex((_, index) => !due.some(p => p.kind === 'drink' && p.target === index));
        moveTo(game, safe);
        const oldScore = game.score;
        updateGame(game, TIMING.step);
        if (catchable && game.score > oldScore) collected.add(catchable.bonus);
        assert.ok(game.projectiles.length <= game.level.maxInFlight);
        for (const p of game.projectiles) history.set(p.id, { ...p });
      }
      assert.equal(game.phase, period === 2 ? 'win' : 'intermission');
      assert.equal(matchMinute(game), [45, 90, 120][period]);
      assert.equal(game.hits, 0);
      for (let i = 0; i < planned.length; i++) {
        assert.equal(game.periodEvents[i].fired, true);
        assert.equal(game.periodEvents[i].at, planned[i].at, 'a planned bonus must not need retries');
      }
      for (const type of ['ball', 'schal']) assert.equal([...history.values()].filter(p => p.bonus === type).length, planned.filter(event => event.type === type).length);
      goals += planned.filter(event => event.type === 'ball').length;
      assert.equal(game.tvScore[0] + game.tvScore[1], goals);
      for (const bonus of [...history.values()].filter(p => p.kind === 'bonus')) {
        for (const drink of [...history.values()].filter(p => p.kind === 'drink' && p.target === bonus.target)) {
          assert.ok(Math.abs(bonus.landAt - drink.landAt) > 0.35 - 1e-8);
        }
      }
      const score = game.score;
      const elapsed = game.elapsed;
      updateGame(game, 20);
      assert.equal(game.score, score);
      assert.equal(game.elapsed, elapsed);
      if (period < 2) { assert.equal(advanceGame(game), true); assert.equal(game.score, score); }
    }
    assert.equal(getPlayerPose(game).frame, 'win');
    const best = game.best;
    assert.equal(best, game.score);
    assert.equal(game.newBest, true);
    assert.equal(advanceGame(game), true);
    assert.equal(game.levelIndex, 0);
    assert.equal(game.score, 0);
    assert.equal(game.best, best);
    assert.equal(game.newBest, false);
  }
  assert.deepEqual([...collected].sort(), ['ball', 'brezel', 'schal']);
});

test('halftime resets hits and stains but keeps points, record and the football score', () => {
  const game = isolated();
  game.hits = 2;
  game.stains = ['#123456', '#654321'];
  game.score = game.best = 29;
  game.tvScore = [2, 1];
  updateGame(game, 60);
  assert.equal(game.phase, 'intermission');
  assert.equal(game.hits, 0);
  assert.equal(game.stains.length, 0);
  assert.equal(advanceGame(game), true);
  assert.equal(game.elapsed, 0);
  assert.equal(game.position, VIEW.initialPosition);
  assert.equal(game.score, 29);
  assert.equal(game.best, 29);
  assert.deepEqual(game.tvScore, [2, 1]);
});

test('best score storage survives missing, blocked, or malformed browser storage', () => {
  for (const value of [null, '', 'garbage', '-1', 'NaN', 'Infinity', '1.5']) assert.equal(readBest({ getItem: () => value }), 0);
  const blocked = { getItem() { throw Error('blocked'); }, setItem() { throw Error('blocked'); } };
  assert.equal(readBest(blocked), 0);
  assert.doesNotThrow(() => saveBest(40, blocked));
  const stored = new Map();
  const storage = { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value) };
  saveBest(49, storage);
  assert.equal(stored.get('firstle.best'), '49');
  assert.equal(readBest(storage), 49);
});

test('audio waits for a gesture, respects mute, and fails harmlessly without browser audio', () => {
  const originalAudio = globalThis.AudioContext;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let contexts = 0, whistles = 0;
  const stored = new Map();
  class Audio {
    constructor() { contexts++; this.currentTime = 0; this.state = 'running'; }
    createOscillator() { return { frequency: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, start() { whistles++; }, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }; }
  }
  try {
    globalThis.AudioContext = Audio;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value) } });
    const sound = createAudio();
    sound.whistle();
    assert.equal(contexts, 0);
    sound.unlock(); sound.whistle();
    assert.equal(contexts, 1); assert.equal(whistles, 1);
    sound.toggle(); sound.whistle();
    assert.equal(whistles, 1);
    assert.equal(stored.get('firstle.sound'), 'off');
    assert.equal(createAudio().enabled, false);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw Error('blocked'); } });
    globalThis.AudioContext = class { constructor() { throw Error('unavailable'); } };
    assert.doesNotThrow(() => { const muted = createAudio(); muted.unlock(); muted.whistle(); muted.toggle(); });
  } finally {
    if (originalAudio === undefined) delete globalThis.AudioContext; else globalThis.AudioContext = originalAudio;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage); else delete globalThis.localStorage;
  }
});

test('bonus art has consistent rows and uses only the original palette', () => {
  for (const map of Object.values(BONUS_SPRITES)) {
    assert.equal(new Set(map.map(row => row.length)).size, 1, map.join('\n'));
    for (const pixel of map.join('')) assert.ok(pixel === '.' || PALETTE[pixel]);
  }
});
