import test from 'node:test';
import assert from 'node:assert/strict';
import { BALANCE, MATCH, TIMING, VIEW } from '../src/config.js';
import { advanceGame, createGame, drainEvents, moveTo, skipPeriod, togglePause, updateGame } from '../src/game.js';
import { scheduleThrow } from '../src/throws.js';
import { goalHighlight } from '../src/render.js';
import { createAudio } from '../src/audio.js';

function seeded(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
}
function quietGame(options = {}) {
  const game = createGame({ random: seeded(421), ...options });
  game.periodEvents = []; game.nextThrowAt = Infinity;
  drainEvents(game);
  return game;
}
const types = game => drainEvents(game).map(event => event.type);

test('manual pause freezes the clock, throws, position, hits and points; resuming does not restart the period', () => {
  const game = quietGame();
  scheduleThrow(game);
  updateGame(game, 0.1);
  game.hits = 1; game.stains = ['#123456']; game.score = 7;
  drainEvents(game);
  assert.equal(togglePause(game), true);
  const before = JSON.stringify(game);
  for (let i = 0; i < 600; i++) updateGame(game, TIMING.step);
  assert.equal(moveTo(game, 3), false);
  assert.equal(JSON.stringify(game), before);
  assert.equal(advanceGame(game), true);
  updateGame(game, 0.1);
  assert.equal(game.elapsed, 0.2);
  assert.equal(game.hits, 1);
  assert.equal(game.score, 7);
  assert.equal(game.projectiles.length, 1);
  assert.deepEqual(types(game), []);
  for (const phase of ['title', 'intermission', 'win', 'gameover']) {
    game.phase = phase;
    assert.equal(togglePause(game), false);
  }
});

test('sound events follow actual windup and release exactly once, then distinguish dodging, hits and rewards', () => {
  const game = quietGame();
  const p = scheduleThrow(game);
  assert.deepEqual(types(game), ['windup']);
  updateGame(game, TIMING.windup - 0.01);
  assert.deepEqual(types(game), []);
  updateGame(game, 0.02);
  assert.deepEqual(types(game), ['throw']);
  moveTo(game, (p.target + 1) % 4);
  updateGame(game, p.flight);
  assert.deepEqual(types(game), [p.kind === 'bonus' ? undefined : 'smash'].filter(Boolean));
  updateGame(game, 0.1);
  assert.deepEqual(types(game), []);
  game.projectiles = [{ id: 100, kind: 'drink', drink: 'cola', target: game.position, landAt: game.elapsed + 0.1 }];
  updateGame(game, 0.11);
  assert.deepEqual(types(game), ['hit']);
  game.projectiles = [{ id: 101, kind: 'bonus', bonus: 'ball', target: game.position, landAt: game.elapsed + 0.1 }];
  updateGame(game, 0.11);
  assert.deepEqual(types(game), ['bonus']);
  game.projectiles = [{ id: 102, kind: 'bonus', bonus: 'schal', target: (game.position + 1) % 4, landAt: game.elapsed + 0.1 }];
  updateGame(game, 0.11);
  assert.deepEqual(types(game), []);
});

test('goals and match endings emit the right effects once; pause and a missed bonus stay silent', () => {
  const title = createGame({ startAtTitle: true });
  assert.deepEqual(types(title), []);
  advanceGame(title);
  assert.deepEqual(types(title), ['whistle']);
  const game = quietGame();
  game.periodEvents = [{ type: 'ball', at: 1, team: 0, fired: false }];
  updateGame(game, 1);
  assert.deepEqual(types(game), ['goal']);
  updateGame(game, 0.2);
  assert.deepEqual(types(game), []);
  game.periodEvents = []; game.projectiles = [];
  updateGame(game, 60);
  assert.deepEqual(types(game), ['whistle']);
  advanceGame(game);
  assert.deepEqual(types(game), ['whistle']);
  const winning = quietGame({ level: BALANCE.levels[2] });
  updateGame(winning, winning.level.duration);
  assert.deepEqual(types(winning), ['whistle', 'win']);
  updateGame(winning, 2);
  assert.deepEqual(types(winning), []);
  const losing = quietGame();
  losing.hits = 2;
  losing.projectiles = [{ id: 1, kind: 'drink', drink: 'cola', target: losing.position, landAt: 1 }];
  updateGame(losing, 1);
  assert.deepEqual(types(losing), ['hit', 'lose']);
});

