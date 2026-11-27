import test from 'node:test';
import assert from 'node:assert/strict';

// A small DOM harness checks the real entry point and event wiring without a
// browser dependency. This is not a substitute for testing Safari or Chrome.
for (const debug of [false, true]) test(`the ${debug ? 'debug' : 'normal'} entry point handles input, pause, orientation, visibility and progression`, async () => {
  class Element extends EventTarget {
    constructor() {
      super();
      this.dataset = {};
      this.attributes = {};
      this.hidden = false;
      this.style = { setProperty() {} };
      this.classList = { toggle() {} };
      this.label = null;
      this.clientWidth = 844;
      this.clientHeight = 390;
    }
    setAttribute(key, value) { this.attributes[key] = value; }
    querySelector() { return this.label; }
    querySelectorAll() { return this.buttons; }
    focus() {}
    getContext() { return { fillRect() {}, clearRect() {}, drawImage() {} }; }
    getBoundingClientRect() { return { left: 0, top: 0, width: 320, height: 180 }; }
    closest() { return this; }
  }
  const ids = ['viewport', 'cabinet', 'game', 'controls', 'rotate', 'position-status', 'again', 'sound', 'pause', 'instructions'];
  const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
  elements.controls.buttons = [0, 1, 2, 3].map(position => {
    const button = new Element();
    button.dataset.position = String(position);
    button.label = new Element();
    return button;
  });
  elements.rotate.label = new Element();
  elements.again.label = new Element();
  elements.sound.label = new Element();
  elements.pause.label = new Element();
  elements.again.hidden = true;
  const document = new EventTarget();
  document.querySelector = selector => elements[selector.slice(1)];
  document.createElement = () => new Element();
  document.body = new Element();
  document.hidden = false;
  const window = new EventTarget();
  const queue = new Map();
  let nextFrame = 0;
  let timestamp = 0;
  const previous = {};
  const queries = new Map();
  const stored = new Map([['firstle.best', '123']]);
  const globals = {
    document, window,
    location: { search: debug ? '?debug=1' : '' },
    localStorage: { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value) },
    matchMedia: query => {
      const media = Object.assign(new EventTarget(), { matches: false });
      queries.set(query, media);
      return media;
    },
    getComputedStyle: () => ({ paddingLeft: '0', paddingRight: '0', paddingTop: '0', paddingBottom: '0' }),
    requestAnimationFrame: callback => { queue.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: id => queue.delete(id),
  };
  for (const [key, value] of Object.entries(globals)) { previous[key] = globalThis[key]; globalThis[key] = value; }
  const oldRandom = Math.random;
  let seed = 59;
  Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const event = (type, fields = {}) => {
    const result = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries(fields)) Object.defineProperty(result, key, { value });
    return result;
  };
  const frame = (delta = 1000 / 60) => {
    const callbacks = [...queue.values()];
    queue.clear();
    timestamp += delta;
    callbacks.forEach(callback => callback(timestamp));
  };
  try {
    await import(`../src/main.js?test=${debug ? 'debug' : 'normal'}`);
    assert.equal(elements.game.dataset.debug, String(debug));
    assert.equal(elements.game.dataset.phase, 'title');
    assert.equal(elements.again.hidden, false);
    assert.equal(elements.again.attributes['aria-label'], 'Spielen');
    assert.ok(elements.controls.buttons.every(button => button.disabled));
    for (let i = 0; i < 120; i++) frame();
    assert.equal(elements.game.dataset.score, '0');
    elements.again.dispatchEvent(new Event('click'));
    assert.equal(elements.game.dataset.phase, 'playing');
    elements.sound.dispatchEvent(new Event('click'));
    assert.equal(elements.sound.attributes['aria-pressed'], 'false');
    window.dispatchEvent(event('keydown', { key: 'm', repeat: false }));
    assert.equal(elements.sound.attributes['aria-pressed'], 'true');
    window.dispatchEvent(event('keydown', { key: '4' }));
    assert.equal(elements.game.dataset.position, '4');
    window.dispatchEvent(event('keydown', { key: 'ArrowRight' }));
    assert.equal(elements.game.dataset.position, '4');
    elements.game.dispatchEvent(event('pointerdown', { button: 0, clientX: 88, clientY: 148, pointerId: 1 }));
    elements.game.dispatchEvent(event('pointerdown', { button: 0, clientX: 184, clientY: 148, pointerId: 2 }));
    elements.game.dispatchEvent(event('pointerup', { pointerId: 1 }));
    assert.equal(elements.game.dataset.position, '3');
    elements.controls.dispatchEvent(event('pointerdown', { button: 0, target: elements.controls.buttons[1] }));
    assert.equal(elements.game.dataset.position, '2');
    window.dispatchEvent(event('keydown', { key: 'p', repeat: false }));
    assert.equal(elements.game.dataset.phase, 'paused');
    assert.equal(elements.again.attributes['aria-label'], 'Weiter');
    assert.equal(elements.pause.attributes['aria-pressed'], 'true');
    const paused = { ...elements.game.dataset };
    for (let i = 0; i < 600; i++) frame();
    window.dispatchEvent(event('keydown', { key: '4' }));
    assert.deepEqual(elements.game.dataset, paused);
    window.dispatchEvent(event('keydown', { key: 'p', repeat: true }));
    assert.equal(elements.game.dataset.phase, 'paused');
    const portrait = [...queries].find(([query]) => query.includes('orientation: portrait'))[1];
    portrait.matches = true; portrait.dispatchEvent(new Event('change'));
    assert.equal(elements.rotate.hidden, false);
    assert.equal(queue.size, 0);
    window.dispatchEvent(event('keydown', { key: 'Escape' }));
    assert.equal(elements.game.dataset.phase, 'paused');
    portrait.matches = false; portrait.dispatchEvent(new Event('change'));
    assert.equal(elements.rotate.hidden, true);
    assert.equal(elements.game.dataset.phase, 'paused');
    window.dispatchEvent(event('keydown', { key: 'Escape', repeat: false }));
    assert.equal(elements.game.dataset.phase, 'playing');
    elements.pause.dispatchEvent(new Event('click'));
    assert.equal(elements.game.dataset.phase, 'paused');
    elements.again.dispatchEvent(new Event('click'));
    assert.equal(elements.game.dataset.phase, 'playing');
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(queue.size, 0);
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    assert.equal(queue.size, 1);
    const returned = { ...elements.game.dataset };
    frame(300000);
    assert.deepEqual(elements.game.dataset, returned, 'returning to the tab must not advance the match');
    if (debug) {
      for (let i = 0; i < 10; i++) frame();
      window.dispatchEvent(event('keydown', { key: 'n', repeat: false }));
      assert.equal(elements.game.dataset.level, '2');
      window.dispatchEvent(event('keydown', { key: 'n', repeat: true }));
      assert.equal(elements.game.dataset.level, '2');
      window.dispatchEvent(event('keydown', { key: 'n', repeat: false }));
      assert.equal(elements.game.dataset.level, '3');
      window.dispatchEvent(event('keydown', { key: 'n', repeat: false }));
      assert.equal(elements.game.dataset.phase, 'win');
      assert.equal(stored.get('firstle.best'), '123');
      return;
    }
    window.dispatchEvent(event('keydown', { key: 'n', repeat: false }));
    assert.equal(elements.game.dataset.level, '1');
    for (let i = 0; i < 10000 && elements.game.dataset.phase === 'playing'; i++) frame();
    assert.equal(elements.game.dataset.phase, 'gameover');
    assert.equal(elements.game.dataset.hits, '3');
    assert.equal(elements.again.hidden, false);
    assert.ok(elements.controls.buttons.every(button => button.disabled));
    elements.again.dispatchEvent(new Event('click'));
    assert.equal(elements.game.dataset.phase, 'playing');
    assert.equal(elements.game.dataset.hits, '0');
    assert.equal(elements.game.dataset.score, '0');
    assert.equal(elements.again.hidden, true);
    assert.ok(elements.controls.buttons.every(button => !button.disabled));
    for (let i = 0; i < 10000 && elements.game.dataset.phase === 'playing'; i++) frame();
    assert.equal(elements.game.dataset.phase, 'gameover');
    window.dispatchEvent(event('keydown', { key: 'Enter', repeat: true }));
    assert.equal(elements.game.dataset.phase, 'gameover');
    window.dispatchEvent(event('keydown', { key: 'Enter', repeat: false }));
    assert.equal(elements.game.dataset.phase, 'playing');
  } finally {
    Math.random = oldRandom;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});