test('debug mode uses three ten-second periods, preserves bonuses, and N skips only in debug mode', () => {
  assert.equal(skipPeriod(createGame()), false);
  for (let seed = 1; seed <= 100; seed++) {
    const game = createGame({ debug: true, random: seeded(seed) });
    assert.deepEqual(game.levels.map(level => level.duration), [10, 10, 10]);
    for (let period = 0; period < 3; period++) {
      const planned = game.periodEvents.map(event => ({ ...event }));
      const seen = new Map();
      while (game.phase === 'playing') {
        const due = game.projectiles.filter(p => p.landAt <= game.elapsed + TIMING.step + 1e-8);
        const target = due.find(p => p.kind === 'bonus')?.target ?? VIEW.positions.findIndex((_, index) => !due.some(p => p.kind === 'drink' && p.target === index));
        moveTo(game, target);
        updateGame(game, TIMING.step);
        drainEvents(game);
        for (const p of game.projectiles) seen.set(p.id, p);
        assert.ok(game.projectiles.length <= game.level.maxInFlight);
      }
      assert.equal(game.elapsed, 10);
      assert.equal(game.phase, period === 2 ? 'win' : 'intermission');
      for (const type of ['ball', 'schal']) assert.equal([...seen.values()].filter(p => p.bonus === type).length, planned.filter(event => event.type === type).length);
      if (period < 2) advanceGame(game);
    }
  }
  const game = createGame({ debug: true });
  game.score = 31; game.hits = 2;
  togglePause(game);
  assert.equal(skipPeriod(game), true);
  assert.equal(game.phase, 'playing');
  assert.equal(game.levelIndex, 1);
  assert.equal(game.score, 31);
  assert.equal(game.hits, 0);
  skipPeriod(game); skipPeriod(game);
  assert.equal(game.phase, 'win');
  advanceGame(game);
  assert.equal(game.debug, true);
  assert.equal(game.level.duration, 10);
});

test('TV goal highlighting alternates slowly and is disabled for reduced motion', () => {
  const game = quietGame();
  game.goalUntil = 10 + MATCH.goalPause;
  game.elapsed = 10.05;
  assert.equal(goalHighlight(game), true);
  game.elapsed = 10.35;
  assert.equal(goalHighlight(game), false);
  game.elapsed = 10.65;
  assert.equal(goalHighlight(game), true);
  assert.equal(goalHighlight(game, true), false);
  game.elapsed = 12.5;
  assert.equal(goalHighlight(game), false);
});

test('all synthesized effects schedule valid audio; muting and pausing immediately cancel active and queued notes', () => {
  const previousAudio = globalThis.AudioContext;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const contexts = [];
  const stored = new Map();
  class Param {
    constructor() { this.calls = []; }
    setValueAtTime(value, time) { assert.ok(Number.isFinite(value) && time >= 0); this.calls.push([value, time]); }
    linearRampToValueAtTime(value, time) { this.setValueAtTime(value, time); }
  }
  class Audio {
    constructor() { this.state = 'suspended'; this.currentTime = 10; this.sampleRate = 44100; this.sources = []; this.gains = []; contexts.push(this); }
    resume() { this.state = 'running'; return Promise.resolve(); }
    createGain() {
      const node = { gain: new Param(), connect() {}, disconnect() { this.disconnected = true; } };
      this.gains.push(node); return node;
    }
    source() {
      const node = { connect() {}, disconnect() { this.disconnected = true; }, start(at) { this.startAt = at; }, stop(at) { this.stopAt = at; } };
      this.sources.push(node); return node;
    }
    createOscillator() { return Object.assign(this.source(), { frequency: new Param() }); }
    createBuffer(channels, length, rate) { assert.equal(channels, 1); assert.equal(rate, 44100); return { getChannelData: () => new Float32Array(length) }; }
    createBufferSource() { return this.source(); }
  }
  try {
    globalThis.AudioContext = Audio;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value) } });
    const sound = createAudio();
    sound.play('goal');
    assert.equal(contexts.length, 0);
    sound.unlock();
    const ctx = contexts[0];
    assert.equal(ctx.state, 'running');
    for (const effect of ['windup', 'throw', 'smash', 'hit', 'bonus', 'goal', 'whistle', 'win', 'lose']) {
      const count = ctx.sources.length;
      sound.play(effect);
      assert.ok(ctx.sources.length > count, effect);
      for (const source of ctx.sources.slice(count)) assert.ok(source.stopAt > source.startAt);
      sound.setSuspended(true);
      assert.ok(ctx.sources.every(source => source.disconnected));
      sound.setSuspended(false);
    }
    sound.play('win');
    assert.ok(ctx.sources.some(source => !source.disconnected && source.startAt > ctx.currentTime));
    sound.toggle();
    assert.ok(ctx.sources.every(source => source.disconnected));
    assert.equal(stored.get('firstle.sound'), 'off');
    const count = ctx.sources.length;
    sound.play('goal');
    assert.equal(ctx.sources.length, count);
    assert.equal(createAudio().enabled, false);
    sound.toggle(); sound.setSuspended(true); sound.play('goal');
    assert.equal(ctx.sources.length, count);
    sound.setSuspended(false);
    for (let i = 0; i < 30; i++) sound.play('goal');
    assert.ok(ctx.sources.filter(source => !source.disconnected).length <= 16);
    for (const source of ctx.sources.filter(source => !source.disconnected)) source.onended();
    assert.ok(ctx.sources.every(source => source.disconnected));
  } finally {
    if (previousAudio === undefined) delete globalThis.AudioContext; else globalThis.AudioContext = previousAudio;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage); else delete globalThis.localStorage;
  }
});
